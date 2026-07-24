# Contributing

Thank you for helping improve this unofficial fan project. Read `AGENTS.md`, `README.md`, `CODE_OF_CONDUCT.md`, and the relevant architecture/verification docs before changing code or assets.

## Before opening a change

1. Explain the user-visible problem and the smallest intended scope.
2. Keep Windows host, renderer/application state, Codex transport, desktop context, state machine, and assets separated.
3. Preserve fully local Mock behavior and the rule that only application state controls pet form.
4. Never submit credentials, private paths, chat logs, screenshots containing personal data, `codex.exe`, unknown archives, or generated installers.
5. Run focused tests, then the publication and full gates that apply to your change.

## Code

Code contributions are accepted under Apache-2.0. By submitting a contribution, you confirm that you wrote it or have the right to submit it on those terms. Do not add telemetry, automatic updates, hidden capture, automated clicking/typing/approval, or a bundled model/CLI without a separately reviewed architecture and threat model.

## Character and animation assets

Asset contributions have a higher evidence bar:

- Submit only a from-scratch redraw you have the right to offer under CC BY-NC 4.0.
- Do not submit official files, extracted game/client data, product photographs, social-media screenshots, de-watermarked art, traced art, or unknown-license derivatives.
- Add `provenance.json` with authorship, process, tool disclosure, license, creation date, source type, canonical hash, and confirmation that private references are not committed.
- Preserve the approved identity anchors and proportion master. Repair an entire animation row, not an isolated pasted cell.
- Supply original-size preview, 1×/2× contact sheets, timed animation preview, direction QA, deterministic validation, and human visual approval.

The CC grant covers only your own expressive contribution and does not grant rights in the underlying character or marks. See `ART_ASSETS_LICENSE.md`.

## Validation

```powershell
pnpm typecheck
pnpm test
pnpm verify:public
pnpm verify
```

Asset/release work also runs `pnpm build:codex-pets`, `pnpm build:web-pets`, `pnpm bench:idle`, `pnpm build:windows:public`, and `pnpm verify:release`, plus the manual checklist in `docs/public-release/release-checklist.md`.

Pull requests should list files changed, commands and exit codes, assumptions, privacy/rights impact, visual evidence when relevant, and remaining manual work. A green CI result is not a substitute for visual or copyright review.
