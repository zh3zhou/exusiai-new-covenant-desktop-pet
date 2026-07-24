param(
    [string]$InstalledExe = ""
)

$ErrorActionPreference = "Stop"

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

function Resolve-ApulupieInstallLocation {
    $roots = @(
        "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
        "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
    )
    $entries = @(Get-ItemProperty $roots -ErrorAction SilentlyContinue |
        Where-Object {
            $_.DisplayName -eq "阿噗噜派！ / Exusiai the New Covenant Desktop Pet" -or
            $_.DisplayName -eq "Apulupie! Exusiai Desktop Pet"
        })
    Assert-True ($entries.Count -eq 1) "Expected exactly one installed Apulupie registration; found $($entries.Count)."
    return $entries[0].InstallLocation.Trim('"')
}

if (-not $InstalledExe) {
    $InstalledExe = Join-Path (Resolve-ApulupieInstallLocation) "apulupie-desktop-host.exe"
}
$InstalledExe = [System.IO.Path]::GetFullPath($InstalledExe)
Assert-True (Test-Path -LiteralPath $InstalledExe -PathType Leaf) "Installed host not found: $InstalledExe"

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class ApulupieReadinessProbe {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")]
    public static extern uint GetDpiForWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint flags);
    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(IntPtr hWnd, int attribute, out int value, int size);
    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(IntPtr hWnd, int attribute, out RECT value, int size);

    public static IntPtr[] VisibleTopLevelWindows(uint processId) {
        var windows = new List<IntPtr>();
        EnumWindows((hWnd, _) => {
            uint owner;
            GetWindowThreadProcessId(hWnd, out owner);
            if (owner == processId && IsWindowVisible(hWnd)) windows.Add(hWnd);
            return true;
        }, IntPtr.Zero);
        return windows.ToArray();
    }
}
"@

$matching = @(Get-Process -Name "apulupie-desktop-host" -ErrorAction SilentlyContinue | Where-Object {
    try { [System.IO.Path]::GetFullPath($_.Path) -eq $InstalledExe } catch { $false }
})
Assert-True ($matching.Count -eq 1) "Expected exactly one running installed Apulupie host; found $($matching.Count). Start it and retry."
$process = $matching[0]
Assert-True (-not $process.HasExited -and $process.Responding) "Installed Apulupie host is not responding."

$windows = [ApulupieReadinessProbe]::VisibleTopLevelWindows([uint32]$process.Id)
$displayableWindows = @($windows | Where-Object {
    $candidate = New-Object ApulupieReadinessProbe+RECT
    [ApulupieReadinessProbe]::GetWindowRect($_, [ref]$candidate) -and
        (($candidate.Right - $candidate.Left) * ($candidate.Bottom - $candidate.Top) -ge 10000)
})
# Tauri/winit owns small 13x13 event/single-instance helper HWNDs whose Win32
# visible flag is set. They are not display surfaces; reject extra windows only
# when they have enough area to be user-visible application chrome.
Assert-True ($displayableWindows.Count -eq 1) "Expected exactly one displayable Apulupie top-level window; found $($displayableWindows.Count)."
$window = $displayableWindows[0]
Assert-True (-not [ApulupieReadinessProbe]::IsIconic($window)) "Apulupie window is minimized."
Assert-True ([ApulupieReadinessProbe]::MonitorFromWindow($window, 0) -ne [IntPtr]::Zero) "Apulupie window does not intersect an active monitor."

$cloaked = 0
$cloakResult = [ApulupieReadinessProbe]::DwmGetWindowAttribute($window, 14, [ref]$cloaked, 4)
Assert-True ($cloakResult -eq 0 -and $cloaked -eq 0) "Apulupie window is DWM-cloaked or its cloak state could not be read."

$logicalRect = New-Object ApulupieReadinessProbe+RECT
$physicalRect = New-Object ApulupieReadinessProbe+RECT
Assert-True ([ApulupieReadinessProbe]::GetWindowRect($window, [ref]$logicalRect)) "GetWindowRect failed."
$frameResult = [ApulupieReadinessProbe]::DwmGetWindowAttribute(
    $window,
    9,
    [ref]$physicalRect,
    [System.Runtime.InteropServices.Marshal]::SizeOf([type][ApulupieReadinessProbe+RECT])
)
Assert-True ($frameResult -eq 0) "DWM extended-frame bounds could not be read."
$logicalWidth = $logicalRect.Right - $logicalRect.Left
$logicalHeight = $logicalRect.Bottom - $logicalRect.Top
$physicalWidth = $physicalRect.Right - $physicalRect.Left
$physicalHeight = $physicalRect.Bottom - $physicalRect.Top
$knownSize = (($logicalWidth -ge 257 -and $logicalWidth -le 263 -and $logicalHeight -ge 297 -and $logicalHeight -le 303) -or
    ($logicalWidth -ge 557 -and $logicalWidth -le 563 -and $logicalHeight -ge 337 -and $logicalHeight -le 343))
Assert-True $knownSize "Unexpected Apulupie logical window size: ${logicalWidth}x${logicalHeight}."
$dpi = [ApulupieReadinessProbe]::GetDpiForWindow($window)
if ($dpi -eq 0) { $dpi = 96 }
$scale = $dpi / 96.0
Assert-True ([Math]::Abs($physicalWidth - ($logicalWidth * $scale)) -le 8) "Physical width is inconsistent with DPI scaling."
Assert-True ([Math]::Abs($physicalHeight - ($logicalHeight * $scale)) -le 8) "Physical height is inconsistent with DPI scaling."

$petCondition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::NameProperty,
    "蕾缪乐桌宠。点击打开或收起对话。"
)
$automationDeadline = [DateTime]::UtcNow.AddSeconds(15)
$petButton = $null
do {
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($window)
    if ($null -ne $root) {
        $petButton = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $petCondition)
    }
    if ($null -eq $petButton) { Start-Sleep -Milliseconds 100 }
} while ($null -eq $petButton -and [DateTime]::UtcNow -lt $automationDeadline)
Assert-True ($null -ne $petButton) "The native WebView did not expose the pet button."
Assert-True (-not $petButton.Current.IsOffscreen) "The pet button is marked offscreen."
Assert-True ($petButton.Current.IsKeyboardFocusable) "The pet button is not keyboard-focusable."

$allProcesses = @(Get-CimInstance Win32_Process)
$descendantIds = New-Object System.Collections.Generic.HashSet[uint32]
$frontier = New-Object System.Collections.Generic.Queue[uint32]
$frontier.Enqueue([uint32]$process.Id)
while ($frontier.Count -gt 0) {
    $parentId = $frontier.Dequeue()
    foreach ($child in $allProcesses | Where-Object ParentProcessId -eq $parentId) {
        if ($descendantIds.Add([uint32]$child.ProcessId)) { $frontier.Enqueue([uint32]$child.ProcessId) }
    }
}
$descendants = @($allProcesses | Where-Object { $descendantIds.Contains([uint32]$_.ProcessId) })
$webViewChildren = @($descendants | Where-Object Name -eq "msedgewebview2.exe")
$codexChildren = @($descendants | Where-Object Name -eq "codex.exe")
Assert-True ($webViewChildren.Count -gt 0) "No WebView2 descendant is running."
Assert-True ($codexChildren.Count -eq 0) "Codex is running before an explicit reconnect; Mock-first startup is broken."

[pscustomobject]@{
    Ok = $true
    ProcessId = $process.Id
    WindowHandle = $window.ToInt64()
    DisplayableTopLevelWindows = $displayableWindows.Count
    AuxiliaryVisibleHandles = $windows.Count - $displayableWindows.Count
    IntersectsMonitor = $true
    Minimized = $false
    DwmCloaked = $false
    LogicalBounds = "${logicalWidth}x${logicalHeight}"
    PhysicalBounds = "${physicalWidth}x${physicalHeight}"
    Dpi = $dpi
    PetButtonOffscreen = $petButton.Current.IsOffscreen
    PetButtonKeyboardFocusable = $petButton.Current.IsKeyboardFocusable
    WebView2Descendants = $webViewChildren.Count
    CodexDescendantsBeforeReconnect = $codexChildren.Count
    PixelVisibilityRequiresHumanCheck = $true
} | ConvertTo-Json
