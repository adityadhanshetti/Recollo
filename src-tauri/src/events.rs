//! Notifications for the interface. They carry ids, never clipboard content.

use tauri::{AppHandle, Emitter};

use crate::{settings::Settings, storage::SavedItem};

/// A window that misses an event reloads when it is shown again, so failures are not fatal.
fn emit<T: serde::Serialize + Clone>(app: &AppHandle, event: &str, payload: T) {
    let _ = app.emit(event, payload);
}

pub fn item_saved(app: &AppHandle, item: SavedItem) {
    let event = if item.created { "clipboard:item-added" } else { "clipboard:item-updated" };
    emit(app, event, item.id);
}

/// `None` means several items went at once.
pub fn item_deleted(app: &AppHandle, id: Option<i64>) {
    emit(app, "clipboard:item-deleted", id);
}

pub fn collections_updated(app: &AppHandle) {
    emit(app, "collections:updated", ());
}

pub fn settings_updated(app: &AppHandle, settings: &Settings) {
    emit(app, "settings:updated", settings.clone());
}

pub fn monitoring_changed(app: &AppHandle, is_monitoring: bool) {
    emit(app, "clipboard:monitoring-state-changed", is_monitoring);
}
