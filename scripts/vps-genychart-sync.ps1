<#
.SYNOPSIS
  Sincroniza los archivos CSV generados por GenyLab en NinjaTrader 8 directo hacia Geny Lab / Ingresarios Database,
  sin pasar por Google Drive ni Apps Script.

.DESCRIPTION
  Pensado para ejecutarse en el VPS Windows de NinjaTrader 8 mediante el Programador de Tareas
  (Task Scheduler) cada 1 minuto en horario de mercado.
  Envia cada CSV diario de Radar por separado para mantenerse debajo del limite de 4.5 MB de Vercel.
#>

param(
  [string]$Endpoint = "https://genyproapp.ingresarios.ai/api/genychart/ingest",
  [string]$IngestSecret = $env:GENYCHART_INGEST_SECRET,
  [string]$DataDir = "C:\Users\Administrator\Documents\NinjaTrader 8\GenyChart_Data",
  [int]$RecentDays = 2
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ([string]::IsNullOrWhiteSpace($IngestSecret)) {
  Write-Error "Falta -IngestSecret (o variable de entorno GENYCHART_INGEST_SECRET). Generala en /admin/integraciones#genychart."
  exit 1
}

function Read-SharedTextFile([string]$Path) {
  $fs = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
  $sr = New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8)
  try {
    return $sr.ReadToEnd()
  } finally {
    $sr.Dispose()
    $fs.Dispose()
  }
}

$marketDir = Join-Path $DataDir "MarketData"
$pocDir    = Join-Path $DataDir "POCs"

# Si tu indicador guarda directo en DataDir en lugar de subcarpetas, hacemos fallback automatico
if (-not (Test-Path $marketDir)) { $marketDir = $DataDir }
if (-not (Test-Path $pocDir))    { $pocDir    = $DataDir }

$radarCsvs = @(Get-ChildItem -Path $marketDir -Filter "GenyLab_Radar_*.csv" -File -ErrorAction SilentlyContinue |
  Sort-Object Name |
  Select-Object -Last $RecentDays)

if ($radarCsvs.Count -eq 0) {
  Write-Host "[GenyChart Sync] No se encontraron archivos GenyLab_Radar_*.csv en $marketDir"
  exit 0
}

$pocCsvs = @(Get-ChildItem -Path $pocDir -Filter "GenyLab_POC_Changes_*.csv" -File -ErrorAction SilentlyContinue |
  Sort-Object Name |
  Select-Object -Last 2)

$pocPayload = @()
foreach ($f in $pocCsvs) {
  $pocPayload += @{
    name    = $f.Name
    content = (Read-SharedTextFile $f.FullName)
  }
}

$headers = @{
  "Authorization" = "Bearer $IngestSecret"
  "Content-Type"  = "application/json; charset=utf-8"
}

foreach ($rf in $radarCsvs) {
  $body = @{
    radarFiles = @(@{
      name    = $rf.Name
      content = (Read-SharedTextFile $rf.FullName)
    })
    pocFiles   = @($pocPayload)
  } | ConvertTo-Json -Depth 5 -Compress

  $response = Invoke-RestMethod -Uri $Endpoint -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 30
  Write-Host ("[GenyChart Sync] {0} -> OK (dias={1}, barras={2}, total={3})" -f $rf.Name, $response.daysUpserted, $response.barsProcessed, $response.totalBars)
}
