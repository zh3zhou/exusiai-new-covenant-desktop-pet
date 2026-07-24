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

Get-Process -Name "apulupie-desktop-host" -ErrorAction SilentlyContinue |
    Where-Object {
        try { [System.IO.Path]::GetFullPath($_.Path) -eq $InstalledExe } catch { $false }
    } |
    Stop-Process -Force -ErrorAction SilentlyContinue

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class ApulupieAppleIdleProbe {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

    public static IntPtr FindPetWindow(uint processId) {
        IntPtr best = IntPtr.Zero;
        long bestArea = 0;
        EnumWindows((hWnd, _) => {
            uint owner;
            RECT rect;
            GetWindowThreadProcessId(hWnd, out owner);
            if (owner == processId && IsWindowVisible(hWnd) && GetWindowRect(hWnd, out rect)) {
                long area = Math.Max(0, rect.Right - rect.Left) * Math.Max(0, rect.Bottom - rect.Top);
                if (area > bestArea) { best = hWnd; bestArea = area; }
            }
            return true;
        }, IntPtr.Zero);
        return bestArea >= 10000 ? best : IntPtr.Zero;
    }
}
"@

function Wait-Window {
    param([System.Diagnostics.Process]$Process, [int]$TimeoutSeconds = 20)
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        $Process.Refresh()
        Assert-True (-not $Process.HasExited) "Host exited before its pet surface appeared."
        Assert-True $Process.Responding "Host stopped responding while preparing Apple idle mode."
        $window = [ApulupieAppleIdleProbe]::FindPetWindow([uint32]$Process.Id)
        if ($window -ne [IntPtr]::Zero) { return $window }
        Start-Sleep -Milliseconds 100
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Host never exposed a visible pet surface."
}

function Wait-Element {
    param([IntPtr]$Window, [string]$Name, [int]$TimeoutSeconds = 15)
    $condition = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::NameProperty,
        $Name
    )
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        try {
            $root = [System.Windows.Automation.AutomationElement]::FromHandle($Window)
            if ($null -ne $root) {
                $element = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
                if ($null -ne $element) { return $element }
            }
        } catch [System.Windows.Automation.ElementNotAvailableException] {
            # WebView2 may recreate its host HWND while finishing startup.
        } catch [System.Runtime.InteropServices.COMException] {
            # Treat transient UI Automation COM failures as "not ready yet".
        }
        Start-Sleep -Milliseconds 100
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for automation element: $Name"
}

function Invoke-Element {
    param([System.Windows.Automation.AutomationElement]$Element, [string]$Name)
    $pattern = $null
    if ($Element.TryGetCurrentPattern(
        [System.Windows.Automation.InvokePattern]::Pattern,
        [ref]$pattern
    )) {
        ([System.Windows.Automation.InvokePattern]$pattern).Invoke()
        return
    }
    $pattern = $null
    if ($Element.TryGetCurrentPattern(
        [System.Windows.Automation.TogglePattern]::Pattern,
        [ref]$pattern
    )) {
        ([System.Windows.Automation.TogglePattern]$pattern).Toggle()
        return
    }
    throw "Automation element does not support InvokePattern or TogglePattern: $Name"
}

$process = Start-Process -FilePath $InstalledExe -PassThru
try {
    $window = Wait-Window -Process $process
    $pet = Wait-Element -Window $window -Name "蕾缪乐桌宠。点击打开或收起对话。"
    Invoke-Element -Element $pet -Name "pet"

    $apple = Wait-Element -Window $window -Name "苹果"
    if (-not $apple.Current.IsEnabled) {
        $unlock = Wait-Element -Window $window -Name "解锁"
        Invoke-Element -Element $unlock -Name "unlock form"
        $apple = Wait-Element -Window $window -Name "苹果"
    }
    Assert-True $apple.Current.IsEnabled "Apple form remains disabled after attempting to unlock."
    Invoke-Element -Element $apple -Name "Apple form"

    $close = Wait-Element -Window $window -Name "收起对话"
    Invoke-Element -Element $close -Name "close dialogue"
    Start-Sleep -Milliseconds 500

    $process.Refresh()
    Assert-True (-not $process.HasExited -and $process.Responding) "Host is not responding after selecting Apple form."
    [pscustomobject]@{
        Ok = $true
        ProcessId = $process.Id
        Form = "apple-remiel"
        DialogueClosed = $true
        Executable = $InstalledExe
    } | ConvertTo-Json
}
catch {
    if (-not $process.HasExited) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
    throw
}
