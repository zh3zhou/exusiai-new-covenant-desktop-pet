param(
    [string]$CodexPath = $(if ($env:APULUPIE_CODEX_PATH) { $env:APULUPIE_CODEX_PATH } elseif ($env:REMIEL_CODEX_PATH) { $env:REMIEL_CODEX_PATH } else { "codex" })
)

$ErrorActionPreference = "Stop"
$outputRoot = Join-Path $PSScriptRoot "..\generated\app-server"
$typescriptOutput = Join-Path $outputRoot "typescript"
$jsonSchemaOutput = Join-Path $outputRoot "json-schema"

New-Item -ItemType Directory -Force -Path $typescriptOutput | Out-Null
New-Item -ItemType Directory -Force -Path $jsonSchemaOutput | Out-Null

$version = (& $CodexPath --version | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { throw "Codex version probe failed with exit code $LASTEXITCODE" }

& $CodexPath app-server generate-ts --out $typescriptOutput
if ($LASTEXITCODE -ne 0) { throw "App Server TypeScript generation failed with exit code $LASTEXITCODE" }

& $CodexPath app-server generate-json-schema --out $jsonSchemaOutput
if ($LASTEXITCODE -ne 0) { throw "App Server JSON Schema generation failed with exit code $LASTEXITCODE" }

Set-Content -LiteralPath (Join-Path $outputRoot "supported-codex-version.txt") -Value $version -Encoding utf8
Write-Output "Generated App Server artifacts from $version in $outputRoot"
