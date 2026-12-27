use std::str::FromStr;

use tauri::{plugin::TauriPlugin, AppHandle, Wry};
use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::{
    error::{AppError, AppResult},
    window,
};

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new()
        .with_handler(|app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                window::toggle_quick_access(app);
            }
        })
        .build()
}

/// A global shortcut takes its keys away from every other program, so it needs Ctrl, Alt or Win.
pub fn parse(text: &str) -> Option<Shortcut> {
    Shortcut::from_str(text)
        .ok()
        .filter(|shortcut| shortcut.mods.intersects(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SUPER))
}

/// Fails when another program already uses the shortcut.
pub fn register(app: &AppHandle, text: &str) -> AppResult<()> {
    let shortcut = parse(text).ok_or(AppError::InvalidSetting)?;
    app.global_shortcut().register(shortcut).map_err(|_| AppError::ShortcutTaken)
}

pub fn unregister(app: &AppHandle, text: &str) {
    if let Some(shortcut) = parse(text) {
        let _ = app.global_shortcut().unregister(shortcut);
    }
}

pub fn is_active(app: &AppHandle, text: &str) -> bool {
    parse(text).is_some_and(|shortcut| app.global_shortcut().is_registered(shortcut))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcuts_need_a_modifier_and_a_key() {
        for text in ["Alt+V", "Ctrl+Shift+KeyV", "Super+Space", "Control+Alt+F12"] {
            assert!(parse(text).is_some(), "{text}");
        }
        for text in ["V", "Shift+V", "Alt", "", "Alt+", "Alt+Nope", "Ctrl+V+C"] {
            assert!(parse(text).is_none(), "{text}");
        }
    }
}
