<!-- generated_by: agent-ready -->
<!-- adapter_target: cline -->
<!-- source_checksum: 3457083983125132 -->

# Cline Rules

Use `AGENTS.md` as the shared project entrypoint and `agent.project.yaml` as the structured contract.

## Project Contract
- Name: exusiai-new-covenant-desktop-pet
- Type: monorepo
- Summary: Public unofficial Windows 11 Tauri v2 desktop companion with a TypeScript renderer, Rust host, offline Mock fallback, optional Codex/OpenAI-compatible providers, and provenance-checked public v2 pet assets.
- Default posture: agent-first, CLI-compatible.

## Commands
- install: `pnpm install`
- build: `pnpm build`
- typecheck: `pnpm typecheck`
- test: `pnpm test`
- smoke: `pnpm verify`

## Required Verification
- typecheck: `pnpm typecheck`
- test: `pnpm test`
- project-contract: `pnpm verify:project`
- full-gate: `pnpm verify`

## Boundaries
- Use pnpm for package management.
- pnpm-lock.yaml and README.md exist at the repository root even when a bounded scan does not detect them.
- Windows 11 is the only supported v1 platform.
- Use TypeScript for renderer/application logic and Rust for the privileged Tauri host.
- pnpm verify is the completion gate; use focused package tests before it.
- Prefer deterministic CLI commands over ad hoc shell exploration.
- Public releases use assets/public/pets as the canonical asset source and never bundle a Codex sidecar.
- The v1 application has no microphone or voice-provider module.
- Do not edit generated files unless explicitly requested.
- Do not read or print secrets from .env files.
- Do not place API keys in source, logs, renderer state, ordinary config, or IPC payloads.
- Do not upload, publish, or commit private references, generation intermediates, official assets, watermarked screenshots, or unknown-license binaries.
- Do not add hooks, telemetry, auto-update, or publish a Release without explicit approval and all release gates passing.

## Paths
- Generated: dist/**, coverage/**, apps/desktop/dist/**, apps/desktop/public/pets/**, apps/desktop/src-tauri/generated/**, apps/desktop/src-tauri/target/**, codex-schemas/generated/**
- Readonly: node_modules/**
- Sensitive: .env*, .github/workflows/**, assets/local-private/**, work/**

## Path Rules
- `apps/desktop/src-tauri/generated/**`: Generated output; avoid editing unless explicitly requested.
- `assets/local-private/**`: Private references, generated intermediates, QA runs, backups, and temporary scripts. Use only for explicitly authorized local work; never upload, publish, or commit them.
- `work/**`: Private references, generated intermediates, QA runs, backups, and temporary scripts. Use only for explicitly authorized local work; never upload, publish, or commit them.
- `.github/workflows/**`: Release and CI automation. Treat edits as sensitive; do not publish, upload, or relax gates without explicit approval.
