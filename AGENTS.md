# Project Contract

- This is a public, open-source, unofficial Windows 11 fan desktop companion: `阿噗噜派！ / Exusiai the New Covenant Desktop Pet`.
- Windows 11 is the only supported v1 platform. Do not add cross-platform abstractions unless a planned milestone requires them.
- Use Tauri v2 for the host, Rust for privileged Windows/Codex integration, and TypeScript for renderer and application logic.
- Keep renderer, application state, Codex transport, Windows context collection, and asset loading as separate modules.
- The application state machine is the sole authority for pet form and activity state.
- Model output must never contain or directly mutate the active pet form.
- Validate every model response against the repository JSON Schema before displaying or acting on it.
- Invalid, partial, or unknown model output must fall back to local Mock behavior.
- Use Codex App Server over stdio JSONL and stay on its non-experimental method/field subset. The CLI command itself may be officially marked experimental, so pin the supported CLI, generate matching schemas, and preserve Mock fallback; do not opt into experimental capabilities without an explicit architecture decision.
- Generate App Server TypeScript and JSON Schemas from the actual supported Codex CLI version; do not hand-maintain protocol copies.
- Do not assume access to live tasks owned by a separate official Codex desktop process.
- Keep API keys in Windows Credential Manager or App Server-managed authentication. Never write secrets to source, logs, ordinary JSON, TOML, or environment examples.
- Desktop context is opt-in. Always show a preview before sending UI text or screenshots to a model.
- Never capture passwords, keyboard input, clipboard history, or excluded applications.
- Do not add automated clicking, typing, file approval, or process control without explicit user approval and a dedicated threat-model review.
- Stop PixiJS rendering when hidden, sleeping, locked, or showing a static reduced-motion frame.
- Public character assets must be original redraw contributions with complete provenance and user-approved visual QA. Do not fetch, extract, trace, or commit official art, audio, animation, logos, game resources, watermarked references, or social-media screenshots.
- Private references and generation intermediates must remain under gitignored directories. Only reviewed outputs may move into `assets/public/pets/`.
- Public Windows builds must not bundle a Codex CLI sidecar. Probe `APULUPIE_CODEX_PATH`, the one-release `REMIEL_CODEX_PATH` alias, then `PATH`.
- The v1 application has no microphone button, voice Provider, recording IPC, or microphone permission. Preserve Windows IME composition behavior.
- Preserve Mock mode as a fully functional fallback when Codex, authentication, network, or schemas are unavailable.
- Every completion claim must include the exact commands run, exit status, and any required Windows manual verification.
- `pnpm verify` is the default completion gate. Do not report a milestone complete while any required gate is failing.
- Before changing character visuals, animation feel, Provider/model routing, desktop context, or future audio behavior, read `docs/customization-guide.md` and confirm the preferences that materially affect that change.

## Default commands

- Install: `pnpm install`
- Typecheck: `pnpm typecheck`
- Tests: `pnpm test`
- Full gate: `pnpm verify`
- Codex diagnostic: `pnpm verify:codex-probe`
- Public preflight: `pnpm verify:public`
- Codex pet packages: `pnpm build:codex-pets`
- Web pet sheets: `pnpm build:web-pets`
- Windows bundle: `pnpm build:windows:public`
