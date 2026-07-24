fn main() {
    let version_path = "generated/app-server/supported-codex-version.txt";
    println!("cargo:rerun-if-changed={version_path}");
    let supported_version = std::fs::read_to_string(version_path)
        .ok()
        .and_then(|contents| extract_semver(&contents))
        .unwrap_or_else(|| "unverified".to_string());
    println!("cargo:rustc-env=APULUPIE_SUPPORTED_CODEX_VERSION={supported_version}");
    tauri_build::build()
}

fn extract_semver(value: &str) -> Option<String> {
    value
        .split(|character: char| !(character.is_ascii_digit() || character == '.'))
        .find(|candidate| {
            candidate.split('.').count() >= 2
                && candidate.chars().any(|character| character == '.')
                && candidate
                    .chars()
                    .any(|character| character.is_ascii_digit())
        })
        .map(str::to_string)
}
