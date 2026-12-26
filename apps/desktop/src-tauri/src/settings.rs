use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow,
};

pub const COMPACT_WIDTH: f64 = 260.0;
pub const COMPACT_HEIGHT: f64 = 300.0;
pub const DIALOGUE_WIDTH: f64 = 604.0;
pub const DIALOGUE_HEIGHT: f64 = 420.0;

const SETTINGS_VERSION: u8 = 1;
const SCREEN_MARGIN: i32 = 24;
const SETTINGS_FILE_NAME: &str = "window-settings.json";
const LEGACY_IDENTIFIER: &str = "local.remiel.companion";
const MIGRATED_CONFIG_FILES: [&str; 3] = [
    SETTINGS_FILE_NAME,
    "provider-settings.json",
    "codex-threads.json",
];
const MAX_MIGRATION_FILE_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct MigrationReport {
    pub copied_files: Vec<&'static str>,
    pub skipped_files: Vec<&'static str>,
    pub failed_files: Vec<&'static str>,
}

/// Copy the small, explicitly allow-listed 0.3.0 configuration files into the
/// new application identity on first launch. The legacy directory is never
/// modified or deleted, and an existing destination always wins.
pub fn migrate_legacy_app_data(app: &AppHandle) -> MigrationReport {
    let Ok(current_directory) = app.path().app_config_dir() else {
        return MigrationReport::default();
    };
    let Some(parent) = current_directory.parent() else {
        return MigrationReport::default();
    };
    migrate_legacy_config_directory(&parent.join(LEGACY_IDENTIFIER), &current_directory)
}

fn migrate_legacy_config_directory(legacy: &Path, current: &Path) -> MigrationReport {
    let mut report = MigrationReport::default();
    if legacy == current {
        return report;
    }

    for file_name in MIGRATED_CONFIG_FILES {
        match copy_json_if_destination_missing(&legacy.join(file_name), &current.join(file_name)) {
            Ok(true) => report.copied_files.push(file_name),
            Ok(false) => report.skipped_files.push(file_name),
            Err(_) => report.failed_files.push(file_name),
        }
    }
    report
}

fn copy_json_if_destination_missing(source: &Path, destination: &Path) -> Result<bool, String> {
    if destination.exists() {
        return Ok(false);
    }
    let metadata = match fs::symlink_metadata(source) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => {
            return Err(format!(
                "legacy configuration metadata was unavailable: {error}"
            ))
        }
    };
    if !metadata.file_type().is_file() || metadata.len() > MAX_MIGRATION_FILE_BYTES {
        return Err("legacy configuration was not a small regular file".to_string());
    }
    let bytes = fs::read(source)
        .map_err(|error| format!("legacy configuration could not be read: {error}"))?;
    let value: serde_json::Value = serde_json::from_slice(&bytes)
        .map_err(|_| "legacy configuration was not valid JSON".to_string())?;
    if !value.is_object() {
        return Err("legacy configuration root was not an object".to_string());
    }

    let parent = destination
        .parent()
        .ok_or_else(|| "new configuration path had no parent".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("new configuration directory could not be created: {error}"))?;
    let mut file = match OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(destination)
    {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => return Ok(false),
        Err(error) => {
            return Err(format!(
                "new configuration file could not be created: {error}"
            ))
        }
    };
    file.write_all(&bytes)
        .and_then(|_| file.sync_all())
        .map_err(|error| format!("new configuration file could not be persisted: {error}"))?;
    Ok(true)
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct SavedPosition {
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WindowSettings {
    pub always_on_top: bool,
    pub click_through: bool,
    pub dialogue_open: bool,
    // One expansion only. This may differ from the manual anchor after a walk.
    pub compact_origin: Option<PhysicalPosition<i32>>,
    pub position: Option<SavedPosition>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WindowPositionSnapshot {
    pub top_left: PhysicalPosition<i32>,
    pub size: PhysicalSize<u32>,
    pub scale_factor: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DialogueWindowLayout {
    pub open: bool,
    compact_origin: Option<PhysicalPosition<i32>>,
    pub top_left: PhysicalPosition<i32>,
    pub size: PhysicalSize<u32>,
    pub scale_factor: f64,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct PersistedWindowSettings {
    version: u8,
    always_on_top: bool,
    position: Option<SavedPosition>,
}

impl Default for WindowSettings {
    fn default() -> Self {
        Self {
            always_on_top: true,
            click_through: false,
            dialogue_open: false,
            compact_origin: None,
            position: None,
        }
    }
}

impl WindowSettings {
    pub fn load(app: &AppHandle) -> Self {
        let Some(path) = settings_path(app) else {
            return Self::default();
        };
        let Ok(contents) = fs::read_to_string(path) else {
            return Self::default();
        };
        Self::from_persisted_json(&contents).unwrap_or_default()
    }

    fn from_persisted_json(contents: &str) -> Option<Self> {
        let persisted = serde_json::from_str::<PersistedWindowSettings>(contents).ok()?;
        (persisted.version == SETTINGS_VERSION).then_some(())?;
        Some(Self {
            always_on_top: persisted.always_on_top,
            click_through: false,
            dialogue_open: false,
            compact_origin: None,
            position: persisted.position,
        })
    }

    pub fn persist(&self, app: &AppHandle) -> Result<(), String> {
        let path = settings_path(app).ok_or_else(|| "cannot resolve app config dir".to_owned())?;
        let parent = path
            .parent()
            .ok_or_else(|| "window settings path has no parent".to_owned())?;
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        let document = PersistedWindowSettings {
            version: SETTINGS_VERSION,
            always_on_top: self.always_on_top,
            position: self.position,
        };
        let bytes = serde_json::to_vec_pretty(&document).map_err(|error| error.to_string())?;
        let temporary = path.with_extension("json.tmp");
        fs::write(&temporary, bytes).map_err(|error| error.to_string())?;
        if path.exists() {
            fs::remove_file(&path).map_err(|error| error.to_string())?;
        }
        fs::rename(temporary, path).map_err(|error| error.to_string())
    }

    pub fn set_always_on_top(&mut self, enabled: bool) {
        self.always_on_top = enabled;
    }

    pub fn set_click_through(&mut self, enabled: bool) {
        self.click_through = enabled;
    }

    pub fn record_window_position(
        &mut self,
        top_left: PhysicalPosition<i32>,
        current_size: PhysicalSize<u32>,
        scale_factor: f64,
    ) {
        let compact = physical_size(COMPACT_WIDTH, COMPACT_HEIGHT, scale_factor);
        let compact_top_left = anchor_bottom_right(top_left, current_size, compact);
        // A deliberate drag in the expanded window supersedes the old origin.
        self.compact_origin = None;
        self.position = Some(SavedPosition {
            x: compact_top_left.x,
            y: compact_top_left.y,
        });
    }

    pub fn commit_dialogue_layout(&mut self, layout: DialogueWindowLayout) {
        self.dialogue_open = layout.open;
        self.compact_origin = layout.compact_origin;
        // Layout and autonomous movement do not change the user's placement anchor.
    }
}

pub fn apply_initial_window(
    window: &WebviewWindow,
    settings: &WindowSettings,
) -> Result<(), String> {
    window
        .set_always_on_top(settings.always_on_top)
        .map_err(|error| error.to_string())?;
    // A new Tauri window accepts pointer input by default. Invoking cursor
    // passthrough from the synchronous setup hook races WebView2 initialization
    // on Windows and can abort startup with "failed to receive message from
    // webview". Tray and renderer commands change this property after readiness.
    window
        .set_size(LogicalSize::new(COMPACT_WIDTH, COMPACT_HEIGHT))
        .map_err(|error| error.to_string())?;

    let monitors = window
        .available_monitors()
        .map_err(|error| error.to_string())?;
    let primary = window
        .primary_monitor()
        .map_err(|error| error.to_string())?;
    let monitor = select_monitor(settings.position, &monitors)
        .or(primary.as_ref())
        .or_else(|| monitors.first());

    if let Some(monitor) = monitor {
        let size = physical_size(COMPACT_WIDTH, COMPACT_HEIGHT, monitor.scale_factor());
        let work_area = monitor.work_area();
        let target = match settings.position {
            Some(position) => clamp_to_work_area(
                PhysicalPosition::new(position.x, position.y),
                size,
                work_area.position,
                work_area.size,
            ),
            None => bottom_right_position(
                size,
                work_area.position,
                work_area.size,
                scaled_margin(monitor.scale_factor()),
            ),
        };
        window
            .set_position(target)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// A monitor may have disappeared while the pet was hidden. Only move the
/// window if it needs recovery; a normal restore must not turn a walk into a
/// new manual placement. Use the actual size (compact or expanded).
pub fn recover_window_position(window: &WebviewWindow) -> Result<bool, String> {
    let Some(monitor) = window
        .current_monitor()
        .map_err(|error| error.to_string())?
        .or_else(|| window.primary_monitor().ok().flatten())
    else {
        return Ok(false);
    };
    let area = monitor.work_area();
    let position = window.outer_position().map_err(|error| error.to_string())?;
    let size = window.outer_size().map_err(|error| error.to_string())?;
    let target = clamp_to_work_area(position, size, area.position, area.size);
    if target == position {
        return Ok(false);
    }
    window
        .set_position(target)
        .map_err(|error| error.to_string())?;
    Ok(true)
}

pub fn resize_dialogue_window(
    window: &WebviewWindow,
    open: bool,
    compact_origin: Option<PhysicalPosition<i32>>,
) -> Result<DialogueWindowLayout, String> {
    let old_position = window.outer_position().map_err(|error| error.to_string())?;
    let old_size = window.outer_size().map_err(|error| error.to_string())?;
    let monitor = window
        .current_monitor()
        .map_err(|error| error.to_string())?;
    let scale_factor = monitor
        .as_ref()
        .map(Monitor::scale_factor)
        .unwrap_or_else(|| window.scale_factor().unwrap_or(1.0));
    let work_area = monitor.map(|monitor| {
        let area = monitor.work_area();
        (area.position, area.size)
    });
    let layout = dialogue_layout(
        old_position,
        old_size,
        scale_factor,
        work_area,
        open,
        compact_origin,
    );

    window
        .set_size(layout.size)
        .map_err(|error| error.to_string())?;
    if let Err(error) = window.set_position(layout.top_left) {
        // The caller commits the new layout only on success.
        let _ = window.set_size(old_size);
        return Err(error.to_string());
    }
    Ok(layout)
}

pub fn capture_window_position(window: &WebviewWindow) -> Option<WindowPositionSnapshot> {
    let position = window.outer_position().ok()?;
    let size = window.outer_size().ok()?;
    let scale_factor = window.scale_factor().unwrap_or(1.0);
    Some(WindowPositionSnapshot {
        top_left: position,
        size,
        scale_factor,
    })
}

fn dialogue_layout(
    old_position: PhysicalPosition<i32>,
    old_size: PhysicalSize<u32>,
    scale_factor: f64,
    work_area: Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>,
    open: bool,
    compact_origin: Option<PhysicalPosition<i32>>,
) -> DialogueWindowLayout {
    let (width, height) = if open {
        (DIALOGUE_WIDTH, DIALOGUE_HEIGHT)
    } else {
        (COMPACT_WIDTH, COMPACT_HEIGHT)
    };
    let size = physical_size(width, height, scale_factor);
    // Clamping an expanded window at a monitor edge is not reversible from
    // its bottom-right corner alone. Re-clamp the original point on close
    // against today's work area, which may have changed while it was open.
    let mut top_left = match (open, compact_origin) {
        (false, Some(origin)) => origin,
        _ => anchor_bottom_right(old_position, old_size, size),
    };
    if let Some((work_position, work_size)) = work_area {
        top_left = clamp_to_work_area(top_left, size, work_position, work_size);
    }
    DialogueWindowLayout {
        open,
        compact_origin: open.then_some(old_position),
        top_left,
        size,
        scale_factor,
    }
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|directory| directory.join(SETTINGS_FILE_NAME))
}

fn physical_size(width: f64, height: f64, scale_factor: f64) -> PhysicalSize<u32> {
    PhysicalSize::new(
        (width * scale_factor).round().max(1.0) as u32,
        (height * scale_factor).round().max(1.0) as u32,
    )
}

fn scaled_margin(scale_factor: f64) -> i32 {
    ((SCREEN_MARGIN as f64) * scale_factor).round() as i32
}

fn select_monitor(saved_position: Option<SavedPosition>, monitors: &[Monitor]) -> Option<&Monitor> {
    let position = saved_position?;
    monitors.iter().find(|monitor| {
        let area = monitor.work_area();
        position.x >= area.position.x
            && position.y >= area.position.y
            && position.x < area.position.x.saturating_add(area.size.width as i32)
            && position.y < area.position.y.saturating_add(area.size.height as i32)
    })
}

fn anchor_bottom_right(
    old_position: PhysicalPosition<i32>,
    old_size: PhysicalSize<u32>,
    new_size: PhysicalSize<u32>,
) -> PhysicalPosition<i32> {
    PhysicalPosition::new(
        old_position
            .x
            .saturating_add(old_size.width as i32)
            .saturating_sub(new_size.width as i32),
        old_position
            .y
            .saturating_add(old_size.height as i32)
            .saturating_sub(new_size.height as i32),
    )
}

fn clamp_to_work_area(
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    work_position: PhysicalPosition<i32>,
    work_size: PhysicalSize<u32>,
) -> PhysicalPosition<i32> {
    let max_x = work_position
        .x
        .saturating_add(work_size.width.saturating_sub(size.width) as i32);
    let max_y = work_position
        .y
        .saturating_add(work_size.height.saturating_sub(size.height) as i32);
    PhysicalPosition::new(
        position
            .x
            .clamp(work_position.x, max_x.max(work_position.x)),
        position
            .y
            .clamp(work_position.y, max_y.max(work_position.y)),
    )
}

fn bottom_right_position(
    size: PhysicalSize<u32>,
    work_position: PhysicalPosition<i32>,
    work_size: PhysicalSize<u32>,
    margin: i32,
) -> PhysicalPosition<i32> {
    clamp_to_work_area(
        PhysicalPosition::new(
            work_position
                .x
                .saturating_add(work_size.width as i32)
                .saturating_sub(size.width as i32)
                .saturating_sub(margin),
            work_position
                .y
                .saturating_add(work_size.height as i32)
                .saturating_sub(size.height as i32)
                .saturating_sub(margin),
        ),
        size,
        work_position,
        work_size,
    )
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tauri::{PhysicalPosition, PhysicalSize};
    use uuid::Uuid;

    use super::{
        anchor_bottom_right, bottom_right_position, clamp_to_work_area, dialogue_layout,
        migrate_legacy_config_directory, physical_size, SavedPosition, WindowSettings,
    };

    #[test]
    fn defaults_keep_the_pet_visible_and_interactive() {
        let settings = WindowSettings::default();
        assert!(settings.always_on_top);
        assert!(!settings.click_through);
        assert!(!settings.dialogue_open);
        assert_eq!(settings.position, None);
    }

    #[test]
    fn settings_updates_are_independent() {
        let mut settings = WindowSettings::default();
        settings.set_click_through(true);
        assert!(settings.always_on_top);
        assert!(settings.click_through);

        settings.set_always_on_top(false);
        assert!(!settings.always_on_top);
        assert!(settings.click_through);
    }

    #[test]
    fn resizing_preserves_the_bottom_right_pet_anchor() {
        assert_eq!(
            anchor_bottom_right(
                PhysicalPosition::new(100, 200),
                PhysicalSize::new(260, 300),
                PhysicalSize::new(604, 420),
            ),
            PhysicalPosition::new(-244, 80)
        );
    }

    #[test]
    fn dialogue_layout_round_trip_preserves_the_pet_anchor() {
        let compact_position = PhysicalPosition::new(1_636, 716);
        let compact_size = PhysicalSize::new(260, 300);
        let expanded = dialogue_layout(compact_position, compact_size, 1.0, None, true, None);
        assert!(expanded.open);
        assert_eq!(expanded.top_left, PhysicalPosition::new(1_292, 596));
        assert_eq!(expanded.size, PhysicalSize::new(604, 420));

        let compact = dialogue_layout(expanded.top_left, expanded.size, 1.0, None, false, None);
        assert!(!compact.open);
        assert_eq!(compact.top_left, compact_position);
        assert_eq!(compact.size, compact_size);
    }

    #[test]
    fn dialogue_restores_clamped_edges_without_changing_the_walk_anchor() {
        let work_origin = PhysicalPosition::new(-1_920, -320);
        let work = Some((work_origin, PhysicalSize::new(1_920, 1_040)));
        for scale in [1.0, 1.25, 1.5, 1.75, 2.0] {
            let mut settings = WindowSettings::default();
            let size = physical_size(260.0, 300.0, scale);
            let origin = PhysicalPosition::new(-1_896, -296);
            let anchor = PhysicalPosition::new(origin.x + 60, origin.y);
            settings.record_window_position(anchor, size, scale);
            let manual = settings.position;
            let open = dialogue_layout(origin, size, scale, work, true, None);
            assert_eq!(open.top_left, work_origin);
            assert_eq!(open.size, physical_size(604.0, 420.0, scale));
            settings.commit_dialogue_layout(open);
            let close = dialogue_layout(
                open.top_left,
                open.size,
                scale,
                work,
                false,
                settings.compact_origin,
            );
            assert_eq!(close.top_left, origin);
            assert_eq!(close.size, size);
            settings.commit_dialogue_layout(close);
            assert_eq!(settings.position, manual);
            assert_eq!(settings.compact_origin, None);
        }
    }

    #[test]
    fn dialogue_drag_uses_the_new_bottom_right_corner_instead_of_the_old_origin() {
        let mut settings = WindowSettings::default();
        let work = Some((PhysicalPosition::new(0, 0), PhysicalSize::new(1_920, 1_040)));
        let open = dialogue_layout(
            PhysicalPosition::new(24, 24),
            PhysicalSize::new(390, 450),
            1.5,
            work,
            true,
            None,
        );
        settings.commit_dialogue_layout(open);
        let dragged = PhysicalPosition::new(250, 100);
        settings.record_window_position(dragged, open.size, 1.5);
        let close = dialogue_layout(
            dragged,
            open.size,
            1.5,
            work,
            false,
            settings.compact_origin,
        );
        assert_eq!(close.top_left, PhysicalPosition::new(766, 280));
        assert_eq!(settings.position, Some(SavedPosition { x: 766, y: 280 }));
    }

    #[test]
    fn dialogue_rechecks_the_work_area_and_dpi_after_a_display_change() {
        let close = dialogue_layout(
            PhysicalPosition::new(-1_920, -320),
            PhysicalSize::new(604, 420),
            1.25,
            Some((PhysicalPosition::new(0, 40), PhysicalSize::new(1_280, 680))),
            false,
            Some(PhysicalPosition::new(-1_896, -296)),
        );
        assert_eq!(close.top_left, PhysicalPosition::new(0, 40));
        assert_eq!(close.size, PhysicalSize::new(325, 375));
    }

    #[test]
    fn restore_preserves_visible_positions_and_handles_small_work_areas() {
        let origin = PhysicalPosition::new(-1_280, 32);
        let location = PhysicalPosition::new(-1_100, 100);
        let size = PhysicalSize::new(604, 420);
        assert_eq!(
            clamp_to_work_area(location, size, origin, PhysicalSize::new(1_280, 720)),
            location
        );
        assert_eq!(
            clamp_to_work_area(location, size, origin, PhysicalSize::new(590, 410)),
            origin
        );
    }

    #[test]
    fn committing_dialogue_layout_preserves_the_manual_anchor() {
        let mut settings = WindowSettings {
            position: Some(SavedPosition { x: 80, y: 90 }),
            ..WindowSettings::default()
        };
        let layout = dialogue_layout(
            PhysicalPosition::new(100, 100),
            PhysicalSize::new(260, 300),
            1.0,
            None,
            true,
            None,
        );
        settings.commit_dialogue_layout(layout);
        assert!(settings.dialogue_open);
        assert_eq!(settings.position, Some(SavedPosition { x: 80, y: 90 }));
    }

    #[test]
    fn position_is_clamped_to_negative_coordinate_monitor_work_area() {
        assert_eq!(
            clamp_to_work_area(
                PhysicalPosition::new(-2_400, 2_000),
                PhysicalSize::new(604, 420),
                PhysicalPosition::new(-1_920, 0),
                PhysicalSize::new(1_920, 1_040),
            ),
            PhysicalPosition::new(-1_920, 620)
        );
    }

    #[test]
    fn first_launch_uses_bottom_right_margin() {
        assert_eq!(
            bottom_right_position(
                PhysicalSize::new(260, 300),
                PhysicalPosition::new(0, 0),
                PhysicalSize::new(1_920, 1_040),
                24,
            ),
            PhysicalPosition::new(1_636, 716)
        );
    }

    #[test]
    fn expanded_position_is_stored_as_compact_equivalent() {
        let mut settings = WindowSettings::default();
        settings.record_window_position(
            PhysicalPosition::new(1_292, 596),
            PhysicalSize::new(604, 420),
            1.0,
        );
        assert_eq!(settings.position, Some(SavedPosition { x: 1_636, y: 716 }));
    }

    #[test]
    fn corrupt_or_old_settings_fall_back_instead_of_being_applied() {
        assert_eq!(WindowSettings::from_persisted_json("not json"), None);
        assert_eq!(
            WindowSettings::from_persisted_json(
                r#"{"version":0,"alwaysOnTop":false,"position":{"x":10,"y":20}}"#,
            ),
            None
        );
    }

    #[test]
    fn persisted_settings_never_restore_click_through_or_open_dialogue() {
        let settings = WindowSettings::from_persisted_json(
            r#"{"version":1,"alwaysOnTop":false,"position":{"x":10,"y":20}}"#,
        )
        .unwrap();
        assert!(!settings.always_on_top);
        assert!(!settings.click_through);
        assert!(!settings.dialogue_open);
        assert_eq!(settings.position, Some(SavedPosition { x: 10, y: 20 }));
    }

    #[test]
    fn legacy_configuration_migration_is_copy_only_allow_listed_and_idempotent() {
        let root = std::env::temp_dir().join(format!("apulupie-migration-{}", Uuid::new_v4()));
        let legacy = root.join("local.remiel.companion");
        let current = root.join("io.github.zh3zhou.apulupie");
        fs::create_dir_all(&legacy).expect("legacy directory");
        fs::create_dir_all(&current).expect("current directory");
        fs::write(
            legacy.join("window-settings.json"),
            br#"{"version":1,"alwaysOnTop":false,"position":{"x":10,"y":20}}"#,
        )
        .expect("legacy window settings");
        fs::write(
            legacy.join("provider-settings.json"),
            br#"{"version":1,"profiles":[],"routing":{"activeProfileId":"mock","formModelOverrides":{}}}"#,
        )
        .expect("legacy provider settings");
        fs::write(
            legacy.join("codex-threads.json"),
            br#"{"version":1,"threadsByForm":{}}"#,
        )
        .expect("legacy thread settings");
        fs::write(legacy.join("not-allow-listed.json"), br#"{"private":true}"#)
            .expect("unlisted legacy file");

        let first = migrate_legacy_config_directory(&legacy, &current);
        assert_eq!(first.copied_files.len(), 3);
        assert!(first.failed_files.is_empty());
        assert!(!current.join("not-allow-listed.json").exists());
        assert!(legacy.join("window-settings.json").exists());

        fs::write(current.join("window-settings.json"), br#"{"current":true}"#)
            .expect("replace destination marker");
        let second = migrate_legacy_config_directory(&legacy, &current);
        assert!(second.copied_files.is_empty());
        assert_eq!(second.skipped_files.len(), 3);
        assert_eq!(
            fs::read(current.join("window-settings.json")).expect("current settings"),
            br#"{"current":true}"#
        );
        assert!(legacy.join("window-settings.json").exists());

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn migration_rejects_invalid_json_without_poisoning_the_new_identity() {
        let root = std::env::temp_dir().join(format!("apulupie-migration-{}", Uuid::new_v4()));
        let legacy = root.join("legacy");
        let current = root.join("current");
        fs::create_dir_all(&legacy).expect("legacy directory");
        fs::write(legacy.join("window-settings.json"), b"not json").expect("invalid settings");

        let report = migrate_legacy_config_directory(&legacy, &current);
        assert_eq!(report.failed_files, vec!["window-settings.json"]);
        assert!(!current.join("window-settings.json").exists());
        assert!(legacy.join("window-settings.json").exists());
        let _ = fs::remove_dir_all(root);
    }
}
