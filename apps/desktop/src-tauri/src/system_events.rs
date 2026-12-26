use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};
use windows_sys::Win32::System::StationsAndDesktops::{
    CloseDesktop, OpenInputDesktop, SwitchDesktop, DESKTOP_SWITCHDESKTOP,
};

use crate::events::{DomainEvent, DOMAIN_EVENT_NAME};

const POLL_INTERVAL: Duration = Duration::from_secs(1);
const SUSPEND_GAP: Duration = Duration::from_secs(15);

pub fn install(app: AppHandle) {
    std::thread::spawn(move || {
        let mut previous_lock_state = workstation_is_locked();
        if previous_lock_state {
            let _ = app.emit(DOMAIN_EVENT_NAME, DomainEvent::SystemLocked);
        }
        let mut previous_tick = Instant::now();

        loop {
            std::thread::sleep(POLL_INTERVAL);
            let now = Instant::now();
            let elapsed = now.saturating_duration_since(previous_tick);
            previous_tick = now;

            for event in inferred_power_events(elapsed) {
                if let Some(window) = app.get_webview_window("main") {
                    crate::window_motion::cancel_for_window(&window);
                }
                if app.emit(DOMAIN_EVENT_NAME, event).is_err() {
                    return;
                }
            }

            let locked = workstation_is_locked();
            if locked != previous_lock_state {
                if let Some(window) = app.get_webview_window("main") {
                    crate::window_motion::cancel_for_window(&window);
                }
                let event = if locked {
                    DomainEvent::SystemLocked
                } else {
                    DomainEvent::SystemUnlocked
                };
                if app.emit(DOMAIN_EVENT_NAME, event).is_err() {
                    return;
                }
                previous_lock_state = locked;
            }
        }
    });
}

fn inferred_power_events(elapsed: Duration) -> Vec<DomainEvent> {
    if elapsed >= SUSPEND_GAP {
        // Windows pauses this polling thread while sleeping. On wake, emit the
        // missed suspend edge immediately before resume so the renderer can
        // reconcile animation state without pretending we observed WM_POWERBROADCAST.
        vec![DomainEvent::SystemSuspend, DomainEvent::SystemResume]
    } else {
        Vec::new()
    }
}

pub(crate) fn workstation_is_locked() -> bool {
    unsafe {
        let desktop = OpenInputDesktop(0, 0, DESKTOP_SWITCHDESKTOP);
        if desktop.is_null() {
            return true;
        }
        let interactive = SwitchDesktop(desktop) != 0;
        CloseDesktop(desktop);
        !interactive
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::inferred_power_events;
    use crate::events::DomainEvent;

    #[test]
    fn ordinary_poll_does_not_emit_power_events() {
        assert!(inferred_power_events(Duration::from_secs(1)).is_empty());
    }

    #[test]
    fn a_long_clock_gap_reconciles_suspend_then_resume() {
        assert_eq!(
            inferred_power_events(Duration::from_secs(30)),
            vec![DomainEvent::SystemSuspend, DomainEvent::SystemResume]
        );
    }
}
