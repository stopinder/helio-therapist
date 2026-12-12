[CmdletBinding()]
param([switch]$PrepareOnly)
$ErrorActionPreference = 'Stop'
$manifest = Join-Path $PSScriptRoot 'stripe-app.json'
$app = Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json
$expected = @('charge_read', 'balance_read', 'invoice_read', 'payout_read')
if (($app.stripe_api_access_type -ne 'oauth') -or
    (Compare-Object $expected @($app.permissions.permission)) -or $app.connect_permissions) {
    throw 'Unexpected Stripe permissions. Review the manifest.'
}
$bundle = Join-Path ([System.IO.Path]::GetTempPath()) ('Helios-' + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $bundle | Out-Null
Copy-Item -LiteralPath $manifest -Destination $bundle
Add-Type -AssemblyName System.Drawing
$source = [System.Drawing.Image]::FromFile((Resolve-Path (Join-Path $PSScriptRoot '../public/brand/helios-mark.png')).Path)
try {
    $icon = [System.Drawing.Bitmap]::new($source, 300, 300)
    try { $icon.Save((Join-Path $bundle 'icon.png'), [System.Drawing.Imaging.ImageFormat]::Png) }
    finally { $icon.Dispose() }
} finally { $source.Dispose() }
Write-Host "Prepared $bundle"
if ($PrepareOnly) { return }
if (-not (Get-Command stripe -ErrorAction SilentlyContinue)) {
    throw 'Install the Stripe CLI from https://docs.stripe.com/cli/install and reopen PowerShell.'
}
Push-Location $bundle
try {
    stripe login
    if ($LASTEXITCODE -ne 0) { throw 'Stripe login failed.' }
    stripe apps --help | Out-Null
    if ($LASTEXITCODE -ne 0) {
        stripe plugin install apps
        if ($LASTEXITCODE -ne 0) { throw 'Stripe Apps plugin installation failed.' }
    }
    stripe apps upload
    if ($LASTEXITCODE -ne 0) { throw 'Upload failed. Check the Stripe CLI output.' }
    Write-Host 'Open https://dashboard.stripe.com/apps/created and select Helios for external testing.'
} finally { Pop-Location }
