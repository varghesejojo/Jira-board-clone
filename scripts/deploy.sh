#!/usr/bin/env bash
# ==============================================================================
# Production Zero-Downtime Deployment & Storage Management Script
# Usage: ./scripts/deploy.sh
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "==> [$(date)] Starting Production Deployment..."

cd "$PROJECT_ROOT"

# 1. Pull latest code from Git
echo "==> Pulling latest changes from git repository..."
git pull --ff-only

# 2. Build updated images and restart services
echo "==> Building and starting updated containers..."
docker compose -f docker-compose.prod.yml up -d --build --remove-orphans

# 3. Clean up dangling images (unnamed old images replaced by the build)
echo "==> Cleaning up dangling images..."
docker image prune -f

# 4. Clean up old build cache (prevents Docker BuildKit from consuming disk)
echo "==> Trimming Docker build cache (keeping up to 2GB)..."
docker builder prune -f --keep-storage 2GB || true

echo "==> [$(date)] Deployment finished! Storage has been cleanly optimized."
