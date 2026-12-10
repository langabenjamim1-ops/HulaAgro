param(
  [Parameter(Mandatory=$true)]
  [string]$ProjectRoot
)
$ErrorActionPreference = "Stop"
$sourceRoot = $PSScriptRoot
$files = @(
  "components/dashboard/dashboard-client.tsx",
  "components/dashboard/ambience-live-panel.tsx",
  "components/sidebar/sidebar.tsx",
  "app/globals.css"
)
if (-not (Test-Path (Join-Path $ProjectRoot "package.json"))) {
  throw "package.json não encontrado. Indica a raiz correcta do projecto Hula Agro."
}
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupRoot = Join-Path $ProjectRoot ".dashboard-v2-backup\$stamp"
foreach ($relative in $files) {
  $src = Join-Path $sourceRoot $relative
  $dst = Join-Path $ProjectRoot $relative
  if (-not (Test-Path $src)) { throw "Ficheiro do pacote em falta: $relative" }
  $dstDir = Split-Path $dst -Parent
  New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
  if (Test-Path $dst) {
    $backup = Join-Path $backupRoot $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $backup -Parent) | Out-Null
    Copy-Item $dst $backup -Force
  }
  Copy-Item $src $dst -Force
  Write-Host "Aplicado: $relative" -ForegroundColor Green
}
Write-Host "Backup dos ficheiros anteriores: $backupRoot" -ForegroundColor Cyan
Write-Host "Agora executa: npm run build" -ForegroundColor Yellow
