#!/usr/bin/env bash
# ==============================================================================
# Production Database Disaster Recovery / Restore Script for Jira Clone
# Usage:
#   ./scripts/restore_prod.sh                            # Restores latest_prod_backup.sql.gz
#   ./scripts/restore_prod.sh backups/db_prod_XXXX.sql.gz # Restores specific backup
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEFAULT_BACKUP="${PROJECT_ROOT}/backups/latest_prod_backup.sql.gz"
BACKUP_FILE="${1:-$DEFAULT_BACKUP}"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file '$BACKUP_FILE' does not exist."
    exit 1
fi

echo "=================================================================="
echo "⚠️  WARNING: You are about to restore the PRODUCTION database!"
echo "Target file: $BACKUP_FILE"
echo "This will OVERWRITE the current active database."
echo "=================================================================="
read -p "Are you sure you want to proceed? (yes/no): " -r CONFIRM
if [ "$CONFIRM" != "yes" ]; then
    echo "Restore aborted by user."
    exit 0
fi

if [ -f "${PROJECT_ROOT}/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    source "${PROJECT_ROOT}/.env"
    set +a
fi

DB_USER="${POSTGRES_USER:-jira_prod_user}"
DB_NAME="${POSTGRES_DB:-jira_clone_prod}"

echo "==> Restoring database ${DB_NAME} from ${BACKUP_FILE} ..."
gunzip -c "$BACKUP_FILE" | docker compose -f "${PROJECT_ROOT}/docker-compose.prod.yml" exec -T postgres \
    psql -U "${DB_USER}" -d "${DB_NAME}"

echo "==> Database restored successfully!"
