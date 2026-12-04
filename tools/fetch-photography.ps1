<#
Downloads the real-estate photography used by the public site.

Images come from Unsplash's image CDN (imgix), which serves resized, cropped
and recompressed derivatives on the fly. Requesting the exact pixel size we
render at keeps the payload small — a 1200x800 JPEG at q=72 is roughly 120 KB
instead of the ~4 MB of the original upload.

Run from the repo root:
    powershell -ExecutionPolicy Bypass -File tools/fetch-photography.ps1

Files land in apps/web/public/images/ and are committed as ordinary static
assets, so the site never depends on a third-party host at runtime.
#>
param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$webPublic = Join-Path $root 'apps\web\public\images'

# ---------------------------------------------------------------- catalogue --
# id            unsplash photo id                target folder   width height
#
# The photographs are matched to the kind of listing they illustrate: land
# listings get fields and crop rows, the warehouse gets a racking floor,
# shops and offices get commercial interiors. A photograph that shows the
# wrong subject — a toy house, a book, a staircase — is worse than no
# photograph at all, because it makes the whole page look unfinished.
$photos = @(
    @{ Id = '1576941089067-2de3c901e126'; File = 'property-01'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1600596542815-ffad4c1539a9'; File = 'property-02'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1497366811353-6870744d04b2'; File = 'property-03'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1600607687939-ce8a6c25118c'; File = 'property-04'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1600566753086-00f18fb6b3ea'; File = 'property-05'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1570129477492-45c003edd2be'; File = 'property-06'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1512917774080-9991f1c4c750'; File = 'property-07'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1605276374104-dee2a0ed3cd6'; File = 'property-08'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1580587771525-78b9dba3b914'; File = 'property-09'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1583608205776-bfd35f0d9f83'; File = 'property-10'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1493809842364-78817add7ffb'; File = 'property-11'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1560448204-e02f11c3d0e2'; File = 'property-12'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1502672260266-1c1ef2d93688'; File = 'property-13'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1522708323590-d24dbb6b0267'; File = 'property-14'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1507089947368-19c1da9775ae'; File = 'property-15'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1600047509807-ba8f99d2cdde'; File = 'property-16'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1613977257363-707ba9348227'; File = 'property-17'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1600210492486-724fe5c67fb0'; File = 'property-18'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1565793298595-6a879b1d9492'; File = 'property-19'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1615529182904-14819c35db37'; File = 'property-20'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1625246333195-78d9c38ad449'; File = 'property-21'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1500382017468-9049fed747ef'; File = 'property-22'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1605276374104-dee2a0ed3cd6'; File = 'property-23'; Folder = 'properties'; W = 1600; H = 1067 },
    @{ Id = '1586528116311-ad8dd3c8310d'; File = 'property-24'; Folder = 'properties'; W = 1600; H = 1067 },

    @{ Id = '1600585154340-be6161a56a0c'; File = 'hero-01'; Folder = 'hero'; W = 2000; H = 1250 },
    @{ Id = '1512917774080-9991f1c4c750'; File = 'hero-02'; Folder = 'hero'; W = 2000; H = 1250 },
    @{ Id = '1570129477492-45c003edd2be'; File = 'hero-03'; Folder = 'hero'; W = 2000; H = 1250 },

    @{ Id = '1570129477492-45c003edd2be'; File = 'location-01'; Folder = 'locations'; W = 900; H = 700 },
    @{ Id = '1580587771525-78b9dba3b914'; File = 'location-02'; Folder = 'locations'; W = 900; H = 700 },
    @{ Id = '1605276374104-dee2a0ed3cd6'; File = 'location-03'; Folder = 'locations'; W = 900; H = 700 },
    @{ Id = '1449844908441-8829872d2607'; File = 'location-04'; Folder = 'locations'; W = 900; H = 700 },
    @{ Id = '1568605114967-8130f3a36994'; File = 'location-05'; Folder = 'locations'; W = 900; H = 700 },
    @{ Id = '1523217582562-09d0def993a6'; File = 'location-06'; Folder = 'locations'; W = 900; H = 700 },

    @{ Id = '1518780664697-55e3ad937233'; File = 'category-01'; Folder = 'categories'; W = 800; H = 600 },
    @{ Id = '1522708323590-d24dbb6b0267'; File = 'category-02'; Folder = 'categories'; W = 800; H = 600 },
    @{ Id = '1605276374104-dee2a0ed3cd6'; File = 'category-03'; Folder = 'categories'; W = 800; H = 600 },
    @{ Id = '1470071459604-3b5ec3a7fe05'; File = 'category-04'; Folder = 'categories'; W = 800; H = 600 },

    @{ Id = '1600585154340-be6161a56a0c'; File = 'agency-01'; Folder = 'agencies'; W = 1200; H = 800 },
    @{ Id = '1564013799919-ab600027ffc6'; File = 'agency-02'; Folder = 'agencies'; W = 1200; H = 800 },
    @{ Id = '1600566753086-00f18fb6b3ea'; File = 'agency-03'; Folder = 'agencies'; W = 1200; H = 800 },
    @{ Id = '1522708323590-d24dbb6b0267'; File = 'agency-04'; Folder = 'agencies'; W = 1200; H = 800 }
)

# ------------------------------------------------------------------ helpers --
function Get-Target {
    param($Photo)
    $folder = Join-Path $webPublic $Photo.Folder
    if (-not (Test-Path $folder)) {
        New-Item -ItemType Directory -Path $folder -Force | Out-Null
    }
    return (Join-Path $folder ($Photo.File + '.jpg'))
}

function Get-Url {
    param($Photo)
    return "https://images.unsplash.com/photo-$($Photo.Id)?w=$($Photo.W)&h=$($Photo.H)&fit=crop&crop=entropy&q=72&fm=jpg&auto=format"
}

$ok = 0
$failed = @()

foreach ($photo in $photos) {
    $target = Get-Target $photo

    if ((Test-Path $target) -and -not $Force) {
        Write-Host ("skip   {0}" -f $photo.File)
        $ok++
        continue
    }

    $url = Get-Url $photo
    $downloaded = $false

    # Three attempts: the CDN occasionally drops a connection on this network.
    for ($attempt = 1; $attempt -le 3 -and -not $downloaded; $attempt++) {
        try {
            Invoke-WebRequest -Uri $url -OutFile $target -TimeoutSec 60 -UseBasicParsing
            $downloaded = $true
        }
        catch {
            if (Test-Path $target) { Remove-Item $target -Force }
            Start-Sleep -Seconds (2 * $attempt)
        }
    }

    if ($downloaded) {
        $bytes = (Get-Item $target).Length
        Write-Host ("ok     {0,-16} {1,8:N0} bytes" -f $photo.File, $bytes)
        $ok++
    }
    else {
        Write-Host ("FAILED {0}" -f $photo.File) -ForegroundColor Red
        $failed += $photo.File
    }
}

Write-Host ''
Write-Host ("Downloaded {0}/{1} images." -f $ok, $photos.Count)
if ($failed.Count -gt 0) {
    Write-Host ("Failed: {0}" -f ($failed -join ', ')) -ForegroundColor Yellow
    exit 1
}
