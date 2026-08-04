# Changelog

All notable public changes will be documented here.

## [Unreleased]

- Release-candidate visual QA, packaging, and Windows smoke testing remain in progress.
- Release staging now includes a Web-pet ZIP and a standalone portable creator Prompt alongside the Desktop/CLI pet ZIP.
- Young Exusiai hover frames now share a fixed visual height and bounded pixel-area ratio to prevent CodexPet scale popping.

## [1.0.0-rc.6] - 2026-08-04

### Fixed

- Replace the complete adult `running-left` row with a framewise mirror of the user-approved `running-right` row, eliminating the remaining oversized-head and shortened-body regression.
- Preserve all other animation rows while applying one row-local chroma despill with alpha unchanged.
- Add a left/right median body-to-head parity gate so the previously shipped asymmetric anatomy cannot pass public packaging again.

### Known limitation

- The deterministic recovery mirrors asymmetric ponytail and shard-wing handedness. It is intentionally documented until an independently generated left row can be produced and approved; it does not affect scale, cadence, facing direction, or baseline.

## [1.0.0-rc.5] - 2026-07-29

### Fixed

- Replace the complete adult idle row with the owner-approved neutral master at a registered `198 px` height, keeping anatomy, ponytail, halo, and shard-wing topology identical across the breathing loop.
- Preserve the previously validated RC4 action and look rows while changing the canonical atlas hash so Codex and the standalone renderer can reload the corrected stance.
- Align standalone and CodexPet perceived occupancy without reintroducing per-frame scaling; the standalone compact window remains at native `1.00×` stage scale.

### Verification

- Full project, public-asset, Codex/Web package, NSIS release, installed-host, native-readiness, frameless-window, and dialogue stress gates pass for RC5.
## [1.0.0-rc.4] - 2026-07-25

### Fixed

- Redraw both humanoid directional rows from the approved idle proportion masters instead of rescaling legacy side poses.
- Add per-frame head-size and body-to-head regression gates so full-height chibi or long-leg rows cannot pass on occupancy alone.
- Synchronize the approved atlases across Codex custom-pet packages, standalone assets, Web derivatives, and Windows release staging.

## [1.0.0-rc.3] - 2026-07-24

### Fixed

- Rebuild both humanoid directional-running rows with one shared row scale, preventing crouched poses from being independently enlarged and changing head/body proportion.
- Stabilize the New Covenant Angel's side-view shard-wing layout across the running cycle.
- Reduce the compact standalone renderer from about `1.13×` to native `1.00×` scale so its perceived area is closer to CodexPet.
- Add directional height and visible-area regression gates that reject the original per-frame-fit failure mode.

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

[Unreleased]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.6...HEAD
[1.0.0-rc.6]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.5...v1.0.0-rc.6
[1.0.0-rc.5]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.4...v1.0.0-rc.5
[1.0.0-rc.4]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.3...v1.0.0-rc.4
[1.0.0-rc.3]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.2...v1.0.0-rc.3
[1.0.0-rc.2]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/compare/v1.0.0-rc.1...v1.0.0-rc.2
[1.0.0-rc.1]: https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/tag/v1.0.0-rc.1
