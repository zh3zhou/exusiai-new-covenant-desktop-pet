# Privacy contract

- No telemetry or automatic upload exists.
- Sending a remote turn transmits the user message and only the context explicitly confirmed in its preview to the selected Provider. A failed request is never forwarded to another remote Provider.
- API keys are never stored in JSON, TOML, logs, environment examples, or renderer state.
- The renderer cannot read arbitrary files, launch processes, or call model endpoints directly.
- Keyboard input, clipboard history, password fields, background audio, and continuous screen recording are out of scope.
- The application has no microphone button, voice provider, recording IPC, or microphone permission. Text input supports Windows IME; users may independently use operating-system input-method features.
- Password managers and user-excluded applications must not be inspected.
- This version does not collect screenshots or UI Automation text. Metadata access fails closed when a process cannot be identified.
- Window text is untrusted and cannot change permissions, prompts, form state, or approval policy.
- Provider profiles store only non-secret connection metadata. OpenAI/API keys are collected by a native Windows credential prompt and saved as generic credentials under the current Windows user; only `present`/`missing` crosses IPC.
- The companion stores per-form Codex thread/model bindings for resume; it does not write dialogue text to disk. A draft and last reply per form live in memory. Its App Server working directory is an isolated application cache, not the currently open project.
- A window grant is one-shot and expires after five minutes. Closing the bubble, switching forms or cancelling discards it. If the preview expires, its title is removed; the user must explicitly dismiss the expired grant or preview again before sending. An attached Codex turn uses a fresh ephemeral thread and neither reads nor replaces the form's ordinary binding. This does not erase earlier conversations or override the provider's retention policies.

This is an unofficial fan project. Public assets must be original redraw contributions with provenance; reference screenshots, official art, extracted resources, logos, voices, and watermarked social-media images are prohibited in the repository.

The current native host exposes foreground process/title metadata only; it does not implement UI Automation text or screenshots yet. Built-in password-manager exclusions are applied before any title read. Additional executable names can be excluded with the semicolon-separated `APULUPIE_EXCLUDED_APPS` environment value. `REMIEL_EXCLUDED_APPS` is accepted for one migration release.
