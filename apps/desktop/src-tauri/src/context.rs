use std::collections::HashMap;
use std::path::Path;
use std::path::PathBuf;

use chrono::{DateTime, Duration, Utc};
use uuid::Uuid;
use windows_sys::Win32::Foundation::CloseHandle;
use windows_sys::Win32::System::Threading::{
    GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindow, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
    IsWindowVisible, GW_HWNDNEXT,
};

use crate::types::{ContextConsentRecord, ContextConsentScope, ForegroundContextPreview};

const PREVIEW_TTL_MINUTES: i64 = 5;

#[derive(Default)]
pub struct ConsentStore {
    previews: HashMap<String, PreparedContext>,
}

struct PreparedContext {
    preview: ForegroundContextPreview,
    temporary_file: Option<PathBuf>,
}

impl ConsentStore {
    pub fn insert(&mut self, preview: ForegroundContextPreview) {
        self.remove_expired();
        self.previews.insert(
            preview.consent_id.clone(),
            PreparedContext {
                preview,
                temporary_file: None,
            },
        );
    }

    pub fn consume(
        &mut self,
        supplied: &ForegroundContextPreview,
    ) -> Result<ForegroundContextPreview, String> {
        self.remove_expired();
        let prepared = self
            .previews
            .remove(&supplied.consent_id)
            .ok_or_else(|| "context consent is missing, expired, or already used".to_string())?;
        let stored = prepared.preview;
        delete_temporary_file(prepared.temporary_file.as_deref());

        if stored != *supplied || supplied.simulated {
            return Err("context preview does not match the host-issued consent".to_string());
        }
        if supplied.selected_ui_text.is_some() || supplied.screenshot_ref.is_some() {
            return Err("deeper desktop context is not available in the MVP host".to_string());
        }
        Ok(stored)
    }

    pub fn release(&mut self, consent_id: &str) {
        if let Some(prepared) = self.previews.remove(consent_id) {
            delete_temporary_file(prepared.temporary_file.as_deref());
        }
        self.remove_expired();
    }

    fn remove_expired(&mut self) {
        let now = Utc::now();
        self.previews.retain(|_, prepared| {
            let keep = DateTime::parse_from_rfc3339(&prepared.preview.expires_at)
                .map(|expires| expires.with_timezone(&Utc) > now)
                .unwrap_or(false);
            if !keep {
                delete_temporary_file(prepared.temporary_file.as_deref());
            }
            keep
        });
    }
}

fn delete_temporary_file(path: Option<&Path>) {
    let Some(path) = path else {
        return;
    };
    let safe_root = std::env::temp_dir().join("apulupie-companion");
    if path.starts_with(&safe_root) {
        let _ = std::fs::remove_file(path);
    }
}

pub fn collect_foreground_context(
) -> Result<(ForegroundContextPreview, ContextConsentRecord), String> {
    let (process, title) = foreground_metadata()?;
    let collected = Utc::now();
    let expires = collected + Duration::minutes(PREVIEW_TTL_MINUTES);
    let consent_id = Uuid::new_v4().to_string();
    let excluded = is_excluded_process(&process);

    let preview = ForegroundContextPreview {
        foreground_process: if excluded {
            "excluded-application".to_string()
        } else {
            process
        },
        window_title: if excluded { String::new() } else { title },
        selected_ui_text: None,
        screenshot_ref: None,
        collected_at: collected.to_rfc3339(),
        consent_id: consent_id.clone(),
        excluded_fields: vec![
            "password".to_string(),
            "keyboard".to_string(),
            "clipboard".to_string(),
            "uiAutomationText".to_string(),
            "screenshot".to_string(),
        ],
        expires_at: expires.to_rfc3339(),
        simulated: false,
    };
    let record = ContextConsentRecord {
        consent_id,
        scope: ContextConsentScope::ForegroundMetadata,
        collected_at: preview.collected_at.clone(),
        expires_at: preview.expires_at.clone(),
        one_shot: true,
    };
    Ok((preview, record))
}

fn is_excluded_process(process: &str) -> bool {
    let normalized = process.to_ascii_lowercase();
    let built_in = [
        "1password.exe",
        "bitwarden.exe",
        "credentialuibroker.exe",
        "keepass.exe",
        "keepassxc.exe",
        "securityhealthsystray.exe",
    ]
    .iter()
    .any(|excluded| normalized == *excluded);
    let user_excluded = std::env::var("APULUPIE_EXCLUDED_APPS")
        .or_else(|_| std::env::var("REMIEL_EXCLUDED_APPS"))
        .ok()
        .is_some_and(|value| {
            value
                .split([';', ','])
                .map(|entry| entry.trim().to_ascii_lowercase())
                .any(|entry| !entry.is_empty() && entry == normalized)
        });
    built_in || user_excluded
}

fn checked_title(process: Option<&str>, read: impl FnOnce() -> String) -> Result<String, String> {
    let name = process
        .filter(|name| !name.trim().is_empty())
        .ok_or_else(|| "Cannot confirm window identity".to_string())?;
    if is_excluded_process(name) {
        return Err("Window is excluded from context".to_string());
    }
    Ok(read())
}

fn foreground_metadata() -> Result<(String, String), String> {
    unsafe {
        let own_process_id = GetCurrentProcessId();
        let mut window = GetForegroundWindow();
        for _ in 0..128 {
            if window.is_null() {
                break;
            }
            let mut process_id = 0_u32;
            GetWindowThreadProcessId(window, &mut process_id);
            if process_id != 0 && process_id != own_process_id && IsWindowVisible(window) != 0 {
                let process = process_name(process_id);
                let title = checked_title(process.as_deref(), || window_title(window))?;
                if !title.trim().is_empty() {
                    return Ok((process.ok_or("Cannot confirm window identity")?, title));
                }
            }
            window = GetWindow(window, GW_HWNDNEXT);
        }
        Err("Windows did not report an eligible external foreground window".to_string())
    }
}

unsafe fn process_name(process_id: u32) -> Option<String> {
    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process_id);
    if handle.is_null() {
        return None;
    }
    let mut path_buffer = vec![0_u16; 32_768];
    let mut path_length = path_buffer.len() as u32;
    let path_ok = QueryFullProcessImageNameW(handle, 0, path_buffer.as_mut_ptr(), &mut path_length);
    CloseHandle(handle);
    if path_ok == 0 {
        return None;
    }
    let full_path = String::from_utf16(&path_buffer[..path_length as usize]).ok()?;
    Path::new(&full_path)
        .file_name()
        .and_then(|name| name.to_str())
        .map(str::to_owned)
}

unsafe fn window_title(window: windows_sys::Win32::Foundation::HWND) -> String {
    let title_length = GetWindowTextLengthW(window);
    let mut title_buffer = vec![0_u16; (title_length.max(0) as usize) + 1];
    let title_written = GetWindowTextW(
        window,
        title_buffer.as_mut_ptr(),
        title_buffer.len().min(i32::MAX as usize) as i32,
    );
    String::from_utf16_lossy(&title_buffer[..title_written.max(0) as usize])
}

#[cfg(test)]
mod tests {
    use chrono::{Duration, Utc};

    use super::ConsentStore;
    use crate::types::ForegroundContextPreview;

    fn preview() -> ForegroundContextPreview {
        ForegroundContextPreview {
            foreground_process: "notepad.exe".to_string(),
            window_title: "Notes".to_string(),
            selected_ui_text: None,
            screenshot_ref: None,
            collected_at: Utc::now().to_rfc3339(),
            consent_id: "one-shot".to_string(),
            excluded_fields: vec!["password".to_string()],
            expires_at: (Utc::now() + Duration::minutes(5)).to_rfc3339(),
            simulated: false,
        }
    }

    #[test]
    fn unknown_or_excluded_processes_never_read_a_title() {
        for name in [None, Some(""), Some("  "), Some("KeePassXC.exe")] {
            assert!(super::checked_title(name, || panic!("read without identity")).is_err());
        }
        assert_eq!(
            super::checked_title(Some("notepad.exe"), || "Notes".into()).unwrap(),
            "Notes"
        );
    }

    #[test]
    fn consent_is_exact_and_one_shot() {
        let mut store = ConsentStore::default();
        let issued = preview();
        store.insert(issued.clone());
        assert!(store.consume(&issued).is_ok());
        assert!(store.consume(&issued).is_err());
    }

    #[test]
    fn deeper_context_is_rejected() {
        let mut store = ConsentStore::default();
        let mut issued = preview();
        issued.selected_ui_text = Some("unapproved".to_string());
        store.insert(issued.clone());
        assert!(store.consume(&issued).is_err());
    }

    #[test]
    fn release_invalidates_prepared_context() {
        let mut store = ConsentStore::default();
        let issued = preview();
        store.insert(issued.clone());
        store.release(&issued.consent_id);
        assert!(store.consume(&issued).is_err());
    }
}
