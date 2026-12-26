use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};

use std::time::Instant;
use tauri::{AppHandle, Manager, PhysicalPosition, State, WebviewWindow};

use crate::app_server::CodexBridge;
use crate::context::{collect_foreground_context, ConsentStore};
use crate::providers::{
    DialogueRouting, ModelOption, ProviderManager, ProviderProfile, ProviderSnapshot,
};
use crate::settings::{
    apply_initial_window, capture_window_position, resize_dialogue_window, WindowSettings,
};
use crate::system_events::workstation_is_locked;
use crate::types::{DialogueRequest, ForegroundContextPreview, ModelResponse, RuntimeStatus};
use crate::window_motion::{self, WindowMotion};

pub struct AppState {
    pub providers: ProviderManager,
    pub consents: Mutex<ConsentStore>,
    pub window_settings: Mutex<WindowSettings>,
    pub initial_window_applied: AtomicBool,
    pub window_motion: Mutex<WindowMotion>,
}

impl AppState {
    pub fn new(app: AppHandle) -> Self {
        let window_settings = WindowSettings::load(&app);
        let codex = CodexBridge::new(app.clone());
        Self {
            providers: ProviderManager::new(&app, codex),
            consents: Mutex::new(ConsentStore::default()),
            window_settings: Mutex::new(window_settings),
            initial_window_applied: AtomicBool::new(false),
            window_motion: Mutex::new(WindowMotion::default()),
        }
    }
}

#[tauri::command]
pub async fn get_runtime_status(state: State<'_, AppState>) -> Result<RuntimeStatus, String> {
    let providers = state.providers.clone();
    tauri::async_runtime::spawn_blocking(move || providers.status())
        .await
        .map_err(|error| format!("runtime status worker failed: {error}"))
}

#[tauri::command]
pub fn get_provider_snapshot(state: State<'_, AppState>) -> ProviderSnapshot {
    state.providers.snapshot()
}

#[tauri::command]
pub fn save_provider_profile(
    profile: ProviderProfile,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    state.providers.save_profile(profile)
}

#[tauri::command]
pub fn delete_provider_profile(
    profile_id: String,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    state.providers.delete_profile(&profile_id)
}

#[tauri::command]
pub fn set_dialogue_routing(
    routing: DialogueRouting,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    state.providers.set_routing(routing)
}

#[tauri::command]
pub async fn list_provider_models(
    profile_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<ModelOption>, String> {
    let providers = state.providers.clone();
    tauri::async_runtime::spawn_blocking(move || providers.list_models(&profile_id))
        .await
        .map_err(|error| format!("provider model worker failed: {error}"))?
}

#[tauri::command]
pub async fn probe_provider(
    profile_id: String,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    let providers = state.providers.clone();
    tauri::async_runtime::spawn_blocking(move || providers.probe(&profile_id))
        .await
        .map_err(|error| format!("provider probe worker failed: {error}"))?
}

#[tauri::command]
pub async fn prompt_provider_credential(
    profile_id: String,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    let providers = state.providers.clone();
    tauri::async_runtime::spawn_blocking(move || providers.prompt_credential(&profile_id))
        .await
        .map_err(|error| format!("credential prompt worker failed: {error}"))?
}

#[tauri::command]
pub fn delete_provider_credential(
    profile_id: String,
    state: State<'_, AppState>,
) -> Result<ProviderSnapshot, String> {
    state.providers.delete_credential(&profile_id)
}

#[tauri::command]
pub fn get_system_locked() -> bool {
    workstation_is_locked()
}

#[tauri::command]
pub fn set_always_on_top(
    enabled: bool,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<(), String> {
    window
        .set_always_on_top(enabled)
        .map_err(|error| error.to_string())?;
    let snapshot = {
        let mut settings = state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        settings.set_always_on_top(enabled);
        settings.clone()
    };
    crate::tray::publish_window_change(
        window.app_handle(),
        crate::events::TrayAction::AlwaysOnTopChanged { enabled },
    );
    snapshot.persist(window.app_handle())
}

#[tauri::command]
pub fn set_click_through(
    enabled: bool,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<(), String> {
    window_motion::cancel_for_window(&window);
    window
        .set_ignore_cursor_events(enabled)
        .map_err(|error| error.to_string())?;
    state
        .window_settings
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .set_click_through(enabled);
    crate::tray::publish_window_change(
        window.app_handle(),
        crate::events::TrayAction::ClickThroughChanged { enabled },
    );
    Ok(())
}

const MAX_LOGICAL_DRAG_DELTA: f64 = 4_096.0;

fn physical_drag_delta(delta: f64, scale_factor: f64) -> Result<i32, String> {
    if !delta.is_finite() || delta.abs() > MAX_LOGICAL_DRAG_DELTA {
        return Err("window drag delta is invalid".to_string());
    }
    if !scale_factor.is_finite() || scale_factor <= 0.0 {
        return Err("window scale factor is invalid".to_string());
    }
    let scaled = (delta * scale_factor).round();
    if scaled < i32::MIN as f64 || scaled > i32::MAX as f64 {
        return Err("scaled window drag delta is out of range".to_string());
    }
    Ok(scaled as i32)
}

#[tauri::command]
pub async fn move_window_by(
    delta_x: f64,
    delta_y: f64,
    window: WebviewWindow,
) -> Result<(), String> {
    window_motion::cancel_for_window(&window);
    window_motion::on_gui(window, move |window| {
        move_window_now(delta_x, delta_y, &window)
    })
    .await
}

fn move_window_now(delta_x: f64, delta_y: f64, window: &WebviewWindow) -> Result<(), String> {
    let scale_factor = window.scale_factor().map_err(|error| error.to_string())?;
    let delta_x = physical_drag_delta(delta_x, scale_factor)?;
    let delta_y = physical_drag_delta(delta_y, scale_factor)?;
    if delta_x == 0 && delta_y == 0 {
        return Ok(());
    }
    let position = window.outer_position().map_err(|error| error.to_string())?;
    window
        .set_position(PhysicalPosition::new(
            position.x.saturating_add(delta_x),
            position.y.saturating_add(delta_y),
        ))
        .map_err(|error| error.to_string())?;
    record_manual_position(window);
    Ok(())
}

pub(crate) fn record_manual_position(window: &WebviewWindow) {
    if let (Some(state), Some(captured)) = (
        window.app_handle().try_state::<AppState>(),
        capture_window_position(window),
    ) {
        state
            .window_settings
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .record_window_position(captured.top_left, captured.size, captured.scale_factor);
    }
}

fn can_wander(window: &WebviewWindow, state: &AppState) -> Result<(), String> {
    let permitted = {
        let settings = state
            .window_settings
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        !settings.dialogue_open && !settings.click_through
    };
    if !permitted || !window.is_visible().map_err(|e| e.to_string())? || workstation_is_locked() {
        return Err("pet window is not available for wandering".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn begin_wander(direction: i8, speed: f64, window: WebviewWindow) -> Result<u64, String> {
    window_motion::on_gui(window, move |window| {
        let state = window.state::<AppState>();
        can_wander(&window, &state)?;
        let geometry = window_motion::geometry(&window)?;
        let anchor = state
            .window_settings
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .position
            .ok_or_else(|| "manual pet anchor is not initialized".to_string())?;
        let result = state
            .window_motion
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .begin(direction, speed, geometry, anchor, Instant::now());
        result
    })
    .await
}

#[tauri::command]
pub async fn step_wander(session: u64, window: WebviewWindow) -> Result<bool, String> {
    window_motion::on_gui(window, move |window| {
        let state = window.state::<AppState>();
        if can_wander(&window, &state).is_err() {
            state
                .window_motion
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .cancel(Some(session));
            return Ok(false);
        }
        let geometry = match window_motion::geometry(&window) {
            Ok(geometry) => geometry,
            Err(_) => {
                state
                    .window_motion
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .cancel(Some(session));
                return Ok(false);
            }
        };
        let plan = state
            .window_motion
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .step(session, geometry, Instant::now());
        let Some((target, active)) = plan else {
            return Ok(false);
        };
        // No state lock may be held while set_position dispatches native events.
        if target != geometry.position {
            if let Err(error) = window.set_position(target) {
                state
                    .window_motion
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .cancel(Some(session));
                return Err(error.to_string());
            }
        }
        Ok(active)
    })
    .await
}

#[tauri::command]
pub async fn cancel_wander(session: Option<u64>, window: WebviewWindow) -> Result<(), String> {
    window
        .state::<AppState>()
        .window_motion
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .cancel(session);
    // Acknowledge only after any already executing GUI mutation has finished.
    window_motion::on_gui(window, |_| Ok(())).await
}

#[tauri::command]
pub fn set_dialogue_open(
    open: bool,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<(), String> {
    set_dialogue_window_state(&window, &state, open)
}

pub(crate) fn set_dialogue_window_state(
    window: &WebviewWindow,
    state: &AppState,
    open: bool,
) -> Result<(), String> {
    window_motion::cancel_for_window(window);
    let compact_origin = {
        let settings = state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if settings.dialogue_open == open {
            return Ok(());
        }
        settings.compact_origin
    };

    // Never hold state guards across a native window API: native events can
    // synchronously re-enter application handlers (including motion cancellation).
    let layout = resize_dialogue_window(window, open, compact_origin)?;
    state
        .window_settings
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .commit_dialogue_layout(layout);
    Ok(())
}

#[tauri::command]
pub fn show_when_ready(window: WebviewWindow, state: State<'_, AppState>) -> Result<(), String> {
    // Native window mutations are intentionally deferred until the renderer has
    // decoded and painted its first atlas frame. Performing them inside Tauri's
    // synchronous setup hook can race WebView2 and abort the entire process.
    window.show().map_err(|error| error.to_string())?;
    if !state.initial_window_applied.swap(true, Ordering::AcqRel) {
        let settings = state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        apply_initial_window(&window, &settings)?;
        record_manual_position(&window);
    }
    Ok(())
}

#[tauri::command]
pub fn hide_window(window: WebviewWindow, state: State<'_, AppState>) -> Result<(), String> {
    window_motion::cancel_for_window(&window);
    let snapshot = {
        let settings = state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        settings.clone()
    };
    snapshot.persist(window.app_handle())?;
    window.hide().map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn send_dialogue(
    request: DialogueRequest,
    state: State<'_, AppState>,
) -> Result<ModelResponse, String> {
    let text = request.text.trim();
    if text.is_empty() {
        return Err("message is empty".to_string());
    }
    if text.chars().count() > 2_000 {
        return Err("message exceeds the 2000 character limit".to_string());
    }

    let approved_context = match request.context.as_ref() {
        Some(context) => {
            let mut consents = state
                .consents
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            match consents.consume(context) {
                Ok(context) => Some(context),
                Err(error) => return Err(format!("desktop context was not authorized: {error}")),
            }
        }
        None => None,
    };

    let providers = state.providers.clone();
    tauri::async_runtime::spawn_blocking(move || providers.send_dialogue(request, approved_context))
        .await
        .map_err(|error| format!("provider worker failed: {error}"))?
        .map_err(|error| format!("provider request failed: {error}"))
}

#[tauri::command]
pub fn get_foreground_context(
    state: State<'_, AppState>,
) -> Result<ForegroundContextPreview, String> {
    let (preview, _consent_record) = collect_foreground_context()?;
    state
        .consents
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .insert(preview.clone());
    Ok(preview)
}

#[tauri::command]
pub fn release_context(consent_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state
        .consents
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .release(&consent_id);
    Ok(())
}

#[tauri::command]
pub fn quit_companion(window: WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the companion window can exit".into());
    }
    let app = window.app_handle();
    crate::tray::persist_window_state(app, &window);
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::physical_drag_delta;

    #[test]
    fn drag_delta_respects_monitor_scale() {
        assert_eq!(physical_drag_delta(12.0, 1.5), Ok(18));
        assert_eq!(physical_drag_delta(-7.0, 2.0), Ok(-14));
    }

    #[test]
    fn drag_delta_rejects_unbounded_or_invalid_input() {
        assert!(physical_drag_delta(4_097.0, 1.0).is_err());
        assert!(physical_drag_delta(f64::NAN, 1.0).is_err());
        assert!(physical_drag_delta(1.0, 0.0).is_err());
    }
}
