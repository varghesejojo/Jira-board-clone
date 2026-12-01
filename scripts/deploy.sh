#!/usr/bin/env bash
# ==============================================================================
# Production deploy script (run on the server, usually via GitHub Actions)
# Usage: ./scripts/deploy.sh
# Expects: repo checked out on branch `prod`, with a local `.env` file present.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "==> [$(date)] Starting Production Deployment..."

cd "$PROJECT_ROOT"

if [[ ! -f .env ]]; then
  echo "ERROR: .env missing in $PROJECT_ROOT"
  echo "Copy .env.production.example to .env and fill secrets before deploying."
  exit 1
fi

# Ensure we are on prod and up to date (safe if Actions already pulled)
echo "==> Ensuring branch prod is up to date..."
git fetch origin
git checkout prod
git pull --ff-only origin prod

echo "==> Building and starting production containers..."
docker compose -f docker-compose.prod.yml --env-file .env up -d --build --remove-orphans

echo "==> Cleaning dangling images..."
docker image prune -f

echo "==> Trimming Docker build cache (keeping up to 2GB)..."
docker builder prune -f --keep-storage 2GB || true

echo "==> Container status:"
docker compose -f docker-compose.prod.yml ps

echo "==> [$(date)] Deployment finished."
