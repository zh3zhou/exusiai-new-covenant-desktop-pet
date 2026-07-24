# Asset provenance

## Public release set

Only the three canonical packages declared by `assets/public/pets/manifest.json` may enter a public build:

- `exusiai-new-covenant`
- `young-exusiai`
- `apulupie`

Each directory must contain `pet.json`, `spritesheet.webp`, and `provenance.json`. The provenance record names the authors, creation date, tools/process, source type `original-redraw`, license `CC-BY-NC-4.0`, canonical SHA-256, and `privateReferencesCommitted: false`.

These are new `visual-v3` redraws. They may use user-supplied private references only as uncommitted identity/proportion guidance; they must not copy watermarks, screenshots, logos, UI, official file pixels, product photographs, or social-account identifiers. A generated output is not automatically safe to publish: human identity, similarity, continuity, rights, and provenance review remain release gates.

The approved adult identity master is a private OpenAI GPT Image output directed by `zh3zhou`, recorded locally by SHA-256 only. The source image itself is not public. Public derivatives must preserve the approved proportion, screen-left high thin side ponytail, bright halo, black/white/red outfit, and stable fragmented light-wing topology while excluding weapons and mechanical/spider-limb silhouettes. The child and Apulupie designs retain their separately approved identity anchors; Apulupie requires a bright halo and forbids a top hat.

The art license covers only the named contributor's own expressive contribution. It does not grant rights in the underlying character, character name, costume/set design, story setting, or marks. See `ART_ASSETS_LICENSE.md`.

## Deterministic derivatives

The Desktop/CLI package uses the canonical Codex v2 `1536×2288` sheet. The Web package is derived from the top nine rows at `1536×1872` using `pnpm build:web-pets`. Build manifests record both source and derivative SHA-256 values. The standalone desktop app and CodexPet packages must use the same canonical sheet hash.

## Private and historical material

User-authorized references, generation intermediates, rejected generations, QA work directories, legacy private packages, and screenshots that reveal personal data belong only in ignored paths such as `assets/local-private/` and the fully ignored `work/` tree. They are evidence for local iteration, not publication inputs.

The 2026 private reference set contained unknown-author/unknown-license social-platform images supplied for private visual grounding. It is not redistributable and must never be represented as repository-owned art. The superseded adult family that turned fragmented light-wings into mechanical spider-like limbs is also retained only as ignored failure evidence.

## Review checklist

Before adding or changing a public package:

1. Confirm authorship and permission to offer the contributor's own expression under CC BY-NC 4.0.
2. Confirm no official/extracted/source screenshot pixels, watermark, account identifier, logo, or private path remains.
3. Check the neutral proportion card before generating other rows.
4. Validate all 11 rows, 16 look directions, transparent cells, baseline/proportion thresholds, continuity, and actual timing.
5. Rebuild the entire failed row; never paste an isolated repair cell into the canonical atlas.
6. Record canonical and derived hashes, then run `pnpm verify:public`, both pet build commands, and the human release checklist.
