# Changelog

All notable public changes will be documented here.

## [Unreleased]

- Release-candidate visual QA, packaging, and Windows smoke testing remain in progress.
- Release staging now includes a Web-pet ZIP and a standalone portable creator Prompt alongside the Desktop/CLI pet ZIP.
- Young Exusiai hover frames now share a fixed visual height and bounded pixel-area ratio to prevent CodexPet scale popping.

## [1.0.0-rc.2] - 2026-07-24

### Fixed

- Normalize source newlines in Windows-startup contract tests so GitHub Actions validates the same Tauri/WebView2 race fix on CRLF checkouts.

## [1.0.0-rc.1] - 2026-07-24

### Added

- Windows 11 Tauri desktop companion with transparent frameless window, drag, always-on-top, click-through, tray controls, dialogue bubble, three manual forms, and form locking.
- Offline Mock dialogue plus Codex App Server, OpenAI Responses, and OpenAI-compatible provider profiles.
- Independent prompts and threads per form, local response-schema validation, focus timer, task attention center, and reduced-motion behavior.
- Three Codex v2 pet packages and deterministic nine-row Web derivatives.

### Security and privacy

- Provider credentials remain behind the Rust boundary and Windows Credential Manager.
- Desktop context is opt-in and previewed before sending.
- Public builds exclude Codex sidecars, microphone permission, telemetry, automatic updates, private references, and official game assets.

### Migration

- The public application identifier is `io.github.zh3zhou.apulupie`.
- A one-release compatibility path reads the old `REMIEL_CODEX_PATH` variable after `APULUPIE_CODEX_PATH`.
- The previous private application remains separately uninstallable; migration must not delete its data.

[Unreleased]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.2...HEAD
[1.0.0-rc.2]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.1...v1.0.0-rc.2
[1.0.0-rc.1]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/tag/v1.0.0-rc.1
