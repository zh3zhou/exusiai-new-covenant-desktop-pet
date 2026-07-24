<!-- generated_by: agent-ready -->
<!-- adapter_target: docs:validation -->
<!-- source_checksum: 3457083983125132 -->

# Validation

## Product Checks
- Contract: `agent-ready lint`
- Command plan: `agent-ready verify --dry-run`
- Diagnosis: `agent-ready doctor`
- Optimization plan: `agent-ready optimize --plan`
- Project gate: `agent-ready check`
- Strict local gate: `agent-ready check --ci`

## Required Project Commands
- typecheck: `pnpm typecheck`
- test: `pnpm test`
- project-contract: `pnpm verify:project`
- full-gate: `pnpm verify`

## Optional Lab
- Enable: `agent-ready lab init`
