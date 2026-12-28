use serde::Serialize;
use tauri::{AppHandle, Manager, State};

mod backups;
mod organize;

pub use backups::*;
pub use organize::*;

use crate::{
    capture_policy,
    clipboard::{self, ClipboardPayload},
    entitlements::Features,
    error::{AppError, AppResult},
    events,
    paste::PasteOutcome,
    settings::{Settings, SettingsPatch},
    shortcuts, startup,
    storage::{Collection, HistoryOverview, HistoryPage, HistoryQuery, ItemDetail, SavedItem},
    window, AppState,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: String,
    data_directory: String,
    is_shortcut_active: bool,
    starts_on_login: bool,
    features: Features,
}

#[tauri::command]
pub fn get_app_info(app: AppHandle, state: State<'_, AppState>) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        data_directory: state.data_dir.display().to_string(),
        is_shortcut_active: shortcuts::is_active(&app, &state.settings.current().shortcut),
        starts_on_login: startup::is_enabled(),
        features: state.features,
    }
}

#[tauri::command]
pub async fn get_history_overview(state: State<'_, AppState>) -> AppResult<HistoryOverview> {
    state.repository.overview().await
}

#[tauri::command]
pub async fn get_clipboard_history(
    state: State<'_, AppState>,
    query: HistoryQuery,
) -> AppResult<HistoryPage> {
    state.repository.list(&query).await
}

#[tauri::command]
pub async fn get_clipboard_item(state: State<'_, AppState>, id: i64) -> AppResult<ItemDetail> {
    state.repository.get(id).await
}

#[tauri::command]
pub async fn copy_clipboard_item(app: AppHandle, state: State<'_, AppState>, id: i64) -> AppResult<()> {
    let payload = with_clean_link(state.repository.payload(id).await?, &state);
    write_clipboard(&app, payload).await
}

/// The history keeps every link as it was copied. Only what leaves it is cleaned.
fn with_clean_link(mut payload: ClipboardPayload, state: &AppState) -> ClipboardPayload {
    if state.settings.current().clean_links {
        if let Some(link) = payload.text.as_deref().and_then(capture_policy::without_tracking) {
            // The formatted version would still hold the long address.
            payload = ClipboardPayload { text: Some(link), ..Default::default() };
        }
    }
    payload
}

/// Large images take a while to convert, so this runs on a thread that may wait.
async fn write_clipboard(app: &AppHandle, payload: ClipboardPayload) -> AppResult<()> {
    let app = app.clone();
    let work = move || clipboard::write(app.state::<AppState>().listener.window(), &payload);
    tauri::async_runtime::spawn_blocking(work).await.unwrap_or(Err(AppError::ClipboardBusy))
}

/// Puts the item on the clipboard and pastes it into the program that was in use before the popup.
#[tauri::command]
pub async fn paste_clipboard_item(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    as_plain_text: bool,
) -> AppResult<PasteOutcome> {
    let mut payload = with_clean_link(state.repository.payload(id).await?, &state);
    if as_plain_text {
        payload.html = None;
        if !payload.files.is_empty() {
            payload.text = Some(std::mem::take(&mut payload.files).join("\r\n"));
        }
    }
    write_clipboard(&app, payload).await?;
    if state.paste.target().is_none() {
        return Ok(PasteOutcome::Copied);
    }

    let worker = app.clone();
    let outcome = tauri::async_runtime::spawn_blocking(move || worker.state::<AppState>().paste.paste())
        .await
        .unwrap_or(PasteOutcome::Copied);
    if let Some(popup) = app.get_webview_window(window::QUICK) {
        match outcome {
            PasteOutcome::Pasted => window::hide_quick_access(&popup.as_ref().window()),
            // The popup closed when it lost the focus. It returns to say that the item was only copied.
            PasteOutcome::Copied => {
                popup.show()?;
                popup.set_focus()?;
            }
        }
    }
    Ok(outcome)
}

#[tauri::command]
pub fn close_quick_access(app: AppHandle) {
    window::close_quick_access(&app);
}

#[tauri::command]
pub async fn set_item_pinned(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    is_pinned: bool,
) -> AppResult<()> {
    if is_pinned {
        state.features.check_pin(state.repository.overview().await?.pinned)?;
    }
    state.repository.set_pinned(id, is_pinned).await?;
    events::item_saved(&app, SavedItem { id, created: false });
    Ok(())
}

#[tauri::command]
pub async fn get_source_applications(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    state.repository.source_applications().await
}

#[tauri::command]
pub async fn delete_clipboard_item(app: AppHandle, state: State<'_, AppState>, id: i64) -> AppResult<()> {
    state.repository.delete(id).await?;
    events::item_deleted(&app, Some(id));
    Ok(())
}

#[tauri::command]
pub async fn clear_history(app: AppHandle, state: State<'_, AppState>) -> AppResult<u64> {
    let removed = state.repository.clear_removable().await?;
    events::item_deleted(&app, None);
    Ok(removed)
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.current()
}

#[tauri::command]
pub async fn update_settings(app: AppHandle, patch: SettingsPatch) -> AppResult<Settings> {
    crate::change_settings(&app, patch).await
}

#[tauri::command]
pub async fn pause_monitoring(app: AppHandle) -> AppResult<Settings> {
    set_monitoring(&app, false).await
}

#[tauri::command]
pub async fn resume_monitoring(app: AppHandle) -> AppResult<Settings> {
    set_monitoring(&app, true).await
}

async fn set_monitoring(app: &AppHandle, monitoring: bool) -> AppResult<Settings> {
    let patch = SettingsPatch { monitoring: Some(monitoring), ..Default::default() };
    crate::change_settings(app, patch).await
}
