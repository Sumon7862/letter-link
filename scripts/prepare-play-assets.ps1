# Generate Play-ready Android icons, splash, and store feature graphic from the logo.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$logoPath = Join-Path $root 'assets\images\letter-link-logo.jpg'
if (-not (Test-Path $logoPath)) { throw "Logo not found: $logoPath" }

$res = Join-Path $root 'android\app\src\main\res'
$playDir = Join-Path $root 'play-store\assets'
New-Item -ItemType Directory -Force -Path $playDir | Out-Null

function New-Bitmap([int]$w, [int]$h, [System.Drawing.Color]$fill) {
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear($fill)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    return @{ Bmp = $bmp; G = $g }
}

function Save-Png($bmp, $path) {
    $dir = Split-Path $path -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

$brand = [System.Drawing.Color]::FromArgb(255, 47, 123, 255) # #2F7BFF — logo blue
$logo = [System.Drawing.Image]::FromFile((Resolve-Path $logoPath))

function Draw-CenteredLogo($g, $canvasW, $canvasH, $padRatio) {
    $pad = [Math]::Floor([Math]::Min($canvasW, $canvasH) * $padRatio)
    $box = [Math]::Min($canvasW, $canvasH) - (2 * $pad)
    $dx = [Math]::Floor(($canvasW - $box) / 2)
    $dy = [Math]::Floor(($canvasH - $box) / 2)
    $g.DrawImage($logo, $dx, $dy, $box, $box)
}

# Adaptive / legacy launcher sizes
$launcher = @{
    'mipmap-mdpi'    = 48
    'mipmap-hdpi'    = 72
    'mipmap-xhdpi'   = 96
    'mipmap-xxhdpi'  = 144
    'mipmap-xxxhdpi' = 192
}
$foreground = @{
    'mipmap-mdpi'    = 108
    'mipmap-hdpi'    = 162
    'mipmap-xhdpi'   = 216
    'mipmap-xxhdpi'  = 324
    'mipmap-xxxhdpi' = 432
}

foreach ($folder in $launcher.Keys) {
    $size = $launcher[$folder]
    $pack = New-Bitmap $size $size $brand
    Draw-CenteredLogo $pack.G $size $size 0.12
    Save-Png $pack.Bmp (Join-Path $res "$folder\ic_launcher.png")
    Save-Png $pack.Bmp (Join-Path $res "$folder\ic_launcher_round.png")
    $pack.G.Dispose(); $pack.Bmp.Dispose()

    $fs = $foreground[$folder]
    $fg = New-Bitmap $fs $fs ([System.Drawing.Color]::Transparent)
    # Adaptive safe zone ~66%: keep logo inside inset
    Draw-CenteredLogo $fg.G $fs $fs 0.18
    Save-Png $fg.Bmp (Join-Path $res "$folder\ic_launcher_foreground.png")
    $fg.G.Dispose(); $fg.Bmp.Dispose()
}

# Drawable foreground for adaptive XML + PNG app icon
$app = New-Bitmap 512 512 $brand
Draw-CenteredLogo $app.G 512 512 0.1
Save-Png $app.Bmp (Join-Path $res 'drawable\app_icon.png')
Save-Png $app.Bmp (Join-Path $res 'drawable\ic_launcher_foreground.png')
$app.G.Dispose(); $app.Bmp.Dispose()

# Native splash layers (portrait + default)
$splashSizes = @(
    @{ Path = 'drawable\splash.png'; W = 480; H = 800 },
    @{ Path = 'drawable-port-mdpi\splash.png'; W = 320; H = 480 },
    @{ Path = 'drawable-port-hdpi\splash.png'; W = 480; H = 800 },
    @{ Path = 'drawable-port-xhdpi\splash.png'; W = 720; H = 1280 },
    @{ Path = 'drawable-port-xxhdpi\splash.png'; W = 1080; H = 1920 },
    @{ Path = 'drawable-port-xxxhdpi\splash.png'; W = 1440; H = 2560 },
    @{ Path = 'drawable-land-mdpi\splash.png'; W = 480; H = 320 },
    @{ Path = 'drawable-land-hdpi\splash.png'; W = 800; H = 480 },
    @{ Path = 'drawable-land-xhdpi\splash.png'; W = 1280; H = 720 },
    @{ Path = 'drawable-land-xxhdpi\splash.png'; W = 1920; H = 1080 },
    @{ Path = 'drawable-land-xxxhdpi\splash.png'; W = 2560; H = 1440 }
)
foreach ($s in $splashSizes) {
    $pack = New-Bitmap $s.W $s.H $brand
    Draw-CenteredLogo $pack.G $s.W $s.H 0.28
    Save-Png $pack.Bmp (Join-Path $res $s.Path)
    $pack.G.Dispose(); $pack.Bmp.Dispose()
}

# Play Console graphics
$hi = New-Bitmap 512 512 $brand
Draw-CenteredLogo $hi.G 512 512 0.08
Save-Png $hi.Bmp (Join-Path $playDir 'icon-512.png')
$hi.G.Dispose(); $hi.Bmp.Dispose()

$feat = New-Bitmap 1024 500 $brand
Draw-CenteredLogo $feat.G 1024 500 0.22
$font = New-Object System.Drawing.Font 'Arial', 42, ([System.Drawing.FontStyle]::Bold)
$brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 36, 53, 40))
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$feat.G.DrawString('Letter Link', $font, $brush, (New-Object System.Drawing.RectangleF 0, 390, 1024, 70), $sf)
Save-Png $feat.Bmp (Join-Path $playDir 'feature-graphic-1024x500.png')
$feat.G.Dispose(); $feat.Bmp.Dispose()
$font.Dispose(); $brush.Dispose()

$logo.Dispose()
Write-Host "Play assets written to android/app/src/main/res and play-store/assets"

# Prefer PNG app icon; remove legacy JPG duplicate if present
if (Test-Path (Join-Path $res 'drawable\app_icon.jpg')) { Remove-Item -Force (Join-Path $res 'drawable\app_icon.jpg') }

