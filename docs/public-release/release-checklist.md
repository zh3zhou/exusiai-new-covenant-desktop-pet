# Public Release Checklist

Use this checklist before publishing matching GitHub and Gitee Releases. A tag workflow may create a GitHub draft Release, but publishing is manual on both platforms.

## Visual Gates

- Three `visual-v3` neutral proportion cards are approved by the project owner.
- Every animation row has an original-size preview, 1x/2x contact sheet, and actual-duration GIF.
- Adult Exusiai keeps the approved slim body ratio and white fragmented light wings; no mechanical-leg silhouette.
- Adult Exusiai keeps the approved screen-left high, thin, head-hugging side ponytail and stable three-primary-plus-secondary light-fragment topology on each side.
- Child Exusiai stays within the approved young 4.5-5 head proportion.
- Apulupie keeps the compact low-distraction apple silhouette.
- Codex v2, Web upload, and standalone app atlases come from the same canonical source and have recorded hashes.

## Provenance Gates

- `docs/asset-provenance.md` lists every public asset, author, tool, source boundary, license, and hash.
- No official art, product screenshots, watermarked images, social-media captures, generation intermediates, or private atlases are in public source or release artifacts.
- `ART_ASSETS_LICENSE.md`, `NOTICE`, `SECURITY.md`, and takedown contact are current.

## Automated Gates

Run from the repository root:

```powershell
pnpm verify:public
pnpm build:codex-pets
pnpm build:web-pets
pnpm verify
pnpm build:windows:public
pnpm verify:release
```

`dist/release/` must contain the installer, Desktop/CLI pet ZIP, Web pet ZIP, portable creator Prompt, SBOM, notices, checksums, and release manifest. `SHA256SUMS.txt` must cover every public attachment.

With the standalone app running in an idle Apulupie state, run the ten-minute performance gate:

```powershell
$env:APULUPIE_PID = <running-process-id>
$env:APULUPIE_BENCH_SECONDS = 600
$env:APULUPIE_BENCH_ENFORCE = 1
pnpm bench:idle
```

Average CPU must be below 1% and P95 below 2%.

Record command, exit code, date, Windows version, and artifact hashes in `docs/verification.md`.

## Manual Smoke Gates

- Install the unsigned RC EXE on Windows 11 after checking `SHA256SUMS.txt`.
- Verify transparent frameless window, no white frame, drag, topmost, cursor passthrough, tray, fast form switching, dialogue open/close, lock screen, sleep/resume, and 30-minute stability.
- Open and close the dialogue bubble 200 times without a hang or crash.
- Verify Mock mode on a machine or profile without Codex/API credentials.
- Verify Codex CLI is detected only from `APULUPIE_CODEX_PATH`, legacy `REMIEL_CODEX_PATH`, or `PATH`.
- Install each CodexPet under `%USERPROFILE%\.codex\pets\<slug>` and smoke Running, Needs input, Ready, Blocked, and look directions.
- Upload the Web nine-row sheet where available and confirm it renders.
- Exercise Mock, an external Codex CLI, OpenAI Responses, and one explicitly configured compatible endpoint without exposing credentials.
- Scan the staged installer with Windows Defender and record the SmartScreen prompt for the unsigned build.

## Dual-host Gate

- Push one reviewed `main` commit to `github` and `gitee`; do not rebuild per host.
- Create `v1.0.0-rc.1`; keep the GitHub Release draft until all manual gates pass.
- Download GitHub draft attachments and verify `SHA256SUMS.txt` before uploading the same bytes to Gitee.
- Download one EXE from each host and require identical SHA-256 values.
- Do not publish a Gitee RC or add a direct Gitee EXE link until the attachment is stable and the Windows smoke gates pass.

## Publish Gate

Publish only after all visual, provenance, automated, manual, and dual-host gates pass. If any gate fails, keep the Release as a draft and document the blocker.
