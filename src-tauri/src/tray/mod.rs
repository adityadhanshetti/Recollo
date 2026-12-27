use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

use crate::{error::AppResult, settings::SettingsPatch, window, AppState};

const OPEN: &str = "open";
const HISTORY: &str = "history";
const SETTINGS: &str = "settings";
const QUIT: &str = "quit";
const MONITORING: &str = "monitoring";

/// Kept so its label can follow the monitoring state.
struct MonitoringItem(MenuItem<Wry>);

/// Tells the dashboard which section to show.
const NAVIGATE: &str = "app:navigate";

pub fn create(app: &AppHandle, is_monitoring: bool) -> AppResult<()> {
    let open = MenuItem::with_id(app, OPEN, "Open Recollo", true, None::<&str>)?;
    let history = MenuItem::with_id(app, HISTORY, "Open clipboard history", true, None::<&str>)?;
    let monitoring = MenuItem::with_id(app, MONITORING, monitoring_label(is_monitoring), true, None::<&str>)?;
    let settings = MenuItem::with_id(app, SETTINGS, "Settings", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&open, &history, &monitoring, &settings, &separator, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            OPEN => open_section(app, None),
            HISTORY => open_section(app, Some("all")),
            SETTINGS => open_section(app, Some("settings")),
            MONITORING => toggle_monitoring(app),
            QUIT => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                open_section(tray.app_handle(), None);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.tooltip(tooltip(is_monitoring)).build(app)?;
    app.manage(MonitoringItem(monitoring));
    Ok(())
}

pub fn show_monitoring(app: &AppHandle, is_monitoring: bool) {
    if let Some(item) = app.try_state::<MonitoringItem>() {
        let _ = item.0.set_text(monitoring_label(is_monitoring));
    }
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(tooltip(is_monitoring)));
    }
}

fn monitoring_label(is_monitoring: bool) -> &'static str {
    if is_monitoring {
        "Pause monitoring"
    } else {
        "Resume monitoring"
    }
}

fn tooltip(is_monitoring: bool) -> &'static str {
    if is_monitoring {
        "Recollo"
    } else {
        "Recollo, paused"
    }
}

fn toggle_monitoring(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let monitoring = !app.state::<AppState>().settings.current().monitoring;
        let _ = crate::change_settings(
            &app,
            SettingsPatch { monitoring: Some(monitoring), ..Default::default() },
        )
        .await;
    });
}

fn open_section(app: &AppHandle, section: Option<&str>) {
    // Nothing useful can be done if Windows refuses, and the tray stays usable for another try.
    if let Some(section) = section {
        let _ = app.emit_to(window::MAIN, NAVIGATE, section);
    }
    let _ = window::show_main(app);
}
