fn main() {
    // sqlx embeds the migrations at compile time, so a new file must trigger a rebuild.
    println!("cargo:rerun-if-changed=migrations");

    // Declaring the commands makes Tauri deny them unless a capability allows them.
    let manifest = tauri_build::AppManifest::new().commands(&[
        "get_app_info",
        "get_history_overview",
        "get_settings",
        "update_settings",
        "get_clipboard_history",
        "get_clipboard_item",
        "copy_clipboard_item",
        "delete_clipboard_item",
        "clear_history",
        "pause_monitoring",
        "resume_monitoring",
        "set_item_pinned",
        "get_source_applications",
        "paste_clipboard_item",
        "close_quick_access",
        "get_collections",
        "create_collection",
        "rename_collection",
        "delete_collection",
        "add_item_to_collection",
        "remove_item_from_collection",
        "create_snippet",
        "copy_text",
        "get_excluded_applications",
        "exclude_application",
        "stop_excluding_application",
        "set_start_on_login",
        "create_backup",
        "prepare_restore",
        "confirm_restore",
        "cancel_restore",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("failed to run the Tauri build script");
}
