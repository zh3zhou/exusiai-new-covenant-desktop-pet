# Third-party notices

This project uses third-party open-source software. The authoritative dependency set for a particular build is the committed lockfile plus the CycloneDX `sbom.cdx.json` shipped with that Release. Preserve upstream copyright and license files when redistributing components.

Known direct JavaScript dependencies include:

| Component | Role | Upstream license (verify against the locked artifact) |
|---|---|---|
| React / React DOM | UI | MIT |
| PixiJS | sprite renderer | MIT |
| XState | state machine | MIT |
| Tauri JavaScript API/CLI | desktop host tooling | Apache-2.0 OR MIT |
| Vite / Vitest | build and test tooling | MIT |
| TypeScript | compiler | Apache-2.0 |
| OpenAI Codex npm package | development-time compatibility pin only | Apache-2.0 package metadata; not bundled in the public EXE |

The Rust lockfile contains additional crates under their respective licenses. Tauri applications also rely on Microsoft Edge WebView2 installed on the user's system; the runtime is not redistributed by this repository's source package.

This summary is informational and is not a replacement for the licenses embedded in dependency artifacts. The release gate must produce an SBOM and must reject an accidentally bundled Codex sidecar or undeclared executable/archive.
