# Creates a local Play upload keystore + android/keystore.properties (gitignored).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$android = Join-Path $root 'android'
$keystore = Join-Path $android 'letter-link-upload.jks'
$props = Join-Path $android 'keystore.properties'
$keytool = (Get-Command keytool -ErrorAction Stop).Source

if (Test-Path $keystore) {
    Write-Host "Keystore already exists: $keystore"
    Write-Host "Delete it first only if you intentionally want a NEW upload key."
    if (-not (Test-Path $props)) {
        Write-Host "Missing keystore.properties — recreate it manually from the example."
    }
    exit 0
}

# Random strong passwords for this machine; printed once — store in a password manager.
function New-Secret([int]$len = 24) {
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^*-_=+'
    -join (1..$len | ForEach-Object { $chars[(Get-Random -Maximum $chars.Length)] })
}

$storePass = New-Secret 28
$keyPass = $storePass
$alias = 'letterlink'

& $keytool -genkeypair `
    -alias $alias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -keystore $keystore `
    -storepass $storePass `
    -keypass $keyPass `
    -dname 'CN=Letter Link, OU=Mobile, O=Letter Link, L=Dhaka, ST=Dhaka, C=BD'

@"
storeFile=letter-link-upload.jks
storePassword=$storePass
keyAlias=$alias
keyPassword=$keyPass
"@ | Set-Content -Path $props -Encoding ASCII

Write-Host ""
Write-Host "Created:"
Write-Host "  $keystore"
Write-Host "  $props"
Write-Host ""
Write-Host "BACK THESE UP OFFLINE. If you lose the upload key, Play updates get painful."
Write-Host "Do NOT commit .jks or keystore.properties."
