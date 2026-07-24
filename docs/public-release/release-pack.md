# Release Pack: v1.0.0-rc.1

## Verdict

- State: local release candidate preparation; not approved for public download.
- Automatically verified: complete three-form v2 atlases, blind direction hard gates, public manifest/provenance/proportions, Codex/Web derivatives, dependency audit, full project gate, unsigned Windows installer, release hashes, SBOM, notices, and local release staging.
- Primary blocker: Windows manual acceptance evidence is incomplete, especially the ten-minute Apulupie idle benchmark, clean install/Defender/SmartScreen record, 30-minute soak, and 200 bubble cycles.
- Other blockers: Codex state and Web upload smoke, real standalone/Codex screenshots, clean first commit, valid GitHub/Gitee authentication, explicit public-action approval, and cross-host byte equality.

## Public positioning

**One line:** A Windows 11 Codex custom pet and standalone desktop companion that stays useful offline through a complete local Mock mode.

The recommended route is the Windows installer; CodexPet-only users can install the three v2 packages. The app intentionally does not bundle Codex CLI, microphone capture, telemetry, automatic updates, official game assets, or control of unrelated applications.

## Expected release artifacts

| Artifact | Purpose | Gate |
| --- | --- | --- |
| `Apulupie-Windows-x64-Setup.exe` | Standalone Windows app | public build, Defender, SmartScreen note, install/uninstall smoke |
| `Apulupie-Codex-Pets.zip` | Three Desktop/CLI v2 pets | atlas validation and Codex state smoke |
| `Apulupie-Web-Pets.zip` | Three deterministic 9-row Web upload sheets and manifest | size limit and upload smoke |
| `CREATE-YOUR-OWN-CODEX-PET.zh-CN.md` | Portable creator Prompt for `$hatch-pet`, GPT Image, other Agents, or manual workflows | documentation/link validation |
| `SHA256SUMS.txt` | Download integrity | covers every release attachment |
| `sbom.cdx.json` | pnpm and Cargo dependency inventory | release verifier |
| `THIRD_PARTY_NOTICES.md` | dependency and rights notice | public preflight |

Current local release hashes are recorded in `dist/release/SHA256SUMS.txt`. The Windows installer is intentionally unsigned and must remain a draft artifact until the manual gates are recorded.

GitHub Actions may create only a draft Release. Gitee receives the exact bytes downloaded from the verified GitHub draft; it must not rebuild them independently.

## Draft GitHub RC note

### 阿噗噜派！ v1.0.0-rc.1

This is the first public test candidate for the Windows desktop app and the three Codex v2 custom pets.

Try this RC only after comparing the installer hash with `SHA256SUMS.txt`. The executable is currently unsigned, so SmartScreen may show an unknown-publisher warning.

Included:

- transparent, frameless Windows companion with three manual forms;
- offline Mock dialogue and optional Codex/OpenAI-compatible providers;
- finite hover/click reactions, focus timer, tray controls, always-on-top and click-through modes;
- three independently installable Codex v2 pet packages.
- three Web-upload sheets and a portable, reusable character-pet creation Prompt.

Not included:

- Codex CLI sidecar, microphone recording, telemetry, automatic updates, official game assets, or public-distribution rights to the underlying character.

Please report the Windows version, display scale, reproduction steps, relevant log excerpt with secrets removed, and whether the problem occurs in Mock mode.

## Approval queue

| Public action | Platform | Exact artifact | Risk | Approved |
| --- | --- | --- | --- | --- |
| Create public repository | GitHub | first reviewed `main` commit | exposes all tracked files | no |
| Mirror repository | Gitee | same `main` commit | second public copy | no |
| Create draft RC | GitHub | tag `v1.0.0-rc.1` and workflow artifacts | CI/public metadata | no |
| Publish RC | GitHub | verified draft attachments | unsigned executable becomes public | no |
| Publish matching RC | Gitee | byte-identical GitHub attachments | second download surface | no |

## Follow-up

- Day 7: group feedback by install failure, first-run success, rendering/DPI, Codex connection, and animation semantics.
- Day 30: decide whether to improve activation, reliability, or repeat value; do not infer success from stars or raw downloads alone.
- No analytics are added to the application. Evidence comes from voluntary issues, discussions, and release-download counts provided by the hosts.
