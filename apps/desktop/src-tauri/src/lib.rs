mod app_server;
mod commands;
mod context;
mod credentials;
mod events;
mod providers;
mod schema;
mod settings;
mod system_events;
mod tray;
mod types;
mod window_motion;

use tauri::{webview::PageLoadEvent, Manager, WindowEvent};

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                tray::restore_window(app, &window, false);
            }
        }))
        .on_page_load(|webview, payload| {
            if payload.event() != PageLoadEvent::Finished || webview.label() != "main" {
                return;
            }
            // Renderer readiness remains the preferred path because it waits
            // for an atlas frame. This page-load fallback prevents a failed
            // image/GPU initialization from leaving a healthy process hidden
            // forever. The window is transparent, so no opaque frame is shown.
            if let Some(window) = webview.app_handle().get_webview_window("main") {
                let _ = window.show();
            }
        })
        .setup(|app| {
            // Migration is deliberately best-effort: a damaged or inaccessible
            // legacy profile must never prevent the public app from starting.
            // The helper only copies allow-listed JSON files and never removes
            // data owned by the old application identity.
            let preview = cfg!(feature = "portrait-preview");
            if preview != (app.config().identifier == "io.github.zh3zhou.apulupie.preview") {
                return Err("Preview builds require an isolated application identifier".into());
            }
            if !preview {
                let _migration = settings::migrate_legacy_app_data(app.handle());
            }
            app.manage(commands::AppState::new(app.handle().clone()));
            let window = app
                .get_webview_window("main")
                .ok_or_else(|| tauri::Error::WindowNotFound)?;
            tray::install(app)?;
            system_events::install(app.handle().clone());

            let observed_window = window.clone();
            let app_handle = app.handle().clone();
            window.on_window_event(move |event| match event {
                WindowEvent::Resized(_)
                | WindowEvent::ScaleFactorChanged { .. }
                | WindowEvent::Focused(false) => {
                    window_motion::cancel_for_window(&observed_window);
                }
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    tray::persist_window_state(&app_handle, &observed_window);
                    let _ = observed_window.hide();
                }
                _ => {}
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_runtime_status,
            commands::get_provider_snapshot,
            commands::save_provider_profile,
            commands::delete_provider_profile,
            commands::set_dialogue_routing,
            commands::list_provider_models,
            commands::probe_provider,
            commands::prompt_provider_credential,
            commands::delete_provider_credential,
            commands::get_system_locked,
            commands::set_always_on_top,
            commands::set_click_through,
            commands::move_window_by,
            commands::begin_wander,
            commands::step_wander,
            commands::cancel_wander,
            commands::set_dialogue_open,
            commands::show_when_ready,
            commands::hide_window,
            commands::quit_companion,
            commands::send_dialogue,
            commands::get_foreground_context,
            commands::release_context,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Apulupie desktop host");
}
