# Auto restore script for PostgreSQL in Docker
param(
    [string]$File = "backups\latest_backup.sql"
)

$resolvedPath = Join-Path $PSScriptRoot $File
if (!(Test-Path $resolvedPath)) {
    Write-Host "Error: Backup file not found at: $resolvedPath" -ForegroundColor Red
    Write-Host "Usage: .\restore_db.ps1 -File backups\jira_db_YYYYMMDD_HHMMSS.sql" -ForegroundColor Yellow
    exit 1
}

Write-Host "Restoring PostgreSQL database from: $resolvedPath ..." -ForegroundColor Cyan

Get-Content $resolvedPath | docker compose exec -i postgres psql -U jira_user -d jira_clone

Write-Host "Success! Database has been restored from backup." -ForegroundColor Green
