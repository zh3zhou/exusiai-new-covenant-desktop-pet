//! Confined movement of our own pet window. The renderer never supplies a target.
use std::time::{Duration, Instant};

use tauri::{Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

use crate::commands::AppState;
use crate::settings::SavedPosition;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Geometry {
    pub position: PhysicalPosition<i32>,
    pub size: PhysicalSize<u32>,
    pub work_position: PhysicalPosition<i32>,
    pub work_size: PhysicalSize<u32>,
    pub scale: f64,
}

impl Geometry {
    fn same_environment(self, other: Self) -> bool {
        self.size == other.size
            && self.work_position == other.work_position
            && self.work_size == other.work_size
            && self.scale == other.scale
    }
}

pub fn geometry(window: &WebviewWindow) -> Result<Geometry, String> {
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "pet monitor is unavailable".to_string())?;
    let area = monitor.work_area();
    Ok(Geometry {
        position: window.outer_position().map_err(|e| e.to_string())?,
        size: window.outer_size().map_err(|e| e.to_string())?,
        work_position: area.position,
        work_size: area.size,
        scale: window.scale_factor().map_err(|e| e.to_string())?,
    })
}

struct Session {
    id: u64,
    start: Instant,
    last_step: Instant,
    geometry: Geometry,
    last_position: PhysicalPosition<i32>,
    direction: i8,
    speed: f64,
    min_x: f64,
    max_x: f64,
}

#[derive(Default)]
pub struct WindowMotion {
    epoch: u64,
    session: Option<Session>,
    last_start: Option<Instant>,
}

impl WindowMotion {
    pub fn begin(
        &mut self,
        direction: i8,
        speed: f64,
        geometry: Geometry,
        anchor: SavedPosition,
        now: Instant,
    ) -> Result<u64, String> {
        if !matches!(direction, -1 | 1)
            || !speed.is_finite()
            || !(18.0..=30.0).contains(&speed)
            || !geometry.scale.is_finite()
            || geometry.scale <= 0.0
        {
            return Err("invalid wander direction, speed or scale".into());
        }
        if self
            .last_start
            .is_some_and(|last| now.saturating_duration_since(last) < Duration::from_secs(90))
        {
            return Err("wander cooldown is active".into());
        }
        let min_x = (geometry.work_position.x as f64).max(anchor.x as f64 - 120.0 * geometry.scale);
        let max_x = (geometry.work_position.x as f64 + geometry.work_size.width as f64
            - geometry.size.width as f64)
            .min(anchor.x as f64 + 120.0 * geometry.scale);
        let bottom = geometry.position.y as i64 + geometry.size.height as i64;
        let work_bottom = geometry.work_position.y as i64 + geometry.work_size.height as i64;
        if min_x > max_x
            || (geometry.position.x as f64) < min_x
            || (geometry.position.x as f64) > max_x
            || geometry.position.y < geometry.work_position.y
            || bottom > work_bottom
        {
            return Err("pet is outside its confined work area".into());
        }
        self.epoch = self
            .epoch
            .checked_add(1)
            .ok_or("movement epoch exhausted")?;
        self.session = Some(Session {
            id: self.epoch,
            start: now,
            last_step: now,
            geometry,
            last_position: geometry.position,
            direction,
            speed,
            min_x,
            max_x,
        });
        self.last_start = Some(now);
        Ok(self.epoch)
    }

    pub fn cancel(&mut self, id: Option<u64>) {
        if id.is_none()
            || self
                .session
                .as_ref()
                .is_some_and(|session| Some(session.id) == id)
        {
            self.session = None;
        }
    }

    /// Returns a planned target and whether another tick is allowed. No window APIs under lock.
    pub fn step(
        &mut self,
        id: u64,
        geometry: Geometry,
        now: Instant,
    ) -> Option<(PhysicalPosition<i32>, bool)> {
        let session = self.session.as_mut()?;
        if session.id != id {
            return None;
        }
        let elapsed = now.saturating_duration_since(session.start);
        if !session.geometry.same_environment(geometry)
            || geometry.position != session.last_position
            || now.saturating_duration_since(session.last_step) > Duration::from_millis(500)
            || elapsed > Duration::from_secs(4)
        {
            self.session = None;
            return None;
        }
        session.last_step = now;
        let desired = session.geometry.position.x as f64
            + session.direction as f64 * session.speed * elapsed.as_secs_f64() * geometry.scale;
        let bounded = desired.clamp(session.min_x, session.max_x);
        let position = PhysicalPosition::new(bounded.round() as i32, session.geometry.position.y);
        let active = elapsed < Duration::from_secs(4) && desired == bounded;
        session.last_position = position;
        if !active {
            self.session = None;
        }
        Some((position, active))
    }
}

/// Await a GUI queue barrier without blocking the GUI thread or adding a dependency.
pub async fn on_gui<T: Send + 'static>(
    window: WebviewWindow,
    action: impl FnOnce(WebviewWindow) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let (sender, mut receiver) = tauri::async_runtime::channel(1);
    let target = window.clone();
    window
        .run_on_main_thread(move || {
            let _ = sender.try_send(action(target));
        })
        .map_err(|e| e.to_string())?;
    receiver
        .recv()
        .await
        .ok_or_else(|| "window operation was abandoned".to_string())?
}

pub fn cancel_for_window(window: &WebviewWindow) {
    if let Some(state) = window.app_handle().try_state::<AppState>() {
        state
            .window_motion
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .cancel(None);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn area(scale: f64) -> Geometry {
        Geometry {
            position: PhysicalPosition::new(-1000, 200),
            size: PhysicalSize::new(260, 300),
            work_position: PhysicalPosition::new(-1920, 0),
            work_size: PhysicalSize::new(1920, 1040),
            scale,
        }
    }
    #[test]
    fn rejects_unbounded_speed_direction_and_offscreen_window() {
        let now = Instant::now();
        let mut motion = WindowMotion::default();
        for speed in [f64::NAN, f64::INFINITY, 17.9, 30.1] {
            assert!(motion
                .begin(1, speed, area(1.0), SavedPosition { x: -1000, y: 200 }, now)
                .is_err());
        }
        assert!(motion
            .begin(0, 20.0, area(1.0), SavedPosition { x: -1000, y: 200 }, now)
            .is_err());
        let mut offscreen = area(1.0);
        offscreen.position.x = -2000;
        assert!(motion
            .begin(1, 20.0, offscreen, SavedPosition { x: -2000, y: 200 }, now)
            .is_err());
    }
    #[test]
    fn absolute_motion_respects_dpi_and_does_not_accumulate_rounding() {
        for scale in [1.0, 1.5, 2.0] {
            let now = Instant::now();
            let mut geometry = area(scale);
            let mut motion = WindowMotion::default();
            let id = motion
                .begin(1, 18.0, geometry, SavedPosition { x: -1000, y: 200 }, now)
                .unwrap();
            for tick in 1..=40 {
                let (position, _) = motion
                    .step(id, geometry, now + Duration::from_millis(tick * 25))
                    .unwrap();
                assert_eq!(position.y, 200);
                geometry.position = position;
            }
            assert_eq!(geometry.position.x, -1000 + (18.0 * scale).round() as i32);
        }
    }
    #[test]
    fn expires_without_catching_up_and_cancels_changed_environment() {
        let now = Instant::now();
        let geometry = area(1.0);
        for changed in [false, true] {
            let mut motion = WindowMotion::default();
            let id = motion
                .begin(1, 20.0, geometry, SavedPosition { x: -1000, y: 200 }, now)
                .unwrap();
            let mut current = geometry;
            if changed {
                current.scale = 2.0;
            }
            assert!(motion
                .step(
                    id,
                    current,
                    now + Duration::from_millis(if changed { 100 } else { 501 })
                )
                .is_none());
        }
        let mut motion = WindowMotion::default();
        let id = motion
            .begin(1, 20.0, geometry, SavedPosition { x: -1000, y: 200 }, now)
            .unwrap();
        let mut current = geometry;
        for tick in 1..=8 {
            let (target, active) = motion
                .step(id, current, now + Duration::from_millis(tick * 500))
                .unwrap();
            current.position = target;
            assert_eq!(active, tick < 8);
        }
        assert!(motion
            .step(id, current, now + Duration::from_secs(4))
            .is_none());
    }
    #[test]
    fn stale_steps_and_stale_cancellation_cannot_control_new_session() {
        let now = Instant::now();
        let geometry = area(1.0);
        let mut motion = WindowMotion::default();
        let first = motion
            .begin(1, 20.0, geometry, SavedPosition { x: -1000, y: 200 }, now)
            .unwrap();
        motion.cancel(None);
        assert!(motion.step(first, geometry, now).is_none());
        assert!(motion
            .begin(
                1,
                20.0,
                geometry,
                SavedPosition { x: -1000, y: 200 },
                now + Duration::from_secs(89)
            )
            .is_err());
        let later = now + Duration::from_secs(90);
        let next = motion
            .begin(
                -1,
                20.0,
                geometry,
                SavedPosition { x: -1000, y: 200 },
                later,
            )
            .unwrap();
        assert!(next > first);
        motion.cancel(Some(first));
        assert!(motion.step(first, geometry, later).is_none());
        assert!(motion
            .step(next, geometry, later + Duration::from_millis(100))
            .is_some());
    }
    #[test]
    fn stops_at_anchor_limit_and_workarea_edge() {
        let now = Instant::now();
        for anchor in [-1110, -1000] {
            let mut geometry = area(1.0);
            if anchor == -1000 {
                geometry.work_size.width = 1185;
            }
            let mut motion = WindowMotion::default();
            let id = motion
                .begin(1, 30.0, geometry, SavedPosition { x: anchor, y: 200 }, now)
                .unwrap();
            let (position, active) = motion
                .step(id, geometry, now + Duration::from_millis(500))
                .unwrap();
            assert_eq!(position.x, if anchor == -1110 { -990 } else { -995 });
            assert!(!active);
        }
    }
}
