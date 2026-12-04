<#
.SYNOPSIS
    Captures the public WEB INFO-NET website at mobile, tablet and desktop widths.

.DESCRIPTION
    Uses headless Chrome and the repository's capture-frame.html harness. The
    harness renders the app inside an iframe of an exact width, which gives a
    true viewport even though Chrome enforces a minimum window width on
    Windows.

    The raw captures are trimmed back to the viewport by tools/crop-captures.py.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File tools/capture-public-site.ps1
    powershell -ExecutionPolicy Bypass -File tools/capture-public-site.ps1 -Base http://localhost:3100
#>
param(
    [string]$Base = 'http://localhost:3000',
    [string]$OutDir = 'docs/screenshots/public',
    [switch]$MobileOnly,
    [switch]$DesktopOnly
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$out = Join-Path $root $OutDir
$manifestPath = Join-Path $root '.tmp\public-capture-manifest.json'

if (-not (Test-Path $chrome)) {
    throw "Chrome not found at $chrome"
}

if (-not (Test-Path $out)) {
    New-Item -ItemType Directory -Path $out -Force | Out-Null
}
if (-not (Test-Path (Split-Path $manifestPath))) {
    New-Item -ItemType Directory -Path (Split-Path $manifestPath) -Force | Out-Null
}

'[]' | Set-Content -Path $manifestPath -Encoding UTF8
[System.IO.File]::WriteAllText($manifestPath, '[]', (New-Object System.Text.UTF8Encoding($false)))

# Chrome enforces a minimum window width; the pad gives it room to open.
$pad = 60

# The public pages under test.
$listing = '/listings/3-bedroom-house-for-rent-ntinda-kampala'
$agency = '/agencies/beinom-properties'
$agent = '/agents/natasha-namujjo'

$pages = @(
    @{ Name = 'home'; Path = '/' },
    @{ Name = 'listings'; Path = '/listings' },
    @{ Name = 'listing-detail'; Path = $listing },
    @{ Name = 'agencies'; Path = '/agencies' },
    @{ Name = 'agency-profile'; Path = $agency },
    @{ Name = 'agent-profile'; Path = $agent },
    @{ Name = 'about'; Path = '/about' },
    @{ Name = 'contact'; Path = '/contact' },
    @{ Name = 'login'; Path = '/login' },
    @{ Name = 'register'; Path = '/register' },
    @{ Name = 'viewing-pass'; Path = '/viewing-pass' },
    @{ Name = 'support'; Path = '/support' }
)

$viewports = @()
if (-not $MobileOnly) { $viewports += @{ Label = 'desktop'; Width = 1440; Height = 900 } }
if (-not $MobileOnly -and -not $DesktopOnly) { $viewports += @{ Label = 'tablet'; Width = 834; Height = 1112 } }
if (-not $DesktopOnly) { $viewports += @{ Label = 'mobile'; Width = 390; Height = 844 } }

function Invoke-Capture {
    param($Name, $Width, $Height, $Path)

    $file = Join-Path $out "$Name.png"
    $profile = Join-Path $root ".tmp\chrome-public-$Name"

    # A fresh profile per capture: a shared profile leaves a singleton lock
    # behind after an interrupted run and the next Chrome start blocks.
    if (Test-Path $profile) {
        Remove-Item $profile -Recurse -Force -ErrorAction SilentlyContinue
    }

    $encoded = [System.Uri]::EscapeDataString($Path)
    $target = "$Base/__qa/capture-frame.html?url=$encoded&w=$Width&h=$Height"

    $arguments = @(
        '--headless=new'
        '--disable-gpu'
        '--no-sandbox'
        '--hide-scrollbars'
        '--force-device-scale-factor=1'
        "--user-data-dir=$profile"
        '--virtual-time-budget=10000'
        "--window-size=$($Width + $pad),$($Height + $pad)"
        "--screenshot=$file"
        $target
    )

    # Chrome writes its progress to stderr. Start-Process keeps that away from
    # PowerShell's error stream, which would otherwise abort the run.
    $stderr = Join-Path $root ".tmp\chrome-$Name.err"
    Start-Process -FilePath $chrome -ArgumentList $arguments -Wait -NoNewWindow `
        -RedirectStandardError $stderr -RedirectStandardOutput "$stderr.out" | Out-Null

    if (Test-Path $profile) {
        Remove-Item $profile -Recurse -Force -ErrorAction SilentlyContinue
    }

    if ((Test-Path $file) -and (Get-Item $file).Length -gt 0) {
        Write-Host ("OK   {0}.png  ({1}x{2})" -f $Name, $Width, $Height)
        return $true
    }

    Write-Host ("FAIL {0}.png" -f $Name) -ForegroundColor Red
    return $false
}

$manifest = @()

foreach ($viewport in $viewports) {
    foreach ($page in $pages) {
        $name = '{0}-{1}' -f $page.Name, $viewport.Label

        if (Invoke-Capture -Name $name -Width $viewport.Width -Height $viewport.Height -Path $page.Path) {
            $manifest += @{ name = $name; width = $viewport.Width; height = $viewport.Height }
        }
    }
}

# Written without a byte-order mark so the crop script can read it directly.
$json = $manifest | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
Write-Host ("Captured {0} screenshots into {1}" -f $manifest.Count, $OutDir)
