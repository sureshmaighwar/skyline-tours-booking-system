#requires -Version 5.1
<#
 Stayline scheduled tasks — alternative to Celery Beat on Windows.
  Runs manage.py sync_booking_com and sync_cardlock_mdb on an interval.

  Run PowerShell as Administrator, then:
    cd "E:\path\to\skyline_booking\scripts\windows"
    Set-ExecutionPolicy -Scope Process Bypass
    .\create_scheduled_tasks.ps1

  Or pass paths explicitly:
    .\create_scheduled_tasks.ps1 -BookingBatch "D:\repo\skyline_booking\scripts\windows\run_booking_com_ingest.bat"
#>
param(
    [string] $TaskFolder = "Stayline",
    [string] $BookingBatch = "",
    [string] $CardlockBatch = ""
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
if (-not $BookingBatch) {
    $BookingBatch = Join-Path $here "run_booking_com_ingest.bat"
}
if (-not $CardlockBatch) {
    $CardlockBatch = Join-Path $here "run_cardlock_mdb_sync.bat"
}

foreach ($p in @($BookingBatch, $CardlockBatch)) {
    if (-not (Test-Path -LiteralPath $p)) {
        throw "Batch file not found: $p"
    }
}
$BookingBatch = (Resolve-Path -LiteralPath $BookingBatch).Path
$CardlockBatch = (Resolve-Path -LiteralPath $CardlockBatch).Path

# schtasks: /TR must be one executable; cmd /c runs the .bat with quoted path
$bookingTr = "cmd.exe /c `"$BookingBatch`""
$cardlockTr = "cmd.exe /c `"$CardlockBatch`""

$bookingName = "$TaskFolder\BookingComMdbIngest"
$cardlockName = "$TaskFolder\CardLockMdbSync"

Write-Host "Creating tasks (elevated shell required)..." -ForegroundColor Cyan
Write-Host "  Booking.com ingest (every 5 min): $bookingName"
Write-Host "  CardLock MDB sync (every 2 min):  $cardlockName"

& schtasks /Create /TN $bookingName /TR $bookingTr /SC MINUTE /MO 5 /RL LIMITED /F
if ($LASTEXITCODE -ne 0) { throw "schtasks failed for Booking.com (run as Administrator?)" }

& schtasks /Create /TN $cardlockName /TR $cardlockTr /SC MINUTE /MO 2 /RL LIMITED /F
if ($LASTEXITCODE -ne 0) { throw "schtasks failed for CardLock (run as Administrator?)" }

Write-Host ""
Write-Host "Done. Open Task Scheduler (taskschd.msc) -> Task Scheduler Library -> $TaskFolder" -ForegroundColor Green
Write-Host "Set BOOKING_COM_STATE_JSON_PATH and (for MDB) CARDLOCK_DATABASE_PATH in skyline_booking\.env" -ForegroundColor Yellow
Write-Host ""
Write-Host "Remove tasks: schtasks /Delete /TN `"$bookingName`" /F"
Write-Host "             schtasks /Delete /TN `"$cardlockName`" /F"
