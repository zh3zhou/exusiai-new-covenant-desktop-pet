use tauri::image::Image;
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, AppHandle, Emitter, Manager, WebviewWindow};

use crate::commands::{set_dialogue_window_state, AppState};
use crate::events::{TrayAction, TRAY_EVENT_NAME};
use crate::settings::capture_window_position;

pub fn install(app: &mut App) -> tauri::Result<()> {
    let (initial_always_on_top, initial_click_through) = app
        .try_state::<AppState>()
        .map(|state| {
            let settings = state
                .window_settings
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            (settings.always_on_top, settings.click_through)
        })
        .unwrap_or((true, false));

    let open_dialogue = MenuItem::with_id(app, "open-dialogue", "打开对话", true, None::<&str>)?;
    let restore = MenuItem::with_id(app, "restore", "恢复宠物", true, None::<&str>)?;
    let form_angel = MenuItem::with_id(app, "form-angel", "形态：新约能天使", true, None::<&str>)?;
    let form_child = MenuItem::with_id(app, "form-child", "形态：幼年蕾缪乐", true, None::<&str>)?;
    let form_apple = MenuItem::with_id(app, "form-apple", "形态：苹果乐", true, None::<&str>)?;
    let toggle_lock = MenuItem::with_id(app, "toggle-lock", "切换形态锁定", true, None::<&str>)?;
    let always_on_top = CheckMenuItem::with_id(
        app,
        "always-on-top",
        "始终置顶",
        true,
        initial_always_on_top,
        None::<&str>,
    )?;
    let click_through = CheckMenuItem::with_id(
        app,
        "click-through",
        "鼠标穿透",
        true,
        initial_click_through,
        None::<&str>,
    )?;
    let hide = MenuItem::with_id(app, "hide", "隐藏到托盘", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open_dialogue,
            &restore,
            &form_angel,
            &form_child,
            &form_apple,
            &toggle_lock,
            &always_on_top,
            &click_through,
            &hide,
            &quit,
        ],
    )?;

    let always_on_top_item = always_on_top.clone();
    let click_through_item = click_through.clone();
    TrayIconBuilder::with_id("main-tray")
        .icon(original_placeholder_icon())
        .tooltip("蕾缪乐 Codex Companion")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(move |app, event| {
            let Some(window) = app.get_webview_window("main") else {
                return;
            };
            match event.id().as_ref() {
                "open-dialogue" => {
                    open_dialogue_from_tray(app, &window, &click_through_item);
                }
                "restore" => {
                    restore_from_tray(app, &window, &click_through_item);
                }
                "form-angel" => emit_form(app, "new-covenant-angel"),
                "form-child" => emit_form(app, "child-remiel"),
                "form-apple" => emit_form(app, "apple-remiel"),
                "toggle-lock" => {
                    let _ = app.emit(TRAY_EVENT_NAME, TrayAction::ToggleFormLock);
                }
                "always-on-top" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let enabled = !state
                            .window_settings
                            .lock()
                            .unwrap_or_else(|poisoned| poisoned.into_inner())
                            .always_on_top;
                        if window.set_always_on_top(enabled).is_ok() {
                            let snapshot = {
                                let mut settings = state
                                    .window_settings
                                    .lock()
                                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                                settings.set_always_on_top(enabled);
                                settings.clone()
                            };
                            let _ = snapshot.persist(app);
                            let _ = always_on_top_item.set_checked(enabled);
                            let _ = app
                                .emit(TRAY_EVENT_NAME, TrayAction::AlwaysOnTopChanged { enabled });
                        }
                    }
                }
                "click-through" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let enabled = !state
                            .window_settings
                            .lock()
                            .unwrap_or_else(|poisoned| poisoned.into_inner())
                            .click_through;
                        if window.set_ignore_cursor_events(enabled).is_ok() {
                            state
                                .window_settings
                                .lock()
                                .unwrap_or_else(|poisoned| poisoned.into_inner())
                                .set_click_through(enabled);
                            let _ = click_through_item.set_checked(enabled);
                            let _ = app
                                .emit(TRAY_EVENT_NAME, TrayAction::ClickThroughChanged { enabled });
                        }
                    }
                }
                "hide" => {
                    persist_window_state(app, &window);
                    let _ = window.hide();
                }
                "quit" => {
                    persist_window_state(app, &window);
                    app.exit(0);
                }
                _ => {}
            }
        })
        .build(app)?;
    Ok(())
}

fn emit_form(app: &AppHandle, form: &'static str) {
    let _ = app.emit(TRAY_EVENT_NAME, TrayAction::SelectForm { form });
}

fn open_dialogue_from_tray(
    app: &AppHandle,
    window: &WebviewWindow,
    click_through_item: &CheckMenuItem<tauri::Wry>,
) {
    if let Some(state) = app.try_state::<AppState>() {
        let _ = window.set_ignore_cursor_events(false);
        state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .set_click_through(false);
        let _ = click_through_item.set_checked(false);
        if set_dialogue_window_state(window, &state, true).is_err() {
            return;
        }
    }
    let _ = window.show();
    let _ = window.set_focus();
    let _ = app.emit(
        TRAY_EVENT_NAME,
        TrayAction::ClickThroughChanged { enabled: false },
    );
    let _ = app.emit(TRAY_EVENT_NAME, TrayAction::OpenDialogue);
}

fn restore_from_tray(
    app: &AppHandle,
    window: &WebviewWindow,
    click_through_item: &CheckMenuItem<tauri::Wry>,
) {
    let _ = window.set_ignore_cursor_events(false);
    if let Some(state) = app.try_state::<AppState>() {
        state
            .window_settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .set_click_through(false);
    }
    let _ = click_through_item.set_checked(false);
    let _ = window.show();
    let _ = window.set_focus();
    let _ = app.emit(
        TRAY_EVENT_NAME,
        TrayAction::ClickThroughChanged { enabled: false },
    );
}

pub fn persist_window_state(app: &AppHandle, window: &WebviewWindow) {
    if let Some(state) = app.try_state::<AppState>() {
        let captured = capture_window_position(window);
        let snapshot = {
            let mut settings = state
                .window_settings
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if let Some(captured) = captured {
                settings.record_window_position(
                    captured.top_left,
                    captured.size,
                    captured.scale_factor,
                );
            }
            settings.clone()
        };
        let _ = snapshot.persist(app);
    }
}

fn original_placeholder_icon() -> Image<'static> {
    let size = 16_u32;
    let mut rgba = Vec::with_capacity((size * size * 4) as usize);
    for y in 0..size {
        for x in 0..size {
            let dx = x as i32 - 7;
            let dy = y as i32 - 7;
            let inside = dx * dx + dy * dy <= 42;
            let highlight = inside && x < 7 && y < 7;
            let pixel = if highlight {
                [238, 231, 255, 255]
            } else if inside {
                [126, 96, 191, 255]
            } else {
                [0, 0, 0, 0]
            };
            rgba.extend_from_slice(&pixel);
        }
    }
    Image::new_owned(rgba, size, size)
}

#[cfg(test)]
mod tests {
    use super::original_placeholder_icon;

    #[test]
    fn tray_icon_is_an_original_rgba_placeholder() {
        let icon = original_placeholder_icon();
        assert_eq!(icon.width(), 16);
        assert_eq!(icon.height(), 16);
        assert_eq!(icon.rgba().len(), 16 * 16 * 4);
    }
}
