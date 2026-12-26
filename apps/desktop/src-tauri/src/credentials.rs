const CURRENT_TARGET_PREFIX: &str = if cfg!(feature = "portrait-preview") {
    "ApulupiePreview/provider"
} else {
    "Apulupie/provider"
};
const LEGACY_TARGET_PREFIX: &str = "RemielCodexCompanion/provider";

fn validate_profile_id(profile_id: &str) -> Result<(), String> {
    if profile_id.is_empty()
        || profile_id.len() > 80
        || !profile_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
    {
        return Err("provider profile id is invalid".to_string());
    }
    Ok(())
}

fn target_name(prefix: &str, profile_id: &str) -> Result<String, String> {
    validate_profile_id(profile_id)?;
    Ok(format!("{prefix}/{profile_id}"))
}

#[cfg(windows)]
mod platform {
    use std::mem::size_of;
    use std::ptr::{null, null_mut};
    use std::slice;

    use windows_sys::Win32::Foundation::{ERROR_CANCELLED, ERROR_NOT_FOUND};
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredUIPromptForCredentialsW, CredWriteW, CREDENTIALW,
        CREDUI_FLAGS_ALWAYS_SHOW_UI, CREDUI_FLAGS_DO_NOT_PERSIST, CREDUI_FLAGS_GENERIC_CREDENTIALS,
        CREDUI_FLAGS_KEEP_USERNAME, CREDUI_FLAGS_PASSWORD_ONLY_OK, CREDUI_INFOW,
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    };
    use zeroize::{Zeroize, Zeroizing};

    use super::{target_name, CURRENT_TARGET_PREFIX, LEGACY_TARGET_PREFIX};

    const USERNAME_CAPACITY: usize = 64;
    const SECRET_CAPACITY: usize = 2_048;

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn target(prefix: &str, profile_id: &str) -> Result<Vec<u16>, String> {
        target_name(prefix, profile_id).map(|name| wide(&name))
    }

    fn error(label: &str) -> String {
        format!(
            "{label} failed with Windows error {}",
            std::io::Error::last_os_error()
        )
    }

    fn write_secret_to_target(target_name: &mut [u16], secret: &str) -> Result<(), String> {
        if secret.is_empty() {
            return Err("API Key cannot be empty".to_string());
        }
        let mut units = secret.encode_utf16().collect::<Vec<_>>();
        let mut blob = units
            .iter()
            .flat_map(|unit| unit.to_le_bytes())
            .collect::<Vec<_>>();
        let mut stored_username = wide("api-key");
        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: target_name.as_mut_ptr(),
            CredentialBlobSize: blob.len() as u32,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            UserName: stored_username.as_mut_ptr(),
            ..Default::default()
        };
        let written = unsafe { CredWriteW(&credential, 0) };
        blob.zeroize();
        units.zeroize();
        stored_username.zeroize();
        if written == 0 {
            return Err(error("saving API credential"));
        }
        Ok(())
    }

    fn read_from_target(target: &[u16]) -> Result<Option<Zeroizing<String>>, String> {
        let mut raw: *mut CREDENTIALW = null_mut();
        let read = unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut raw) };
        if read == 0 {
            let code = std::io::Error::last_os_error()
                .raw_os_error()
                .unwrap_or_default() as u32;
            return if code == ERROR_NOT_FOUND {
                Ok(None)
            } else {
                Err(format!(
                    "reading API credential failed with Windows error {code}"
                ))
            };
        }
        if raw.is_null() {
            return Err("Windows Credential Manager returned an empty credential".to_string());
        }
        let credential = unsafe { &*raw };
        if credential.CredentialBlob.is_null() || credential.CredentialBlobSize == 0 {
            unsafe { CredFree(raw.cast()) };
            return Err("Windows Credential Manager returned an empty credential".to_string());
        }
        let bytes = unsafe {
            slice::from_raw_parts(
                credential.CredentialBlob,
                credential.CredentialBlobSize as usize,
            )
        };
        let mut units = bytes
            .chunks_exact(2)
            .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
            .collect::<Vec<_>>();
        let decoded = String::from_utf16(&units)
            .map_err(|_| "stored API credential was not valid UTF-16".to_string());
        units.zeroize();
        unsafe { CredFree(raw.cast()) };
        decoded.map(Zeroizing::new).map(Some)
    }

    fn delete_target(target: &[u16]) -> Result<(), String> {
        let deleted = unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) };
        if deleted != 0 {
            return Ok(());
        }
        let code = std::io::Error::last_os_error()
            .raw_os_error()
            .unwrap_or_default() as u32;
        if code == ERROR_NOT_FOUND {
            Ok(())
        } else {
            Err(format!(
                "deleting API credential failed with Windows error {code}"
            ))
        }
    }

    pub fn prompt_and_store(profile_id: &str, display_name: &str) -> Result<bool, String> {
        let mut target = target(CURRENT_TARGET_PREFIX, profile_id)?;
        let caption = wide("阿噭噜派！· API 凭据");
        let message = wide(&format!(
            "为“{display_name}”输入 Bearer API Key。密钥只会保存到当前 Windows 用户的凭据管理器。"
        ));
        let mut username = wide("api-key");
        username.resize(USERNAME_CAPACITY, 0);
        let mut secret = vec![0_u16; SECRET_CAPACITY];
        let mut save = 0;
        let ui = CREDUI_INFOW {
            cbSize: size_of::<CREDUI_INFOW>() as u32,
            hwndParent: null_mut(),
            pszMessageText: message.as_ptr(),
            pszCaptionText: caption.as_ptr(),
            hbmBanner: null_mut(),
        };
        let status = unsafe {
            CredUIPromptForCredentialsW(
                &ui,
                target.as_ptr(),
                null(),
                0,
                username.as_mut_ptr(),
                username.len() as u32,
                secret.as_mut_ptr(),
                secret.len() as u32,
                &mut save,
                CREDUI_FLAGS_GENERIC_CREDENTIALS
                    | CREDUI_FLAGS_ALWAYS_SHOW_UI
                    | CREDUI_FLAGS_DO_NOT_PERSIST
                    | CREDUI_FLAGS_KEEP_USERNAME
                    | CREDUI_FLAGS_PASSWORD_ONLY_OK,
            )
        };
        if status == ERROR_CANCELLED {
            secret.zeroize();
            username.zeroize();
            return Ok(false);
        }
        if status != 0 {
            secret.zeroize();
            username.zeroize();
            return Err(format!(
                "native credential prompt failed with Windows error {status}"
            ));
        }

        let secret_length = secret
            .iter()
            .position(|unit| *unit == 0)
            .unwrap_or(secret.len());
        let decoded = String::from_utf16(&secret[..secret_length])
            .map(Zeroizing::new)
            .map_err(|_| "API Key was not valid UTF-16".to_string());
        secret.zeroize();
        username.zeroize();
        let decoded = decoded?;
        write_secret_to_target(&mut target, decoded.as_str())?;
        Ok(true)
    }

    pub fn read(profile_id: &str) -> Result<Option<Zeroizing<String>>, String> {
        let mut current = target(CURRENT_TARGET_PREFIX, profile_id)?;
        if let Some(secret) = read_from_target(&current)? {
            return Ok(Some(secret));
        }
        if cfg!(feature = "portrait-preview") {
            return Ok(None);
        }

        // One-version compatibility: only when the new target is absent, read
        // the legacy target and copy its value. The legacy credential remains
        // untouched so the old installation continues to work.
        let legacy = target(LEGACY_TARGET_PREFIX, profile_id)?;
        let Some(secret) = read_from_target(&legacy)? else {
            return Ok(None);
        };
        write_secret_to_target(&mut current, secret.as_str())?;
        Ok(Some(secret))
    }

    pub fn is_present(profile_id: &str) -> bool {
        matches!(read(profile_id), Ok(Some(_)))
    }

    pub fn delete(profile_id: &str) -> Result<(), String> {
        // An explicit user deletion applies to both aliases so a removed key is
        // not silently resurrected from the compatibility target on next read.
        let current = target(CURRENT_TARGET_PREFIX, profile_id)?;
        if cfg!(feature = "portrait-preview") {
            return delete_target(&current);
        }
        let legacy = target(LEGACY_TARGET_PREFIX, profile_id)?;
        let current_result = delete_target(&current);
        let legacy_result = delete_target(&legacy);
        current_result.and(legacy_result)
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn prompt_and_store(_profile_id: &str, _display_name: &str) -> Result<bool, String> {
        Err("Windows Credential Manager is only available on Windows".to_string())
    }
    pub fn read(_profile_id: &str) -> Result<Option<zeroize::Zeroizing<String>>, String> {
        Ok(None)
    }
    pub fn is_present(_profile_id: &str) -> bool {
        false
    }
    pub fn delete(_profile_id: &str) -> Result<(), String> {
        Ok(())
    }
}

pub use platform::{delete, is_present, prompt_and_store, read};

#[cfg(test)]
mod tests {
    use super::{target_name, CURRENT_TARGET_PREFIX, LEGACY_TARGET_PREFIX};

    #[test]
    fn credential_aliases_are_explicit_and_profile_ids_are_constrained() {
        assert_eq!(
            target_name(CURRENT_TARGET_PREFIX, "openai-api").unwrap(),
            if cfg!(feature = "portrait-preview") {
                "ApulupiePreview/provider/openai-api"
            } else {
                "Apulupie/provider/openai-api"
            }
        );
        assert_eq!(
            target_name(LEGACY_TARGET_PREFIX, "openai-api").unwrap(),
            "RemielCodexCompanion/provider/openai-api"
        );
        assert!(target_name(CURRENT_TARGET_PREFIX, "../secret").is_err());
        assert!(target_name(CURRENT_TARGET_PREFIX, "space is invalid").is_err());
    }
}
