use tauri::image::Image;
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, AppHandle, Emitter, Manager, WebviewWindow};

use crate::commands::{
    record_manual_position, set_always_on_top, set_click_through, set_dialogue_window_state,
    AppState,
};
use crate::events::{TrayAction, TRAY_EVENT_NAME};
use crate::settings::recover_window_position;
use crate::window_motion::cancel_for_window;

struct TrayChecks {
    always_on_top: CheckMenuItem<tauri::Wry>,
    click_through: CheckMenuItem<tauri::Wry>,
}

fn window_flags(state: &AppState) -> (bool, bool) {
    let settings = state
        .window_settings
        .lock()
        .unwrap_or_else(|error| error.into_inner());
    (settings.always_on_top, settings.click_through)
}

fn sync_window_checks(app: &AppHandle) {
    let (Some(items), Some(state)) = (app.try_state::<TrayChecks>(), app.try_state::<AppState>())
    else {
        return;
    };
    let (on_top, passthrough) = window_flags(&state);
    // Menu operations may re-enter the main loop. Never hold a settings lock.
    let _ = items.always_on_top.set_checked(on_top);
    let _ = items.click_through.set_checked(passthrough);
}

pub(crate) fn publish_window_change(app: &AppHandle, event: TrayAction) {
    sync_window_checks(app);
    let _ = app.emit(TRAY_EVENT_NAME, event);
}

pub fn install(app: &mut App) -> tauri::Result<()> {
    let (initial_always_on_top, initial_click_through) = app
        .try_state::<AppState>()
        .map(|state| window_flags(&state))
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

    app.manage(TrayChecks {
        always_on_top,
        click_through,
    });
    TrayIconBuilder::with_id("main-tray")
        .icon(tray_icon(app.default_window_icon()))
        .tooltip("阿噗噜派！ · 小乐")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(move |app, event| {
            let Some(window) = app.get_webview_window("main") else {
                return;
            };
            cancel_for_window(&window);
            match event.id().as_ref() {
                "open-dialogue" => restore_window(app, &window, true),
                "restore" => restore_window(app, &window, false),
                "form-angel" => emit_form(app, "new-covenant-angel"),
                "form-child" => emit_form(app, "child-remiel"),
                "form-apple" => emit_form(app, "apple-remiel"),
                "toggle-lock" => {
                    let _ = app.emit(TRAY_EVENT_NAME, TrayAction::ToggleFormLock);
                }
                "always-on-top" | "click-through" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let (on_top, passthrough) = window_flags(&state);
                        let result = if event.id().as_ref() == "always-on-top" {
                            set_always_on_top(!on_top, window.clone(), state)
                        } else {
                            set_click_through(!passthrough, window.clone(), state)
                        };
                        if result.is_err() {
                            // Windows toggles a check item before dispatching the menu event.
                            sync_window_checks(app);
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

pub(crate) fn restore_window(app: &AppHandle, window: &WebviewWindow, open_dialogue: bool) {
    cancel_for_window(window);
    if let Some(state) = app.try_state::<AppState>() {
        let _ = set_click_through(false, window.clone(), state);
    }
    if let Ok(true) = recover_window_position(window) {
        record_manual_position(window);
    }
    let opened = open_dialogue
        && app
            .try_state::<AppState>()
            .is_some_and(|state| set_dialogue_window_state(window, &state, true).is_ok());
    // A resize failure must not strand a hidden window.
    let _ = window.show();
    let _ = window.set_focus();
    if opened {
        let _ = app.emit(TRAY_EVENT_NAME, TrayAction::OpenDialogue);
    }
}

pub fn persist_window_state(app: &AppHandle, window: &WebviewWindow) {
    cancel_for_window(window);
    if let Some(state) = app.try_state::<AppState>() {
        let snapshot = {
            let settings = state
                .window_settings
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            settings.clone()
        };
        let _ = snapshot.persist(app);
    }
}

fn tray_icon<'a>(packaged: Option<&Image<'a>>) -> Image<'a> {
    if let Some(icon) = packaged {
        return icon.clone();
    }
    // Retain a visible fallback for development builds without a packaged icon.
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
    use super::{tray_icon, Image};

    #[test]
    fn tray_prefers_the_packaged_application_icon() {
        let packaged = Image::new_owned(vec![24, 32, 40, 255], 1, 1);
        let icon = tray_icon(Some(&packaged));
        assert_eq!(icon.rgba(), packaged.rgba());
    }

    #[test]
    fn tray_still_has_a_visible_icon_without_packaged_artwork() {
        let icon = tray_icon(None);
        assert_eq!(icon.width(), 16);
        assert_eq!(icon.height(), 16);
        assert_eq!(icon.rgba().len(), 16 * 16 * 4);
    }
}
