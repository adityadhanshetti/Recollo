use std::sync::atomic::{AtomicBool, Ordering::Relaxed};

use tauri::{
    window::Color, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewWindow, Window,
    WindowEvent,
};

use windows::Win32::{
    Foundation::HWND,
    Graphics::Dwm::{DwmSetWindowAttribute, DWMSBT_TRANSIENTWINDOW, DWMWA_SYSTEMBACKDROP_TYPE},
    UI::{
        Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON},
        WindowsAndMessaging::GetForegroundWindow,
    },
};

use crate::{
    error::AppResult,
    settings::{SettingsPatch, Theme},
    AppState,
};

pub const MAIN: &str = "main";
pub const QUICK: &str = "quick";
/// Free space around the popup on small screens.
const SCREEN_MARGIN: f64 = 32.0;

/// What someone changed with the mouse since the popup opened.
static RESIZED: AtomicBool = AtomicBool::new(false);
static MOVED: AtomicBool = AtomicBool::new(false);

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
        // The page is translucent. Without glass it needs a solid color behind it.
        let background = match window.theme()? {
            _ if has_glass(&window) => Color(0, 0, 0, 0),
            tauri::Theme::Dark => Color(20, 20, 21, 255),
            _ => Color(250, 250, 250, 255),
        };
        window.set_background_color(Some(background))?;
    }
    Ok(())
}

/// Asks Windows to blur what is behind the window. Windows 10 and early Windows 11 refuse.
fn has_glass(window: &WebviewWindow) -> bool {
    let backdrop = DWMSBT_TRANSIENTWINDOW;
    window.hwnd().is_ok_and(|hwnd| unsafe {
        DwmSetWindowAttribute(
            HWND(hwnd.0),
            DWMWA_SYSTEMBACKDROP_TYPE,
            (&raw const backdrop).cast(),
            size_of_val(&backdrop) as u32,
        )
        .is_ok()
    })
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
    apply_size(app, &window);
    // Without a cursor position the popup opens where it was last time.
    let _ = place_popup(app, &window);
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
        hide_quick_access(&window.as_ref().window());
    }
}

/// Uses the size someone chose, as far as the screen allows.
fn apply_size(app: &AppHandle, window: &WebviewWindow) {
    let settings = app.state::<AppState>().settings.current();
    let (mut width, mut height) = (f64::from(settings.quick_width), f64::from(settings.quick_height));
    let monitor = app.cursor_position().and_then(|cursor| app.monitor_from_point(cursor.x, cursor.y));
    if let Ok(Some(monitor)) = monitor {
        let area = monitor.work_area().size.to_logical::<f64>(monitor.scale_factor());
        width = width.min(area.width - SCREEN_MARGIN);
        height = height.min(area.height - SCREEN_MARGIN);
    }
    let _ = window.set_size(LogicalSize::new(width, height));
}

/// Hides the popup, and remembers its size and place if someone changed them with the mouse.
pub fn hide_quick_access(window: &Window) {
    let (is_resized, is_moved) = (RESIZED.swap(false, Relaxed), MOVED.swap(false, Relaxed));
    let mut patch = SettingsPatch::default();
    let scale = window.scale_factor().unwrap_or(1.0);
    if let (true, Ok(size)) = (is_resized, window.inner_size()) {
        let size = size.to_logical::<f64>(scale);
        patch.quick_width = Some(size.width.round() as u32);
        patch.quick_height = Some(size.height.round() as u32);
    }
    if let (true, Ok(place), Ok(Some(monitor))) =
        (is_moved, window.outer_position(), window.current_monitor())
    {
        let corner = monitor.work_area().position;
        let offset = |own: i32, corner: i32| (f64::from(own - corner) / scale).round() as i32;
        patch.quick_place = Some(Some((offset(place.x, corner.x), offset(place.y, corner.y))));
    }
    let _ = window.hide();
    if is_resized || is_moved {
        let app = window.app_handle().clone();
        tauri::async_runtime::spawn(async move {
            let _ = app.state::<AppState>().settings.update(patch).await;
        });
    }
}

/// Sizes and places that Recollo sets itself are reported like those someone chose with the mouse.
fn note_change(window: &Window, change: &AtomicBool) {
    if is_mouse_down() && window.is_visible().unwrap_or(false) {
        change.store(true, Relaxed);
    }
}

fn is_mouse_down() -> bool {
    unsafe { GetAsyncKeyState(i32::from(VK_LBUTTON.0)) < 0 }
}

/// Opens where it was dragged to, on whichever screen is in use, and otherwise near the top.
fn place_popup(app: &AppHandle, window: &WebviewWindow) -> AppResult<()> {
    let cursor = app.cursor_position()?;
    let monitor = match app.monitor_from_point(cursor.x, cursor.y)? {
        Some(monitor) => monitor,
        None => return Ok(()),
    };
    let area = monitor.work_area();
    let size = window.outer_size()?;
    let free = (
        area.size.width.saturating_sub(size.width) as i32,
        area.size.height.saturating_sub(size.height) as i32,
    );
    let scaled = |offset: i32| (f64::from(offset) * monitor.scale_factor()).round() as i32;
    let (x, y) = match app.state::<AppState>().settings.current().quick_place {
        // The whole popup stays on the screen, also when it was dragged past an edge.
        Some((x, y)) => (scaled(x).clamp(0, free.0), scaled(y).clamp(0, free.1)),
        None => (free.0 / 2, free.1 / 3),
    };
    window.set_position(PhysicalPosition::new(area.position.x + x, area.position.y + y))?;
    Ok(())
}

fn is_foreground(window: &Window) -> bool {
    window.hwnd().is_ok_and(|own| own.0 == unsafe { GetForegroundWindow() }.0)
}

pub fn handle_event(window: &Window, event: &WindowEvent) {
    if window.label() == QUICK {
        match event {
            // The window also reports this when its own web content takes the focus.
            WindowEvent::Focused(false) if !is_foreground(window) => hide_quick_access(window),
            WindowEvent::Resized(_) => note_change(window, &RESIZED),
            WindowEvent::Moved(_) => note_change(window, &MOVED),
            // Alt+F4 must not destroy the popup, which stays loaded to open quickly.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                hide_quick_access(window);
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
