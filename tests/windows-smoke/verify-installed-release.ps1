param(
    [string]$InstalledExe,
    [string]$ReleaseExe = "apps\desktop\src-tauri\target\release\apulupie-desktop-host.exe"
)

$ErrorActionPreference = "Stop"

function Resolve-ApulupieInstallLocation {
    $roots = @(
        "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
        "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
    )
    $entries = @(Get-ItemProperty $roots -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -eq "阿噗噜派！ / Exusiai the New Covenant Desktop Pet" -or $_.DisplayName -eq "Apulupie! Exusiai Desktop Pet" })
    if ($entries.Count -eq 0) {
        throw "Apulupie is not registered as installed."
    }
    if ($entries.Count -ne 1) {
        throw "Found $($entries.Count) Apulupie uninstall registrations; pass -InstalledExe explicitly or remove stale registrations."
    }
    $entry = $entries[0]
    if (-not $entry.InstallLocation) {
        throw "The Apulupie uninstall entry has no InstallLocation."
    }
    return $entry.InstallLocation.Trim('"')
}

function Get-ByteArraySha256 {
    param([Parameter(Mandatory = $true)][byte[]]$Bytes)
    $sha256 = [System.Security.Cryptography.SHA256]::Create()
    try {
        return ([BitConverter]::ToString($sha256.ComputeHash($Bytes))).Replace("-", "")
    }
    finally {
        $sha256.Dispose()
    }
}

function Compare-TauriHostBinary {
    param(
        [Parameter(Mandatory = $true)][string]$InstalledPath,
        [Parameter(Mandatory = $true)][string]$ReleasePath,
        [Parameter(Mandatory = $true)][string]$InstalledRawHash,
        [Parameter(Mandatory = $true)][string]$ReleaseRawHash
    )

    if ($InstalledRawHash -eq $ReleaseRawHash) {
        return [ordered]@{ ok = $true; mode = "raw-sha256"; normalizedInstalledSha256 = $InstalledRawHash }
    }

    $installedBytes = [System.IO.File]::ReadAllBytes($InstalledPath)
    $releaseBytes = [System.IO.File]::ReadAllBytes($ReleasePath)
    if ($installedBytes.Length -ne $releaseBytes.Length) {
        return [ordered]@{ ok = $false; mode = "length-mismatch"; normalizedInstalledSha256 = $null }
    }

    $installedMarker = "I_BUNDLE_TYPE_VAR_NSS"
    $releaseMarker = "I_BUNDLE_TYPE_VAR_UNK"
    $installedText = [System.Text.Encoding]::ASCII.GetString($installedBytes)
    $releaseText = [System.Text.Encoding]::ASCII.GetString($releaseBytes)
    $installedOffset = $installedText.IndexOf($installedMarker, [StringComparison]::Ordinal)
    $releaseOffset = $releaseText.IndexOf($releaseMarker, [StringComparison]::Ordinal)
    $uniqueInstalled = $installedOffset -ge 0 -and $installedText.LastIndexOf($installedMarker, [StringComparison]::Ordinal) -eq $installedOffset
    $uniqueRelease = $releaseOffset -ge 0 -and $releaseText.LastIndexOf($releaseMarker, [StringComparison]::Ordinal) -eq $releaseOffset
    if (-not $uniqueInstalled -or -not $uniqueRelease -or $installedOffset -ne $releaseOffset) {
        return [ordered]@{ ok = $false; mode = "unexpected-host-difference"; normalizedInstalledSha256 = $null }
    }

    $releaseMarkerBytes = [System.Text.Encoding]::ASCII.GetBytes($releaseMarker)
    [Array]::Copy($releaseMarkerBytes, 0, $installedBytes, $installedOffset, $releaseMarkerBytes.Length)
    $normalizedInstalledHash = Get-ByteArraySha256 $installedBytes
    return [ordered]@{
        ok = $normalizedInstalledHash -eq $ReleaseRawHash
        mode = "normalized-tauri-nsis-marker"
        normalizedInstalledSha256 = $normalizedInstalledHash
    }
}

if (-not $InstalledExe) {
    $InstalledExe = Join-Path (Resolve-ApulupieInstallLocation) "apulupie-desktop-host.exe"
}

$installed = Get-Item -LiteralPath $InstalledExe
$release = Get-Item -LiteralPath $ReleaseExe
$installDirectory = Split-Path -Parent $installed.FullName
$forbiddenSidecars = @(Get-ChildItem -LiteralPath $installDirectory -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '^codex(?:-[^.]+)?\.exe$' })
if ($forbiddenSidecars.Count -gt 0) {
    throw "Public install directory contains forbidden Codex sidecar(s): $($forbiddenSidecars.Name -join ', ')"
}

$installedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $installed.FullName).Hash
$releaseHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $release.FullName).Hash
$installedVersion = $installed.VersionInfo.FileVersion
$releaseVersion = $release.VersionInfo.FileVersion
$hostComparison = Compare-TauriHostBinary $installed.FullName $release.FullName $installedHash $releaseHash
$rootPackagePath = Join-Path $PSScriptRoot "..\..\package.json"
$tauriConfigPath = Join-Path $PSScriptRoot "..\..\apps\desktop\src-tauri\tauri.conf.json"
$expectedVersion = (Get-Content -Raw -LiteralPath $rootPackagePath | ConvertFrom-Json).version
$tauriVersion = (Get-Content -Raw -LiteralPath $tauriConfigPath | ConvertFrom-Json).version
$ok = $expectedVersion -eq $tauriVersion -and
    $installedVersion -eq $expectedVersion -and
    $releaseVersion -eq $expectedVersion -and
    $hostComparison.ok

[pscustomobject]@{
    Ok = $ok
    InstalledPath = $installed.FullName
    InstalledVersion = $installedVersion
    ExpectedVersion = $expectedVersion
    TauriVersion = $tauriVersion
    InstalledSha256 = $installedHash
    InstalledNormalizedSha256 = $hostComparison.normalizedInstalledSha256
    ReleasePath = $release.FullName
    ReleaseVersion = $releaseVersion
    ReleaseSha256 = $releaseHash
    HostMatchMode = $hostComparison.mode
    ForbiddenCodexSidecars = $forbiddenSidecars.Count
} | ConvertTo-Json -Depth 3

if (-not $ok) {
    throw "Installed Apulupie host does not match the current release. Exit the tray app and reinstall the current bundle."
}
