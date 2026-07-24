# Product brief

`阿噗噜派！ / Exusiai the New Covenant Desktop Pet` is a public, unofficial Windows 11 fan desktop companion. It has two distributions: CodexPet animation packages and a standalone Tauri desktop app.

The standalone app provides a transparent draggable window, always-on-top and cursor-passthrough toggles, tray controls, dialogue bubbles, independent character prompts, a deterministic state machine, a fully local Mock mode, optional Codex/App Server or API Providers, quiet/balanced/lively presence, and a user-started local focus timer.

The CodexPet edition provides only Codex v2 animation packages for `exusiai-new-covenant`, `young-exusiai`, and `apulupie`. It does not provide dialogue, Provider settings, or a focus timer.

The public Windows build does not bundle Codex CLI. It probes `APULUPIE_CODEX_PATH`, the one-release `REMIEL_CODEX_PATH` compatibility alias, and then `PATH`. Missing Codex keeps Codex features disabled while Mock/API modes remain available.

The model may return dialogue and a low-priority animation hint only. It cannot switch forms, approve operations, control windows, bypass consent, or access credentials.
