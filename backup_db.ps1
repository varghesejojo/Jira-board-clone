# Auto backup script for PostgreSQL in Docker
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $PSScriptRoot "backups"
if (!(Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir | Out-Null
}

$targetFile = Join-Path $backupDir "jira_db_$timestamp.sql"
Write-Host "Backing up PostgreSQL database to $targetFile ..." -ForegroundColor Cyan

docker compose exec -T postgres pg_dump -U jira_user jira_clone | Out-File -FilePath $targetFile -Encoding utf8

$latestFile = Join-Path $backupDir "latest_backup.sql"
Copy-Item $targetFile $latestFile -Force

Write-Host "Success! Database backup saved to:" -ForegroundColor Green
Write-Host "  -> $targetFile" -ForegroundColor Yellow
Write-Host "  -> $latestFile" -ForegroundColor Yellow
