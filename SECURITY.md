# Security policy

## Supported versions

Security fixes target the latest published `v1.x` release and the default branch. The project is currently preparing `v1.0.0-rc.4`; no public binary is supported until a Release is actually published.

## Report a vulnerability

Use GitHub's private **Security → Report a vulnerability** flow for credential exposure, unsafe IPC, model-output authorization bypass, unconsented desktop capture, installer tampering, or dependency compromise. Do not open a public issue containing secrets, private screenshots, access tokens, or reproduction data from another person.

Include the affected version, Windows version, minimal reproduction, expected/actual behavior, and whether a credential or desktop-context boundary was crossed. Maintainers will acknowledge a complete report when available; this volunteer project does not promise a fixed response SLA.

## Security boundaries

- Model output is untrusted and schema-validated; it cannot select pet form or authorize shell/file/window actions.
- API keys belong in Windows Credential Manager or Codex-managed authentication, never source, logs, JSON/TOML settings, or examples.
- Desktop context is opt-in and previewed. Passwords, keystrokes, clipboard history, microphone audio, and excluded applications are out of scope.
- Public installers do not bundle Codex CLI. Verify the installer against Release SHA-256 values.
- Mock mode must remain available when Codex, a Provider, credentials, or the network is unavailable.

## 版权下架 / Copyright takedown

Rights holders may open a GitHub issue titled **Copyright takedown request** containing the repository path or Release asset, a description of the protected work, the reporter's authority, and a reliable private contact route. Do not post identity documents or confidential evidence publicly; ask the maintainer to continue through a private channel. The maintainer may temporarily remove disputed material while reviewing provenance.

Copyright reports are distinct from software vulnerabilities; do not use GitHub Security Advisories solely to conceal a routine attribution correction.
