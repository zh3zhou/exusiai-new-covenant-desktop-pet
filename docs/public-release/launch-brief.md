# Project Launch Brief

## Release

- Project: 阿噗噜派！ / Exusiai the New Covenant Desktop Pet
- Candidate: `v1.0.0-rc.6`; no public release date is committed.
- Product: Windows 11 desktop application plus three Codex v2 custom-pet packages.
- Public surfaces: GitHub is primary; Gitee mirrors the same verified release bytes after GitHub RC approval.

## Audience and first value

- Primary audience: Windows users who want a lightweight Codex activity companion or a traditional offline-capable desktop pet.
- Current workaround: repeatedly switch back to Codex to check task state, or run an unrelated desktop pet without Codex context.
- First value: install one companion that still works in Mock mode without Codex, an account, a network connection, or an API key.
- Distinct mechanism: one verified animation set feeds the standalone app, Codex v2 packages, and deterministic Web derivatives; the application state machine remains authoritative over form and activity.
- Primary action: download the Windows RC after its checksum and smoke-test gates pass. Advanced users can build from source or install only the CodexPet packages.

## Presentation direction

- Voice: Chinese-first, technically precise, low-hype, with a complete maintained English section.
- Proof: real three-form art, animation contact sheets, reproducible validation output, SHA-256 files, and a Windows smoke-test record.
- Avoid: official-affiliation language, fake adoption claims, badge walls, private reference images, watermarked screenshots, and a download button before a verified Release exists.

## Proposed GitHub metadata

- Repository: `zh3zhou/exusiai-new-covenant-desktop-pet`
- Description: `Windows 11 Codex custom pets and an offline-capable standalone desktop companion with three Exusiai forms.`
- Topics: `codex-pet`, `desktop-pet`, `tauri`, `rust`, `typescript`, `windows-11`, `pixijs`, `fan-project`
- Homepage: the latest GitHub Release page after the first RC is public; leave unset before then.
- Social preview: use a clean three-form contact image from `docs/public-release/images/`, never a reference screenshot or official artwork.

## Evidence and boundaries

Confirmed locally:

- Standalone hover/click/celebration reactions use finite one-shot playback.
- Clip-specific timing, abnormal scheduler-gap handling, safe resume, playback-key resets, and atomic atlas replacement are covered by shared runtime/renderer regression tests.
- All three canonical atlases pass the structural v2 validator, public provenance and proportion gates, and three-reviewer blind direction hard gates.
- Codex v2 and deterministic Web derivatives build from the canonical public atlases.
- The unsigned Windows NSIS installer, Desktop/CLI CodexPet ZIP, Web-upload ZIP, portable creator Prompt, SHA-256 list, pnpm/Cargo SBOM, NOTICE, and third-party statement are staged under `dist/release/` and pass release verification.
- `pnpm.cmd verify`, `pnpm.cmd verify:public`, `pnpm.cmd audit --prod`, and Agent-Ready contract checks pass.

Not yet launch evidence:

- RC6 clean installation, installed-host verification, native-window readiness, frameless-window shell checks, and local relaunch are complete. The previously recorded 10-minute Apulupie idle benchmark and Defender scan remain valid for the unchanged idle/runtime path.
- SmartScreen visual confirmation, a captured RC6 30-minute soak and 200-cycle bubble run, Codex state smoke, Web upload smoke, and final real product screenshots remain required.
- GitHub/Gitee byte equality cannot be checked until the user approves repository and draft-Release actions.
- The GitHub repository and `main` branch exist, but the local GitHub CLI credential is currently invalid. No RC6 tag or Release has been created.

Private material remains under Git-ignored `work/` and `assets/local-private/`. Public actions require a separate user approval after the exact artifacts, visibility, checksums, and rollback options are shown.

## Acceptance

Run the commands in [release-checklist.md](release-checklist.md). Launch-ready means:

1. all three direction sheets pass three-reviewer blind consensus, including hard up/down and left/right pairs;
2. public provenance and proportion audits match the committed sheets;
3. `pnpm.cmd verify:public`, `pnpm.cmd verify`, both pet builds, the idle benchmark, Windows public build, and release verification pass;
4. the Windows manual smoke checklist is recorded;
5. GitHub and Gitee downloads are byte-identical.
