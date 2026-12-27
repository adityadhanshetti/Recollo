use tauri::{AppHandle, State};

use super::{
    events, startup, write_clipboard, AppError, AppResult, AppState, ClipboardPayload, Collection, SavedItem,
};
use crate::{capture_policy::ExcludedApplication, clipboard::text_item};

/// Longest text that the interface may save or copy, in bytes.
const MAX_TEXT: usize = 1024 * 1024;

#[tauri::command]
pub async fn get_collections(state: State<'_, AppState>) -> AppResult<Vec<Collection>> {
    state.collections.list().await
}

#[tauri::command]
pub async fn create_collection(app: AppHandle, state: State<'_, AppState>, name: String) -> AppResult<i64> {
    state.features.check_collection(state.repository.overview().await?.collections)?;
    let id = state.collections.create(&name).await?;
    events::collections_updated(&app);
    Ok(id)
}

#[tauri::command]
pub async fn rename_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    name: String,
) -> AppResult<()> {
    state.collections.rename(id, &name).await?;
    events::collections_updated(&app);
    Ok(())
}

#[tauri::command]
pub async fn delete_collection(app: AppHandle, state: State<'_, AppState>, id: i64) -> AppResult<()> {
    state.collections.delete(id).await?;
    events::collections_updated(&app);
    Ok(())
}

#[tauri::command]
pub async fn add_item_to_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: i64,
    item_id: i64,
) -> AppResult<()> {
    state.collections.add_item(collection_id, item_id).await?;
    changed(&app, item_id);
    Ok(())
}

#[tauri::command]
pub async fn remove_item_from_collection(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: i64,
    item_id: i64,
) -> AppResult<()> {
    state.collections.remove_item(collection_id, item_id).await?;
    changed(&app, item_id);
    Ok(())
}

/// Saves typed text as an item of a collection.
#[tauri::command]
pub async fn create_snippet(
    app: AppHandle,
    state: State<'_, AppState>,
    collection_id: i64,
    text: String,
) -> AppResult<()> {
    if text.trim().is_empty() || text.len() > MAX_TEXT {
        return Err(AppError::InvalidSnippet);
    }
    let item = state.repository.save(&text_item(text, None)).await?;
    state.collections.add_item(collection_id, item.id).await?;
    changed(&app, item.id);
    Ok(())
}

/// Copies text that the interface derived from an item, such as a color in another notation.
#[tauri::command]
pub async fn copy_text(app: AppHandle, text: String) -> AppResult<()> {
    if text.len() > MAX_TEXT {
        return Err(AppError::InvalidSnippet);
    }
    write_clipboard(&app, ClipboardPayload { text: Some(text), ..Default::default() }).await
}

#[tauri::command]
pub async fn get_excluded_applications(state: State<'_, AppState>) -> AppResult<Vec<ExcludedApplication>> {
    state.exclusions.list().await
}

#[tauri::command]
pub async fn exclude_application(
    state: State<'_, AppState>,
    executable: String,
) -> AppResult<Vec<ExcludedApplication>> {
    state.exclusions.add(&executable).await?;
    state.exclusions.list().await
}

#[tauri::command]
pub async fn stop_excluding_application(
    state: State<'_, AppState>,
    id: i64,
) -> AppResult<Vec<ExcludedApplication>> {
    state.exclusions.remove(id).await?;
    state.exclusions.list().await
}

#[tauri::command]
pub fn set_start_on_login(enabled: bool) -> AppResult<()> {
    startup::set_enabled(enabled)
}

fn changed(app: &AppHandle, item_id: i64) {
    events::item_saved(app, SavedItem { id: item_id, created: false });
    events::collections_updated(app);
}
