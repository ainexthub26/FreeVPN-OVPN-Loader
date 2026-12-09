# Packs release/win-unpacked into the portable release zip:
#   FreeVPN-OVPN-Loader-<version>-win-x64.zip  ->  "FreeVPN - OVPN Loader/..." + INSTALL.txt, LICENSE.txt, NOTICE.md
# Zip entries use '/' separators so the archive extracts correctly everywhere.
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [Parameter(Mandatory = $true)][string]$OpenVpnVersion
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Root     = Split-Path $PSScriptRoot -Parent
$Unpacked = Join-Path $Root 'release\win-unpacked'
$Name     = 'FreeVPN - OVPN Loader'
$Stage    = Join-Path $Root 'release\stage'
$D        = Join-Path $Stage $Name
$Out      = Join-Path $Root "release\FreeVPN-OVPN-Loader-$Version-win-x64.zip"

foreach ($f in "$Name.exe", 'resources\app.asar') {
  if (-not (Test-Path (Join-Path $Unpacked $f))) { throw "Missing in build output: $f" }
}
$msi = Get-ChildItem (Join-Path $Unpacked 'resources\openvpn-msi') -Filter 'OpenVPN-*-amd64.msi' -ErrorAction SilentlyContinue
if (-not $msi) { throw 'The bundled OpenVPN MSI is missing from resources\openvpn-msi' }

if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Path $D | Out-Null
Copy-Item (Join-Path $Unpacked '*') $D -Recurse
$install = (Get-Content (Join-Path $PSScriptRoot 'INSTALL.txt') -Raw).Replace('{VERSION}', $Version).Replace('{OPENVPN}', $OpenVpnVersion)
[IO.File]::WriteAllText((Join-Path $D 'INSTALL.txt'), $install)
Copy-Item (Join-Path $Root 'LICENSE') (Join-Path $D 'LICENSE.txt')
Copy-Item (Join-Path $Root 'NOTICE.md') (Join-Path $D 'NOTICE.md')

if (Test-Path $Out) { Remove-Item $Out -Force }
$zip = [IO.Compression.ZipFile]::Open($Out, [IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem $D -Recurse -File | ForEach-Object {
    $rel = $Name + '/' + $_.FullName.Substring($D.Length + 1).Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [IO.Compression.CompressionLevel]::Optimal)
  }
} finally { $zip.Dispose() }
Remove-Item $Stage -Recurse -Force

$hash = (Get-FileHash $Out -Algorithm SHA256).Hash.ToLower()
$mb = [math]::Round((Get-Item $Out).Length / 1MB, 1)
Write-Host "Built $Out ($mb MB)"
Write-Host "SHA256 $hash"
if ($env:GITHUB_OUTPUT) {
  "zip=$Out" | Out-File -FilePath $env:GITHUB_OUTPUT -Append -Encoding utf8
  "sha256=$hash" | Out-File -FilePath $env:GITHUB_OUTPUT -Append -Encoding utf8
}
