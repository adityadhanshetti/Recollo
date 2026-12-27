use tauri::{
    window::Color, AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow, Window, WindowEvent,
};

use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

use crate::{error::AppResult, settings::Theme, AppState};

pub const MAIN: &str = "main";
pub const QUICK: &str = "quick";

/// Shows the dashboard and brings it forward, also when it is minimized or hidden in the tray.
pub fn show_main(app: &AppHandle) -> AppResult<()> {
    if let Some(window) = app.get_webview_window(MAIN) {
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
    }
    Ok(())
}

/// Sets the native theme. The title bar and the page's `prefers-color-scheme` both follow it.
pub fn apply_theme(app: &AppHandle, theme: Theme) -> AppResult<()> {
    for window in [MAIN, QUICK].iter().filter_map(|label| app.get_webview_window(label)) {
        window.set_theme(match theme {
            Theme::System => None,
            Theme::Light => Some(tauri::Theme::Light),
            Theme::Dark => Some(tauri::Theme::Dark),
        })?;
        // Matches the page background, so nothing flashes before the first paint.
        let background = match window.theme()? {
            tauri::Theme::Dark => Color(20, 20, 21, 255),
            _ => Color(250, 250, 250, 255),
        };
        window.set_background_color(Some(background))?;
    }
    Ok(())
}

/// Opens the popup on the monitor in use, or closes it when it is already open.
pub fn toggle_quick_access(app: &AppHandle) {
    let Some(window) = app.get_webview_window(QUICK) else {
        return;
    };
    if window.is_visible().unwrap_or(false) {
        close_quick_access(app);
        return;
    }
    app.state::<AppState>().paste.remember_target();
    // Without a cursor position the popup opens where it was last time.
    let _ = place_near_top(app, &window);
    let _ = show_quick_access(&window);
}

pub fn show_quick_access(window: &WebviewWindow) -> AppResult<()> {
    window.show()?;
    window.set_focus()?;
    window.emit_to(QUICK, "quick:opened", ())?;
    Ok(())
}

/// Hides the popup and returns to the program that was in use.
pub fn close_quick_access(app: &AppHandle) {
    // Asking first matters: hiding a window lets Windows pick any other one for the focus.
    app.state::<AppState>().paste.restore_focus();
    if let Some(window) = app.get_webview_window(QUICK) {
        let _ = window.hide();
    }
}

fn place_near_top(app: &AppHandle, window: &WebviewWindow) -> AppResult<()> {
    let cursor = app.cursor_position()?;
    let monitor = match app.monitor_from_point(cursor.x, cursor.y)? {
        Some(monitor) => monitor,
        None => return Ok(()),
    };
    let area = monitor.work_area();
    let size = window.outer_size()?;
    window.set_position(PhysicalPosition::new(
        area.position.x + (area.size.width.saturating_sub(size.width) / 2) as i32,
        area.position.y + (area.size.height.saturating_sub(size.height) / 3) as i32,
    ))?;
    Ok(())
}

fn is_foreground(window: &Window) -> bool {
    window.hwnd().is_ok_and(|own| own.0 == unsafe { GetForegroundWindow() }.0)
}

pub fn handle_event(window: &Window, event: &WindowEvent) {
    if window.label() == QUICK {
        match event {
            // The window also reports this when its own web content takes the focus.
            WindowEvent::Focused(false) if !is_foreground(window) => {
                let _ = window.hide();
            }
            // Alt+F4 must not destroy the popup, which stays loaded to open quickly.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        }
        return;
    }
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    let app = window.app_handle();
    let close_to_tray = app.state::<AppState>().settings.current().close_to_tray;
    // If hiding fails, let the window close rather than leave it stuck.
    if close_to_tray && window.hide().is_ok() {
        api.prevent_close();
    } else {
        app.exit(0);
    }
}
