<!-- generated_by: agent-ready -->
<!-- adapter_target: docs:safety -->
<!-- source_checksum: 3457083983125132 -->

# Safety

## Default Posture
- Agent-first does not mean unrestricted execution.
- Prefer dry-run verification before executing project commands.
- Do not print secrets, edit generated files, or change CI/deploy paths without explicit approval.

## Sensitive Paths
- .env*
- .github/workflows/**
- assets/local-private/**
- work/**

## Readonly Paths
- node_modules/**
