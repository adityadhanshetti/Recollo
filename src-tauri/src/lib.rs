mod backup;
mod capture_policy;
mod classification;
mod clipboard;
mod commands;
mod entitlements;
mod error;
mod events;
mod images;
mod paste;
mod retention;
mod search;
mod settings;
mod shortcuts;
mod startup;
mod storage;
mod tray;
mod window;

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};

use sqlx::SqlitePool;
use tauri::{async_runtime::JoinHandle, AppHandle, Manager, RunEvent};
use tokio::sync::mpsc;

use capture_policy::Exclusions;
use clipboard::{CaptureService, ClipboardListener, Snapshot};
use entitlements::Features;
use error::AppResult;
use paste::PasteController;
use retention::HistoryCleanup;
use settings::{Settings, SettingsPatch, SettingsService};
use storage::{AssetStore, ClipboardRepository, CollectionRepository};

/// Copies waiting to be stored. A burst beyond this makes the listener wait instead of using more memory.
const CAPTURE_QUEUE: usize = 32;

/// Services shared by the commands, the tray and the window handlers.
pub struct AppState {
    data_dir: PathBuf,
    pool: SqlitePool,
    settings: Arc<SettingsService>,
    repository: ClipboardRepository,
    collections: CollectionRepository,
    assets: AssetStore,
    cleanup: HistoryCleanup,
    exclusions: Arc<Exclusions>,
    features: Features,
    listener: ClipboardListener,
    paste: PasteController,
    capture_worker: Mutex<Option<JoinHandle<()>>>,
}

impl AppState {
    async fn open(app: &AppHandle, data_dir: PathBuf) -> AppResult<Self> {
        backup::finish_restore(&data_dir)?;
        let pool = storage::open(&data_dir).await?;
        let settings = Arc::new(SettingsService::load(pool.clone()).await?);
        let assets = AssetStore::new(data_dir.clone(), pool.clone());
        assets.remove_strays().await?;
        let repository = ClipboardRepository::new(pool.clone(), assets.clone());
        let cleanup = HistoryCleanup::new(pool.clone(), assets.clone());
        let exclusions = Arc::new(Exclusions::load(pool.clone()).await?);
        let features = Features::current();
        cleanup.run(&settings.current()).await?;

        let (sender, receiver) = mpsc::channel(CAPTURE_QUEUE);
        let worker = capture_worker(
            app.clone(),
            CaptureService::new(repository.clone(), cleanup.clone(), settings.clone(), features),
            receiver,
        );
        let capture_worker = Mutex::new(Some(tauri::async_runtime::spawn(worker)));
        let listener = ClipboardListener::start(sender, settings.clone(), exclusions.clone())?;

        Ok(Self {
            data_dir,
            collections: CollectionRepository::new(pool.clone()),
            assets,
            exclusions,
            features,
            pool,
            settings,
            repository,
            cleanup,
            listener,
            paste: PasteController::default(),
            capture_worker,
        })
    }

    /// Stops the listener, stores what it already read, then closes the database.
    async fn shut_down(&self) {
        self.listener.stop();
        let worker = self.capture_worker.lock().unwrap_or_else(|e| e.into_inner()).take();
        if let Some(worker) = worker {
            let _ = worker.await;
        }
        // Closing the pool checkpoints the write-ahead log and releases the file.
        self.pool.close().await;
    }
}

async fn capture_worker(app: AppHandle, capture: CaptureService, mut snapshots: mpsc::Receiver<Snapshot>) {
    if capture.move_media_files().await.is_ok_and(|moved| moved > 0) {
        events::item_deleted(&app, None);
    }
    // Items also grow too old while nothing is copied.
    let mut hourly = tokio::time::interval(Duration::from_secs(60 * 60));
    loop {
        // An error affects one item or one cleanup and must not end monitoring.
        let removed = tokio::select! {
            snapshot = snapshots.recv() => match snapshot {
                Some(snapshot) => match capture.process(snapshot).await {
                    Ok(Some(captured)) => {
                        events::item_saved(&app, captured.item);
                        captured.removed
                    }
                    _ => 0,
                },
                // The listener stopped and dropped its sender.
                None => break,
            },
            _ = hourly.tick() => capture.clean_up().await.unwrap_or(0),
        };
        if removed > 0 {
            events::item_deleted(&app, None);
        }
    }
}

/// Saves a settings change and applies its effects. Commands and the tray both come through here.
async fn change_settings(app: &AppHandle, patch: SettingsPatch) -> AppResult<Settings> {
    let state = app.state::<AppState>();
    let before = state.settings.current();
    if let Some(limit) = patch.history_limit {
        state.features.check_history_limit(limit)?;
    }
    // The new shortcut must work before it replaces the old one.
    let new_shortcut = patch
        .shortcut
        .clone()
        .filter(|shortcut| *shortcut != before.shortcut || !shortcuts::is_active(app, shortcut));
    if let Some(shortcut) = &new_shortcut {
        shortcuts::register(app, shortcut)?;
    }
    let settings = match state.settings.update(patch).await {
        Ok(settings) => settings,
        Err(error) => {
            if let Some(shortcut) = &new_shortcut {
                shortcuts::unregister(app, shortcut);
            }
            return Err(error);
        }
    };
    if settings.shortcut != before.shortcut {
        shortcuts::unregister(app, &before.shortcut);
    }
    if settings.theme != before.theme {
        window::apply_theme(app, settings.theme)?;
    }
    if settings.monitoring != before.monitoring {
        tray::show_monitoring(app, settings.monitoring);
        events::monitoring_changed(app, settings.monitoring);
    }
    let limits =
        |settings: &Settings| (settings.history_limit, settings.retention_days, settings.image_storage);
    if limits(&settings) != limits(&before) && state.cleanup.run(&settings).await? > 0 {
        events::item_deleted(app, None);
    }
    events::settings_updated(app, &settings);
    Ok(settings)
}

pub fn run() {
    let app = tauri::Builder::default()
        // Registered first, so a second launch only brings the running app forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = window::show_main(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(shortcuts::plugin())
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::get_history_overview,
            commands::get_settings,
            commands::update_settings,
            commands::get_clipboard_history,
            commands::get_clipboard_item,
            commands::copy_clipboard_item,
            commands::set_item_pinned,
            commands::paste_clipboard_item,
            commands::close_quick_access,
            commands::get_source_applications,
            commands::delete_clipboard_item,
            commands::clear_history,
            commands::pause_monitoring,
            commands::resume_monitoring,
            commands::get_collections,
            commands::create_collection,
            commands::rename_collection,
            commands::delete_collection,
            commands::add_item_to_collection,
            commands::remove_item_from_collection,
            commands::create_snippet,
            commands::copy_text,
            commands::get_excluded_applications,
            commands::exclude_application,
            commands::stop_excluding_application,
            commands::set_start_on_login,
            commands::create_backup,
            commands::prepare_restore,
            commands::confirm_restore,
            commands::cancel_restore,
        ])
        .register_asynchronous_uri_scheme_protocol(images::SCHEME, images::respond)
        .on_window_event(window::handle_event)
        .setup(|app| {
            if let Err(error) = start(app.handle()) {
                report_startup_failure(error.user_message());
                std::process::exit(1);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build the Tauri application");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app.try_state::<AppState>() {
                tauri::async_runtime::block_on(state.shut_down());
            }
        }
    });
}

fn start(app: &AppHandle) -> AppResult<()> {
    let data_dir = data_directory(app)?;
    let state = tauri::async_runtime::block_on(AppState::open(app, data_dir))?;
    let settings = state.settings.current();
    app.manage(state);
    window::apply_theme(app, settings.theme)?;
    tray::create(app, settings.monitoring)?;
    // A shortcut taken by another program is not fatal. Settings shows it and offers a change.
    let _ = shortcuts::register(app, &settings.shortcut);
    if startup::started_in_tray() {
        return Ok(());
    }
    window::show_main(app)
}

/// History stays in the local profile, so Windows never roams it to other machines.
fn data_directory(app: &AppHandle) -> AppResult<PathBuf> {
    // Development builds can be pointed elsewhere, to keep test data out of a real history.
    #[cfg(debug_assertions)]
    if let Some(path) = std::env::var_os("RECOLLO_DATA_DIR") {
        return Ok(path.into());
    }
    Ok(app.path().app_local_data_dir()?)
}

#[cfg(windows)]
fn report_startup_failure(message: &str) {
    use windows::{
        core::{w, HSTRING},
        Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK},
    };
    unsafe {
        MessageBoxW(None, &HSTRING::from(message), w!("Recollo could not start"), MB_OK | MB_ICONERROR);
    }
}

#[cfg(not(windows))]
fn report_startup_failure(message: &str) {
    eprintln!("Recollo could not start: {message}");
}
