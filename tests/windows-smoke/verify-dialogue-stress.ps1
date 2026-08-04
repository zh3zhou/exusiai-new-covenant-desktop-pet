param(
    [string]$Executable = "",
    [int]$Iterations = 200
)

$ErrorActionPreference = "Stop"
$startedAt = Get-Date

if (-not $Executable) {
    $Executable = Join-Path $PSScriptRoot "..\..\apps\desktop\src-tauri\target\release\apulupie-desktop-host.exe"
}
$Executable = [System.IO.Path]::GetFullPath($Executable)
if (-not (Test-Path -LiteralPath $Executable -PathType Leaf)) {
    throw "Desktop executable not found: $Executable. Run pnpm build:windows first."
}
if ($Iterations -lt 1 -or $Iterations -gt 1000) {
    throw "Iterations must be between 1 and 1000."
}

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class ApulupieDialogueProbe {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hWnd);

    public static IntPtr FindLargestVisibleWindow(uint processId) {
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
        return best;
    }
}
"@

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

function Wait-WindowSize {
    param(
        [System.Diagnostics.Process]$Process,
        [IntPtr]$Window,
        [int]$Width,
        [int]$Height,
        [int]$TimeoutMilliseconds = 5000
    )
    $deadline = [DateTime]::UtcNow.AddMilliseconds($TimeoutMilliseconds)
    $actualWidth = -1
    $actualHeight = -1
    do {
        $Process.Refresh()
        Assert-True (-not $Process.HasExited) "Host exited during dialogue stress."
        Assert-True $Process.Responding "Host stopped responding during dialogue stress."
        $rect = New-Object ApulupieDialogueProbe+RECT
        if ([ApulupieDialogueProbe]::GetWindowRect($Window, [ref]$rect)) {
            $actualWidth = $rect.Right - $rect.Left
            $actualHeight = $rect.Bottom - $rect.Top
            $dpi = [ApulupieDialogueProbe]::GetDpiForWindow($Window)
            if ($dpi -eq 0) { $dpi = 96 }
            $scale = $dpi / 96.0
            $matchesLogical = [Math]::Abs($actualWidth - $Width) -le 3 -and
                [Math]::Abs($actualHeight - $Height) -le 3
            $matchesPhysical = [Math]::Abs($actualWidth - ($Width * $scale)) -le 5 -and
                [Math]::Abs($actualHeight - ($Height * $scale)) -le 5
            if ($matchesLogical -or $matchesPhysical) {
                return
            }
        }
        Start-Sleep -Milliseconds 20
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for ${Width}x${Height} dialogue surface; last observed ${actualWidth}x${actualHeight}."
}

function Wait-AutomationElement {
    param(
        [System.Diagnostics.Process]$Process,
        [string]$Name,
        [int]$TimeoutMilliseconds = 15000
    )
    $deadline = [DateTime]::UtcNow.AddMilliseconds($TimeoutMilliseconds)
    $condition = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::NameProperty,
        $Name
    )
    do {
        $Process.Refresh()
        Assert-True (-not $Process.HasExited) "Host exited while waiting for automation element: $Name"
        $currentWindow = [ApulupieDialogueProbe]::FindLargestVisibleWindow([uint32]$Process.Id)
        if ($currentWindow -ne [IntPtr]::Zero) {
            try {
                $root = [System.Windows.Automation.AutomationElement]::FromHandle($currentWindow)
                if ($null -ne $root) {
                    $element = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
                    if ($null -ne $element) { return $element }
                }
            }
            catch [System.Windows.Automation.ElementNotAvailableException] {
                # WebView2 can replace its first HWND during cold start. Retry against
                # the process' current largest visible window instead of failing on a
                # stale automation root.
            }
        }
        Start-Sleep -Milliseconds 20
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for automation element: $Name"
}

function Invoke-AutomationElement {
    param([System.Windows.Automation.AutomationElement]$Element, [string]$Name)
    $pattern = $null
    Assert-True ($Element.TryGetCurrentPattern(
        [System.Windows.Automation.InvokePattern]::Pattern,
        [ref]$pattern
    )) "Automation element does not support InvokePattern: $Name"
    ([System.Windows.Automation.InvokePattern]$pattern).Invoke()
}

$process = $null
try {
    $process = Start-Process -FilePath $Executable -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds(20)
    $window = [IntPtr]::Zero
    do {
        $process.Refresh()
        Assert-True (-not $process.HasExited) "Host exited before its pet surface appeared."
        $window = [ApulupieDialogueProbe]::FindLargestVisibleWindow([uint32]$process.Id)
        if ($window -ne [IntPtr]::Zero) {
            $candidate = New-Object ApulupieDialogueProbe+RECT
            if ([ApulupieDialogueProbe]::GetWindowRect($window, [ref]$candidate)) {
                $area = [Math]::Max(0, $candidate.Right - $candidate.Left) *
                    [Math]::Max(0, $candidate.Bottom - $candidate.Top)
                if ($area -ge 10000) { break }
            }
            $window = [IntPtr]::Zero
        }
        Start-Sleep -Milliseconds 50
    } while ([DateTime]::UtcNow -lt $deadline)
    Assert-True ($window -ne [IntPtr]::Zero) "Host never exposed a visible pet surface."
    Wait-WindowSize -Process $process -Window $window -Width 260 -Height 300

    for ($index = 1; $index -le $Iterations; $index++) {
        $pet = Wait-AutomationElement -Process $process -Name "蕾缪乐桌宠。点击打开或收起对话。"
        Invoke-AutomationElement -Element $pet -Name "pet"
        Wait-WindowSize -Process $process -Window $window -Width 560 -Height 340

        $close = Wait-AutomationElement -Process $process -Name "收起对话"
        Invoke-AutomationElement -Element $close -Name "close dialogue"
        Wait-WindowSize -Process $process -Window $window -Width 260 -Height 300
        if ($index % 20 -eq 0 -or $index -eq $Iterations) {
            Write-Host "Dialogue stress progress: $index/$Iterations"
        }
    }

    $process.Refresh()
    Assert-True $process.Responding "Host is unresponsive after $Iterations dialogue cycles."
    $newHangEvents = @(Get-WinEvent -FilterHashtable @{ LogName = "Application"; StartTime = $startedAt } -ErrorAction SilentlyContinue |
        Where-Object { $_.Id -in @(1001, 1002) -and $_.Message -match "apulupie-desktop-host" })
    Assert-True ($newHangEvents.Count -eq 0) "Windows recorded $($newHangEvents.Count) new Apulupie hang/error event(s)."

    [pscustomobject]@{
        Ok = $true
        ProcessId = $process.Id
        Iterations = $Iterations
        Responding = $process.Responding
        NewHangEvents = $newHangEvents.Count
    } | ConvertTo-Json
}
finally {
    if ($process -and -not $process.HasExited) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
}
