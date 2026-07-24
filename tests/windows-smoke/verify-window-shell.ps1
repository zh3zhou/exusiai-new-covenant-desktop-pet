param(
    [string]$Executable = ""
)

$ErrorActionPreference = "Stop"

if (-not $Executable) {
    $Executable = Join-Path $PSScriptRoot "..\..\apps\desktop\src-tauri\target\release\apulupie-desktop-host.exe"
}
$Executable = [System.IO.Path]::GetFullPath($Executable)
if (-not (Test-Path -LiteralPath $Executable -PathType Leaf)) {
    throw "Desktop executable not found: $Executable. Run pnpm build:windows first."
}

$tauriConfigPath = Join-Path $PSScriptRoot "..\..\apps\desktop\src-tauri\tauri.conf.json"
$tauriConfig = Get-Content -Raw -LiteralPath $tauriConfigPath | ConvertFrom-Json
$mainWindowConfig = $tauriConfig.app.windows | Where-Object label -eq "main" | Select-Object -First 1
if (-not $mainWindowConfig) { throw "Main Tauri window configuration is missing." }

Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class ApulupieWindowProbe {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);

    [DllImport("user32.dll")]
    public static extern uint GetDpiForWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr hWnd, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

    public static IntPtr FindLargestVisibleWindow(uint processId) {
        IntPtr best = IntPtr.Zero;
        long bestArea = 0;
        EnumWindows((hWnd, _) => {
            uint owner;
            GetWindowThreadProcessId(hWnd, out owner);
            RECT rect;
            if (owner == processId && IsWindowVisible(hWnd) && GetWindowRect(hWnd, out rect)) {
                long width = Math.Max(0, rect.Right - rect.Left);
                long height = Math.Max(0, rect.Bottom - rect.Top);
                long area = width * height;
                if (area > bestArea) {
                    best = hWnd;
                    bestArea = area;
                }
            }
            return true;
        }, IntPtr.Zero);
        return best;
    }
}
"@

function Wait-ForWindow {
    param(
        [System.Diagnostics.Process]$Process,
        [bool]$Visible,
        [IntPtr]$KnownHandle = [IntPtr]::Zero,
        [int]$MinimumVisibleArea = 10000,
        [int]$TimeoutSeconds = 15
    )

    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        if ($Process.HasExited) {
            throw "Desktop process exited before its window reached the expected state."
        }
        $Process.Refresh()
        $handle = if ($KnownHandle -ne [IntPtr]::Zero) {
            $KnownHandle
        } else {
            [ApulupieWindowProbe]::FindLargestVisibleWindow([uint32]$Process.Id)
        }
        if ($handle -ne [IntPtr]::Zero) {
            $isVisible = [ApulupieWindowProbe]::IsWindowVisible($handle)
            $largeEnough = $true
            if ($Visible) {
                $candidateRect = New-Object ApulupieWindowProbe+RECT
                $largeEnough = [ApulupieWindowProbe]::GetWindowRect($handle, [ref]$candidateRect) -and
                    (($candidateRect.Right - $candidateRect.Left) * ($candidateRect.Bottom - $candidateRect.Top) -ge $MinimumVisibleArea)
            }
            if ($isVisible -eq $Visible -and $largeEnough) {
                return $handle
            }
        }
        Start-Sleep -Milliseconds 100
    } while ([DateTime]::UtcNow -lt $deadline)

    throw "Timed out waiting for desktop window visibility=$Visible."
}

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

$first = $null
$second = $null
try {
    $first = Start-Process -FilePath $Executable -PassThru
    $window = Wait-ForWindow -Process $first -Visible $true
    Start-Sleep -Milliseconds 3000

    $rect = New-Object ApulupieWindowProbe+RECT
    Assert-True ([ApulupieWindowProbe]::GetWindowRect($window, [ref]$rect)) "GetWindowRect failed."
    $dpi = [ApulupieWindowProbe]::GetDpiForWindow($window)
    if ($dpi -eq 0) { $dpi = 96 }
    # Tauri/WebView2 reports the configured outer dimensions directly for this DPI-aware window.
    # Keep DPI in the evidence, but assert the actual native contract instead of double-scaling it.
    $expectedWidth = 260
    $expectedHeight = 300
    $actualWidth = $rect.Right - $rect.Left
    $actualHeight = $rect.Bottom - $rect.Top
    Assert-True ([Math]::Abs($actualWidth - $expectedWidth) -le 3) "Unexpected compact width: $actualWidth (expected $expectedWidth; window DPI=$dpi)."
    Assert-True ([Math]::Abs($actualHeight - $expectedHeight) -le 3) "Unexpected compact height: $actualHeight (expected $expectedHeight; window DPI=$dpi)."

    $style = [ApulupieWindowProbe]::GetWindowLongPtr($window, -16).ToInt64()
    $exStyle = [ApulupieWindowProbe]::GetWindowLongPtr($window, -20).ToInt64()
    $wsCaption = 0x00C00000L
    $wsExTopmost = 0x00000008L
    $wsExToolWindow = 0x00000080L
    Assert-True ($mainWindowConfig.decorations -eq $false) "The main window must disable decorations."
    Assert-True ($mainWindowConfig.transparent -eq $true) "The main window must remain transparent."
    Assert-True ($mainWindowConfig.shadow -eq $false) "The main window must disable its native shadow."
    Assert-True ($mainWindowConfig.skipTaskbar -eq $true) "The main window must remain out of the taskbar."
    Assert-True ([ApulupieWindowProbe]::GetForegroundWindow() -ne $window) "The pet stole keyboard focus during startup."

    $codexChildren = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$($first.Id)" | Where-Object Name -eq "codex.exe")
    Assert-True ($codexChildren.Count -eq 0) "Codex started before an explicit dialogue or reconnect request."

    Assert-True ([ApulupieWindowProbe]::PostMessage($window, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)) "Could not send a close request."
    $null = Wait-ForWindow -Process $first -Visible $false -KnownHandle $window
    Assert-True (-not $first.HasExited) "Close request exited the process instead of hiding it to the tray."
    Start-Sleep -Milliseconds 1000

    $second = Start-Process -FilePath $Executable -PassThru
    Assert-True ($second.WaitForExit(20000)) "Second instance did not exit after handing off to the existing app."
    Assert-True (-not $first.HasExited) "Existing instance exited during single-instance handoff."
    $restoredWindow = Wait-ForWindow -Process $first -Visible $true
    Assert-True ($restoredWindow -eq $window) "Single-instance handoff created a different top-level window."

    [pscustomobject]@{
        Ok = $true
        ProcessId = $first.Id
        Width = $actualWidth
        Height = $actualHeight
        Dpi = $dpi
        FramelessConfig = $true
        CaptionStyleBitsPresent = (($style -band $wsCaption) -ne 0)
        SkipTaskbarConfig = $true
        ToolWindowStyleBitsPresent = (($exStyle -band $wsExToolWindow) -ne 0)
        Topmost = (($exStyle -band $wsExTopmost) -ne 0)
        StartupFocusStolen = $false
        CodexStartedOnLaunch = $false
        CloseToTray = $true
        SingleInstance = $true
    } | ConvertTo-Json
}
finally {
    if ($second -and -not $second.HasExited) {
        Stop-Process -Id $second.Id -Force -ErrorAction SilentlyContinue
    }
    if ($first -and -not $first.HasExited) {
        Stop-Process -Id $first.Id -Force -ErrorAction SilentlyContinue
    }
}
