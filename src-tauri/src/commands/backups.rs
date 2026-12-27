use std::path::PathBuf;

use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

use super::window;
use crate::{
    backup::{self, BackupContents},
    error::AppResult,
    AppState,
};

const FILE_TYPE: &str = "Recollo backup";

/// Asks where to save. Returns whether a backup was written, so `false` means the user cancelled.
#[tauri::command]
pub async fn create_backup(app: AppHandle, state: State<'_, AppState>) -> AppResult<bool> {
    let choose = |dialog: FileDialogBuilder<_>| {
        dialog.set_file_name(format!("Recollo.{}", backup::EXTENSION)).blocking_save_file()
    };
    let Some(target) = ask(&app, choose).await else {
        return Ok(false);
    };
    backup::create(&state.pool, &state.assets, &state.data_dir, target).await?;
    Ok(true)
}

/// Asks for a backup and checks it. The current history stays until `confirm_restore`.
#[tauri::command]
pub async fn prepare_restore(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<Option<BackupContents>> {
    let Some(file) = ask(&app, |dialog| dialog.blocking_pick_file()).await else {
        return Ok(None);
    };
    backup::stage(&state.data_dir, file).await.map(Some)
}

/// Replaces the history with the checked backup by starting Recollo again.
#[tauri::command]
pub fn confirm_restore(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    backup::confirm(&state.data_dir)?;
    app.request_restart();
    Ok(())
}

#[tauri::command]
pub fn cancel_restore(state: State<'_, AppState>) -> AppResult<()> {
    backup::discard(&state.data_dir)
}

/// The path comes from the dialog and never from the page, so a page cannot name a file itself.
async fn ask(
    app: &AppHandle,
    choose: impl FnOnce(FileDialogBuilder<tauri::Wry>) -> Option<tauri_plugin_dialog::FilePath> + Send + 'static,
) -> Option<PathBuf> {
    let mut dialog = app.dialog().file().add_filter(FILE_TYPE, &[backup::EXTENSION]);
    if let Some(window) = app.get_webview_window(window::MAIN) {
        dialog = dialog.set_parent(&window);
    }
    let answer = tauri::async_runtime::spawn_blocking(move || choose(dialog)).await.ok()??;
    answer.into_path().ok()
}
