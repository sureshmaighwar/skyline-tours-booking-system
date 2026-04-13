# Stayline — Windows backup before migration (prompt_01)
# Requires: PostgreSQL bin on PATH (pg_dump.exe)
#
# Usage (PowerShell, from any directory):
#   cd skyline_booking\backend\scripts
#   .\backup_old_database.ps1
#
# Optional env:
#   $env:PGPASSWORD = "secret"
#   $env:BACKUP_DIR = "D:\secure\stayline-backups"

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..\..")).Path
$BackupDir = if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { Join-Path $RepoRoot "backups" }

$Date = Get-Date -Format "yyyyMMdd_HHmmss"
$dbName = if ($env:DB_NAME) { $env:DB_NAME } else { "skyline_booking" }
$dbUser = if ($env:DB_USER) { $env:DB_USER } else { "postgres" }
$dumpName = "backup_$Date.dump"
$outFile = Join-Path $BackupDir $dumpName

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

Write-Host "==================================================================="
Write-Host "Stayline pre-migration backup"
Write-Host "Database : $dbName"
Write-Host "Role     : $dbUser"
Write-Host "Output   : $outFile"
Write-Host "==================================================================="
Write-Host "DO NOT DELETE this file until migration is verified."
Write-Host ""

& pg_dump -U $dbUser -d $dbName -F c -f $outFile

Write-Host ""
Write-Host "Backup created: $outFile"
Write-Host "Optional CSV export:"
Write-Host "  cd <repo root>; mkdir backups -Force"
Write-Host "  psql -U $dbUser -d $dbName -f `"$ScriptDir\export_old_data.sql`""
Write-Host "==================================================================="
