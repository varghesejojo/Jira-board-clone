# Enterprise Production Deployment & Operations Guide

This guide provides end-to-end instructions for deploying, operating, securing, and scaling the **Jira Clone Enterprise Project Management System** on live cloud servers (AWS, DigitalOcean, Ubuntu VPS).

> [!NOTE]
> **Looking for local development, Windows PowerShell scripts, or daily cheat sheets?**
> See [README.md](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/README.md) for local Docker setup (`docker-compose.yml`), daily coding commands, and Windows database backup/restore scripts (`backup_db.ps1`).

---

## 1. System Architecture

```mermaid
flowchart TD
    Client["Client Browsers / Mobile"] -->|"HTTPS:443 / WSS:443"| Nginx["Nginx Reverse Proxy & Static Host"]
    
    subgraph Frontend Container
        Nginx -->|"Static SPA Files"| Dist["React SPA Bundle (/dist)"]
    end
    
    subgraph Backend Services
        Nginx -->|"REST /api/*"| Daphne["Daphne ASGI Server (Port 8000)"]
        Nginx -->|"WebSockets /ws/*"| Daphne
        Daphne -->|"Django ORM"| Postgres[("PostgreSQL 16")]
        Daphne -->|"PubSub / Channel Layer"| Redis[("Redis 7")]
        
        CeleryWorker["Celery Worker (4 Concurrency)"] -->|"Consume Tasks"| Redis
        CeleryWorker -->|"Read/Write"| Postgres
        
        CeleryBeat["Celery Beat Scheduler"] -->|"Enqueue Periodic Tasks"| Redis
    end
    
    subgraph Persistent Storage Volumes
        Postgres --- VolPG[("postgres_prod_data")]
        Redis --- VolRedis[("redis_prod_data")]
        Daphne --- VolMedia[("backend_prod_media")]
        Nginx --- VolMedia
    end
```

---

## 2. Server Prerequisites

| Component | Minimum Requirements | Recommended Production |
| :--- | :--- | :--- |
| **Operating System** | Ubuntu 22.04 LTS / Debian 12 / RHEL 9 | Ubuntu 24.04 LTS / Amazon Linux 2023 |
| **CPU** | 2 vCPUs | 4+ vCPUs |
| **RAM** | 4 GB | 8 GB - 16 GB |
| **Disk Space** | 25 GB SSD | 100+ GB NVMe SSD |
| **Software** | Docker Engine 24.0+, Docker Compose v2.20+ | Docker Engine 27+, Docker Compose v2.29+ |

---

## 3. Production Quickstart (Docker Compose)

### Step 1: Clone Repository
```bash
git clone <your-private-repository-url> jira-clone
cd jira-clone
```

### Step 2: Configure Environment Variables
Create your production `.env` file from the provided template:
```bash
cp .env.production.example .env
```

Edit `.env` and configure strong secret keys:
```env
DEBUG=False
SECRET_KEY=c3f7b2e8d9a1048576f3b2e8d9a1048576f3b2e8d9a1048576f3b2e8d9a10485
ALLOWED_HOSTS=jira.yourcompany.com,127.0.0.1,localhost,backend,frontend
CORS_ALLOWED_ORIGINS=https://jira.yourcompany.com

POSTGRES_DB=jira_clone_prod
POSTGRES_USER=jira_prod_admin
POSTGRES_PASSWORD=MyUltraSecureDatabasePassword2026!

REDIS_PASSWORD=MyUltraSecureRedisAuthToken2026!
```

### Step 3: Build & Launch Containers
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

### Step 4: Verify Container Health
```bash
docker compose -f docker-compose.prod.yml ps
```
All services (`jira_prod_postgres`, `jira_prod_redis`, `jira_prod_backend`, `jira_prod_celery_worker`, `jira_prod_celery_beat`, `jira_prod_frontend`) should report status `Up (healthy)`.

### Step 5: Create Initial Super Admin User
```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```
Follow the interactive prompt to enter username, email, and password.

---

## 4. Domain & SSL/TLS Configuration (HTTPS)

For production deployment with a custom domain (e.g. `jira.yourcompany.com`), use **Let's Encrypt Certbot** or an external reverse proxy (Cloudflare, AWS ALB, Traefik).

### Option A: Certbot on Host Nginx
If running Certbot on the host machine:
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d jira.yourcompany.com
```

### Option B: Cloudflare SSL Termination
1. Point your DNS `A` record `jira.yourcompany.com` to your server's public IP address with Cloudflare Proxy enabled (**Orange Cloud**).
2. Set Cloudflare SSL/TLS mode to **Full (Strict)**.
3. Your application is immediately accessible via secure HTTPS and WebSockets.

---

## 5. Operations & Maintenance Runbooks

### 1. Database Migrations
Database migrations are automatically applied on container startup via `entrypoint.sh`. To run them manually without downtime:
```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py migrate --noinput
```

### 2. Automated Daily Database Backups
Create a backup script at `/opt/scripts/backup_jira.sh`:
```bash
#!/usr/bin/env bash
set -e

BACKUP_DIR="/var/backups/jira"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
mkdir -p "$BACKUP_DIR"

echo "==> Backing up PostgreSQL database..."
docker compose -f /path/to/jira-clone/docker-compose.prod.yml exec -T postgres \
  pg_dump -U jira_prod_admin jira_clone_prod | gzip > "$BACKUP_DIR/db_$TIMESTAMP.sql.gz"

echo "==> Backing up user media attachments..."
tar -czf "$BACKUP_DIR/media_$TIMESTAMP.tar.gz" -C /var/lib/docker/volumes/jira_backend_prod_media/_data .

# Retain backups for 30 days
find "$BACKUP_DIR" -type f -name "*.gz" -mtime +30 -delete

echo "==> Backup completed: $BACKUP_DIR/db_$TIMESTAMP.sql.gz"
```
Schedule via `crontab -e`:
```cron
0 2 * * * /opt/scripts/backup_jira.sh >> /var/log/jira_backup.log 2>&1
```

### 3. Database Disaster Recovery / Restore
To restore a database dump:
```bash
gunzip < /var/backups/jira/db_20261117_020000.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U jira_prod_admin -d jira_clone_prod
```

### 4. Viewing Real-time Application Logs
```bash
# Backend ASGI server logs
docker compose -f docker-compose.prod.yml logs -f backend --tail=100

# Celery worker background job logs
docker compose -f docker-compose.prod.yml logs -f celery_worker --tail=100

# Nginx web traffic and proxy logs
docker compose -f docker-compose.prod.yml logs -f frontend --tail=100
```

### 5. Disk Space & Storage Management (Preventing Disk Full)
Every rebuild creates dangling images and caches. Manage storage effortlessly with:

```bash
# Automatic Zero-Downtime Deployment with instant cleanup:
./scripts/deploy.sh

# Or manual on-demand cleanup:
docker image prune -f
docker builder prune -f --keep-storage 2GB

# Weekly maintenance cron job (add to crontab):
0 3 * * 0 docker system prune -f >> /var/log/docker_prune.log 2>&1
```
> [!IMPORTANT]
> Never pass `--volumes` to `docker system prune` in production. Standard `docker system prune -f` only cleans unused images, build caches, and dead containers, keeping `postgres_prod_data` safe.

---

## 6. Security Hardening Checklist

- [x] **Non-Root Execution**: Backend runs under unprivileged system user `appuser` (UID 1000).
- [x] **Rate Limiting**: Throttling configured on all API endpoints (`AnonRateThrottle`, `UserRateThrottle`).
- [x] **Multi-Tenant Isolation**: Queryset isolation strictly enforced on every database query.
- [x] **File Upload Restrictions**: 25MB max size limit and executable extension blocking (`.exe`, `.sh`, `.bat`, `.php`, etc.).
- [x] **Security Headers**: HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.
- [x] **JWT Token Rotation**: Automatic token blacklisting upon logout and rotation on refresh.
