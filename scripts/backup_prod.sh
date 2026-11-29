#!/usr/bin/env bash
# ==============================================================================
# Production Database & Media Backup Script for Jira Clone
# Usage: ./scripts/backup_prod.sh
# Can be scheduled via crontab:
# 0 2 * * * /path/to/jira-clone/scripts/backup_prod.sh >> /var/log/jira_backup.log 2>&1
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="${PROJECT_ROOT}/backups"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"

mkdir -p "$BACKUP_DIR"

echo "==> [$(date)] Starting Production Backup..."

# 1. Source production environment variables if .env exists
if [ -f "${PROJECT_ROOT}/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    source "${PROJECT_ROOT}/.env"
    set +a
fi

DB_USER="${POSTGRES_USER:-jira_prod_user}"
DB_NAME="${POSTGRES_DB:-jira_clone_prod}"
DB_BACKUP_FILE="${BACKUP_DIR}/db_prod_${TIMESTAMP}.sql.gz"
LATEST_DB_FILE="${BACKUP_DIR}/latest_prod_backup.sql.gz"

# 2. Export and compress PostgreSQL Database
echo "==> Exporting PostgreSQL database: ${DB_NAME} ..."
docker compose -f "${PROJECT_ROOT}/docker-compose.prod.yml" exec -T postgres \
    pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip -9 > "${DB_BACKUP_FILE}"

cp -f "${DB_BACKUP_FILE}" "${LATEST_DB_FILE}"
echo "==> Database backup saved: ${DB_BACKUP_FILE}"

# 3. Retention policy: Automatically delete database backups older than 30 days
find "${BACKUP_DIR}" -type f -name "db_prod_*.sql.gz" -mtime +30 -delete

echo "==> [$(date)] Production Backup Completed Successfully!"
