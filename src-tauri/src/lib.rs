// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Innowit One - Business Operating System
//! Tauri 2 desktop application with embedded PostgreSQL and Express backend sidecar.

pub mod config;
pub mod lifecycle;
pub mod sidecar;
pub mod secrets;

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};

use serde::{Deserialize, Serialize};

// ---------------------------------------------------------------------------
// Notification bridge types (Phase 2.7)
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize)]
pub struct NotificationPayload {
    pub title: String,
    pub body: String,
    /// Optional deep-link target: "channel/<id>" | "dm/<id>" | "notification/<id>"
    pub target: Option<String>,
    /// Whether the notification is silent (no sound).
    pub silent: Option<bool>,
}

// ---------------------------------------------------------------------------
// Tauri commands for frontend communication
// ---------------------------------------------------------------------------

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! Welcome to Innowit One.", name)
}

#[tauri::command]
async fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
fn minimize_to_tray(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        window.hide().unwrap();
    }
}

#[tauri::command]
fn show_window(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        window.show().unwrap();
        window.set_focus().unwrap();
    }
}

#[tauri::command]
fn hide_window(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        window.hide().unwrap();
    }
}

// ---------------------------------------------------------------------------
// Phase 2.7 — Native notification bridge
// ---------------------------------------------------------------------------

#[tauri::command]
async fn send_native_notification(
    app: tauri::AppHandle,
    payload: NotificationPayload,
) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;

    if payload.silent.unwrap_or(false) {
        return Ok(());
    }

    app.notification()
        .builder()
        .title(&payload.title)
        .body(&payload.body)
        .show()
        .map_err(|e| format!("Notification error: {}", e))?;

    Ok(())
}

#[tauri::command]
async fn check_notification_permission(app: tauri::AppHandle) -> Result<String, String> {
    use tauri_plugin_notification::NotificationExt;

    let state = app
        .notification()
        .permission_state()
        .map_err(|e| format!("Permission check error: {}", e))?;

    Ok(format!("{:?}", state).to_lowercase())
}

// ---------------------------------------------------------------------------
// Phase 2.7 — Deep navigation
// ---------------------------------------------------------------------------

#[tauri::command]
fn navigate_to_channel(app: tauri::AppHandle, target: String) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        window
            .emit("navigate", serde_json::json!({ "target": target }))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Backend connectivity commands (replaces probe_server_connectivity)
// ---------------------------------------------------------------------------

#[tauri::command]
async fn get_backend_config(state: tauri::State<'_, lifecycle::LifecycleState>) -> Result<sidecar::BackendConfig, String> {
    state.get_backend_config().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn check_backend_health(state: tauri::State<'_, lifecycle::LifecycleState>) -> Result<sidecar::BackendHealth, String> {
    state.check_backend_health().await
}

#[tauri::command]
async fn get_startup_status(state: tauri::State<'_, lifecycle::LifecycleState>) -> Result<lifecycle::StartupStatus, String> {
    Ok(state.startup_status().await)
}

#[tauri::command]
async fn trigger_startup_sequence(app: tauri::AppHandle, state: tauri::State<'_, lifecycle::LifecycleState>) -> Result<(), String> {
    state.startup(app).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn shutdown_services(state: tauri::State<'_, lifecycle::LifecycleState>) -> Result<(), String> {
    state.shutdown().await.map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Application entry point
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let lifecycle_state = lifecycle::LifecycleState::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_positioner::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(lifecycle_state)
        .setup(|app| {
            // Setup logging
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Debug)
                        .build(),
                )?;
            }

            // Create system tray
            let quit = MenuItem::with_id(app, "quit", "Quit Innowit One", true, None::<&str>)?;
            let show = MenuItem::with_id(app, "show", "Show Innowit One", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide to Tray", true, None::<&str>)?;

            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().unwrap())
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "quit" => {
                        // Trigger graceful shutdown
                        let lifecycle = app.state::<lifecycle::LifecycleState>();
                        tauri::async_runtime::block_on(async move {
                            let _ = lifecycle.shutdown().await;
                        });
                        std::process::exit(0);
                    }
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            window.show().unwrap();
                            window.set_focus().unwrap();
                        }
                    }
                    "hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            window.hide().unwrap();
                        }
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::Click { .. } = event {
                        if let Some(window) = tray.app_handle().get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                window.hide().unwrap();
                            } else {
                                window.show().unwrap();
                                window.set_focus().unwrap();
                            }
                        }
                    }
                })
                .build(app)?;

            // Handle window close: hide to tray rather than quit (unless explicit quit)
            if let Some(window) = app.get_webview_window("main") {
                let window_clone = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        window_clone.hide().unwrap();
                    }
                });
            }

            // Initialize lifecycle manager and start services
            let app_handle = app.handle().clone();
            let app_handle_for_init = app_handle.clone();
            tauri::async_runtime::spawn(async move {
                let lifecycle_state = app_handle.state::<lifecycle::LifecycleState>();
                if let Err(e) = lifecycle_state.initialize(app_handle_for_init).await {
                    log::error!("Failed to initialize lifecycle: {}", e);
                    // Surface the real failure to the UI instead of letting
                    // every page fail later with "Failed to fetch" (DEF-006).
                    if let Err(emit_err) = app_handle.emit(
                        "backend-error",
                        serde_json::json!({ "message": format!("{:#}", e), "phase": "failed" }),
                    ) {
                        log::error!("Failed to emit backend-error event: {}", emit_err);
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            get_app_version,
            minimize_to_tray,
            show_window,
            hide_window,
            // Phase 2.7 — notification bridge
            send_native_notification,
            check_notification_permission,
            // Phase 2.7 — deep navigation helper
            navigate_to_channel,
            // Backend lifecycle management
            get_backend_config,
            check_backend_health,
            get_startup_status,
            trigger_startup_sequence,
            shutdown_services,
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}