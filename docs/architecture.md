# Architecture

## Trust boundaries

1. The Tauri Rust host owns process execution, secrets, Windows APIs, context capture, and dialogue validation.
2. Shared packages own pure contracts, the state machine, animation mapping, prompts, and deterministic Mock replies.
3. The WebView renderer owns presentation only and receives a narrow validated IPC surface.
4. `ProviderManager` selects pure Mock, the optional Codex App Server child, OpenAI Responses, or an OpenAI-compatible HTTPS/loopback endpoint. All remote responses pass the same Rust JSON Schema boundary. The WebView never receives credentials or performs model HTTP.
5. Codex App Server uses stdio JSONL and the non-experimental method/field subset. The official CLI currently labels `codex app-server` experimental, so the supported CLI is pinned, matching schemas are generated, and Mock remains the compatibility fallback. Only threads created or resumed by this app are considered owned.

The native window is created transparent and without focus so WebView2 can decode the first pet frame without displaying window chrome or an opaque loading panel. Rust owns compact/dialogue sizing, display clamping, cursor passthrough, always-on-top, close-to-tray, and the versioned local window settings file. The renderer never treats WebView local storage as authority for privileged window behavior.

Public builds never bundle a Codex CLI sidecar. Codex discovery is configuration-only: `APULUPIE_CODEX_PATH`, the one-release `REMIEL_CODEX_PATH` compatibility alias, then `PATH`.

## State ownership

Form selection and locking are application state. Codex events can update the orthogonal activity region but cannot modify the form region. Animation commands are derived from both regions and contain only whitelisted Codex v2 clips.

Presence is another orthogonal application-owned region. `quiet`, `balanced`, and `lively` tune only low-priority companionship reactions, never Codex activity truth. The fixed precedence is: needs input, blocked/failed, ready unread, working/thinking, focus timer, then companionship motion. The focus timer is local, user-started, and never creates remote model traffic.

## Dialogue boundary

Each Codex `turn/start` includes the repository dialogue output schema. OpenAI Responses and compatible endpoints request the same strict structured output when supported. Regardless of Provider claims, the final JSON is parsed and validated again in Rust; invalid output is discarded and replaced by a deterministic Mock reply.

Provider connection is explicit. Traditional desktop-pet messages stay in deterministic local Mock until the user selects and connects a Provider. Codex uses an application-owned cache directory rather than the user's current project. The app persists only versioned per-form thread/model bindings, resumes matching threads, and starts a new thread after a Provider/model change or failed resume. Remote API Profiles persist endpoint/protocol/routing metadata but never credentials; secrets stay in Windows Credential Manager.

The shared animation runtime is the sole frame-clock contract for Pixi and decoded-atlas fallback. A playback key combines form, clip, drag direction, and reduced-motion state. Key changes restart at frame zero; pauses longer than 500 ms, visibility loss, sleep and WebGL context loss discard accumulated time instead of catching up. Form changes decode the requested atlas before atomically replacing the displayed texture.

## Desktop context

Foreground process metadata is the only low-cost ambient signal. UI Automation text and screenshots require a consent record and preview. Raw capture files expire and are deleted after completion, cancellation, or timeout. Context is untrusted data and never enters the instruction hierarchy.

## Compatibility

App Server schema artifacts are generated from the supported local Codex CLI. The application must disable Codex features on a major protocol mismatch while leaving Mock mode available.
