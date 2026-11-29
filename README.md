# Jira Clone Enterprise — Docker & Database Management Guide

A complete operational guide for building, running, backing up, and restoring data for the **Jira Clone Enterprise Project Management System**.

---

## 📑 Table of Contents
1. [Which File Do I Use? (Complete File Map)](#1-which-file-do-i-use-complete-file-map)
2. [README.md vs. DEPLOYMENT.md — What's the Difference?](#2-readmemd-vs-deploymentmd--whats-the-difference)
3. [System Architecture Overview](#3-system-architecture-overview)
4. [How to Build & Run with Docker](#4-how-to-build--run-with-docker)
5. [When to Build vs When NOT to Build](#5-when-to-build-vs-when-not-to-build)
6. [How to Safely Stop Containers (Never Lose Data)](#6-how-to-safely-stop-containers-never-lose-data)
7. [How to Backup the Database](#7-how-to-backup-the-database)
8. [How to Restore the Database](#8-how-to-restore-the-database)
9. [Production Deployment & Storage Management (Prevent Disk Full)](#9-production-deployment--storage-management-prevent-disk-full)
10. [Daily Workflow Summary (Cheat Sheet)](#10-daily-workflow-summary-cheat-sheet)
11. [Troubleshooting & FAQ](#11-troubleshooting--faq)

---

## 1. Which File Do I Use? (Complete File Map)

To avoid any confusion, here is the exact purpose, environment, and usage for every management file in this repository:

| File Name | Environment | Platform | What It Does & When to Use It | Exact Command |
| :--- | :--- | :--- | :--- | :--- |
| **`docker-compose.yml`** | **Development** | Windows / Mac / Linux | Launches the 6 local dev containers with live Hot-Reloading and automatic migrations. Used every day for local coding. | `docker compose up -d` |
| **`docker-compose.prod.yml`** | **Production** | Linux Server / VPS | Orchestrates production containers with Daphne ASGI, static Nginx proxy, and automated log capping. | `docker compose -f docker-compose.prod.yml up -d --build` |
| **`backup_db.ps1`** | **Development** | Windows (PowerShell) | 1-Click local database backup. Exports the PostgreSQL database to a timestamped file in `backups/`. | `.\backup_db.ps1` |
| **`restore_db.ps1`** | **Development** | Windows (PowerShell) | 1-Click local database restore. Restores `backups/latest_backup.sql` back into PostgreSQL. | `.\restore_db.ps1` |
| **`scripts/deploy.sh`** | **Production** | Linux Server (Bash) | Automated 1-Click production deploy: pulls latest git code, builds images, restarts containers, and purges dangling images to save disk space. | `./scripts/deploy.sh` |
| **`scripts/backup_prod.sh`** | **Production** | Linux Server (Bash) | Automated production backup script. Exports database, compresses with `gzip`, and auto-purges backups older than 30 days. Used in Linux crontab. | `./scripts/backup_prod.sh` |
| **`scripts/restore_prod.sh`** | **Production** | Linux Server (Bash) | Production disaster recovery script. Prompts for confirmation before unzipping and restoring a backup. | `./scripts/restore_prod.sh` |
| **`.env.example`** | **Development** | All Platforms | Template containing default local development environment variables (ports, secret keys, db credentials). Copy to `.env`. | `cp .env.example .env` |
| **`.env.production.example`** | **Production** | Linux Server | Template containing production environment variables (strict CORS, production secrets, strong db passwords). Copy to `.env`. | `cp .env.production.example .env` |
| **`frontend/default.conf`** | **Production** | Linux Container | Production Nginx reverse proxy configuration. Routes `/` to React SPA, `/api/` to Django, `/ws/` to Daphne WebSockets, and `/static/` to Django admin assets. | Auto-loaded by Nginx container |
| **`README.md`** | **All** | Markdown Reader | **The Everyday Developer & Operations Manual.** Contains day-to-day commands, development cheat sheets, file guides, and backup instructions. | Open in IDE / GitHub |
| **`TEST_GUIDE.md`** | **Testing / QA** | Markdown Reader | **The End-to-End Functional Test Guide.** 12-step chronological manual for verifying multi-tenancy, RBAC, boards, sprints, and disaster recovery. | Open in IDE / GitHub |
| **`DEPLOYMENT.md`** | **Production** | Markdown Reader | **The Enterprise Server Ops Manual.** Contains server sizing, domain DNS setup, SSL/TLS Let's Encrypt certificates, security hardening, and Linux service runbooks. | Open in IDE / GitHub |

---

## 2. README.md vs. DEPLOYMENT.md — What's the Difference?

Both files are located in your project root, but they serve two distinct needs:

```mermaid
flowchart LR
    Repo["Jira Clone Repository"] --> Readme["README.md<br/><b>(Everyday Developer & Setup Guide)</b><br/>• Local dev instructions<br/>• When to build vs not build<br/>• Windows backup/restore scripts<br/>• Quick command cheat sheet"]
    Repo --> Deploy["DEPLOYMENT.md<br/><b>(Enterprise Server Ops Manual)</b><br/>• Production server sizing (RAM/CPU)<br/>• Custom domain & SSL/TLS (HTTPS)<br/>• Linux crontab setup<br/>• Production security checklists"]
```

* **Use [README.md](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/README.md) when:**
  * You are working on your local machine (Windows / Mac).
  * You want to start, stop, or build the Docker project.
  * You want to create or restore a local database backup (`.\backup_db.ps1`).
  * You want to know which command to run for everyday tasks.

* **Use [DEPLOYMENT.md](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/DEPLOYMENT.md) when:**
  * You are setting up a real cloud server (AWS EC2, DigitalOcean, Ubuntu VPS).
  * You are configuring your live public domain name (e.g. `jira.yourcompany.com`).
  * You are installing SSL/TLS certificates (HTTPS) via Certbot or Cloudflare.
  * You are hardening server security (HSTS headers, firewall rules, non-root system users).

---

## 3. System Architecture Overview

When you start the system with Docker Compose, 6 interconnected containers are launched:

| Container | Image / Tech | Port | Role & Purpose | Data Volume |
| :--- | :--- | :--- | :--- | :--- |
| **`jira_postgres`** | PostgreSQL 16 | `5432` | Relational database (stores users, projects, issues, comments, sprints) | `postgres_data` |
| **`jira_redis`** | Redis 7 | `6379` | In-memory message broker & cache for Celery and WebSocket channels | `redis_data` |
| **`jira_backend`** | Python 3.13 / Django REST | `8000` | REST API, Business logic, multi-tenancy, authentication | `./backend` (bind mount) + `backend_media` |
| **`jira_celery_worker`**| Celery | — | Asynchronous task processor (emails, notifications, background sync) | `./backend` (bind mount) |
| **`jira_celery_beat`**  | Celery Beat | — | Periodic cron task scheduler (sprint digest, SLA monitors) | `./backend` (bind mount) |
| **`jira_frontend`** | React 18 / Vite / TS | `5173` | User interface (Kanban, Backlog, Teams, Projects, Analytics) | `./frontend` (bind mount) |

---

## 4. How to Build & Run with Docker

### First Time Setup / Initial Build
To build the Docker images and start all 6 services in the background:
```powershell
docker compose up -d --build
```

### Checking Container Health
To confirm that all 6 services are up and healthy:
```powershell
docker compose ps
```
You should see all containers listed with state `Up` or `Up (healthy)`.

### Accessing the Application
* **Frontend Web App:** [http://localhost:5173](http://localhost:5173)
* **Backend REST API:** [http://localhost:8000/api/v1/](http://localhost:8000/api/v1/)
* **API Documentation (Swagger):** [http://localhost:8000/api/docs/](http://localhost:8000/api/docs/)

---

## 5. When to Build vs When NOT to Build

One of the biggest causes of confusion in Docker is rebuilding unnecessarily.

### ❌ You DO NOT need `--build` for regular code changes:
In `docker-compose.yml`, both `./backend` and `./frontend` are mounted into the containers:
```yaml
volumes:
  - ./backend:/app
```
* Whenever you edit a Python file (`.py`), Django's hot-reload server detects the change **immediately**.
* Whenever you edit a React/TypeScript file (`.tsx`, `.ts`, `.css`), Vite Hot-Module Replacement (HMR) updates your browser **instantly**.
* **Daily startup command:**
  ```powershell
  docker compose up -d
  ```
  *(Starts in 2 seconds without rebuilding!)*

### ✅ You ONLY need `--build` when:
1. You installed a new Python dependency in `backend/requirements.txt`.
2. You installed a new npm package in `frontend/package.json`.
3. You modified a `Dockerfile`.
```powershell
docker compose up -d --build
```

---

## 6. How to Safely Stop Containers (Never Lose Data)

Docker stores all your PostgreSQL data inside a named volume called `postgres_data`.

### ✅ Safe Stop Commands (Keeps Data Intact):
```powershell
# Option A: Pause containers (fastest to resume)
docker compose stop

# Option B: Stop and remove container processes (volumes remain safe!)
docker compose down
```

### 🚨 DANGER: What Destroys Your Data?
* **NEVER run:**
  ```powershell
  docker compose down -v    # ❌ -v deletes all volumes including your database!
  ```
* **NEVER click:** "Delete Volumes" or "Prune Volumes" in Docker Desktop unless you have taken a backup first.

---

## 7. How to Backup the Database

Always create a backup before upgrading packages, changing major database schemas, or clearing Docker volumes.

### Method 1: Using the 1-Click PowerShell Script (Recommended)
Run from the root of the project:
```powershell
.\backup_db.ps1
```
**What this script does:**
1. Connects to the running `jira_postgres` container.
2. Uses `pg_dump` to export a clean SQL snapshot of the entire database.
3. Automatically creates a `backups/` directory (ignored by git).
4. Saves a timestamped file: `backups/jira_db_YYYYMMDD_HHMMSS.sql`.
5. Updates a copy at `backups/latest_backup.sql`.

### Method 2: Manual Raw Command
```powershell
docker compose exec -T postgres pg_dump -U jira_user jira_clone | Out-File -FilePath backups/my_backup.sql -Encoding utf8
```

---

## 8. How to Restore the Database

If your database volume was accidentally cleared or you want to roll back to an earlier state:

### Method 1: Using the 1-Click Restore Script (Recommended)
To restore from the most recent backup (`backups/latest_backup.sql`):
```powershell
.\restore_db.ps1
```

To restore from a specific older backup:
```powershell
.\restore_db.ps1 -File backups\jira_db_20261124_104500.sql
```

### Method 2: Manual Raw Command
```powershell
Get-Content backups\latest_backup.sql | docker compose exec -i postgres psql -U jira_user -d jira_clone
```

### Verification After Restoring:
1. Open [http://localhost:5173](http://localhost:5173).
2. Sign in with your account credentials.
3. Your organizations, projects, teams, sprints, and issues will all be immediately available.

---

## 9. Production Deployment & Storage Management (Prevent Disk Full)

In production, you run:
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

### ⚠️ Why does server storage decrease with each build?
Every time you build a new image, Docker retains the previous image as an untagged **"dangling image"** (`<none>:<none>`). Over 10–20 deployments, these old layers and BuildKit caches can silently consume **10GB–30GB of disk space**.

### ✅ The 4 Solutions to Manage Production Storage:

#### 1. Automated Deployment Script (Recommended)
Use [scripts/deploy.sh](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/scripts/deploy.sh) on your production server:
```bash
./scripts/deploy.sh
```
* Pulls new code (`git pull`)
* Builds updated production containers with zero downtime
* Immediately runs `docker image prune -f` to delete replaced images
* Trims build cache while keeping recent layers (`docker builder prune -f --keep-storage 2GB`)

#### 2. Manual On-Demand Disk Cleanup
To reclaim disk space immediately after any manual build:
```bash
# Deletes old untagged/dangling images
docker image prune -f

# Trims old BuildKit cache layers
docker builder prune -f --keep-storage 2GB

# Checks how much disk space Docker is currently using
docker system df
```

#### 3. Automatic Container Log Rotation
In [docker-compose.prod.yml](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/docker-compose.prod.yml), automatic log capping is enabled for all services:
```yaml
x-logging: &default-logging
  driver: "json-file"
  options:
    max-size: "10m"
    max-file: "3"
```
* Caps each container's log at 10MB across 3 files (max 30MB per container).
* Prevents logs in `/var/lib/docker/containers/` from ever filling up your disk.

#### 4. Weekly Maintenance Cron Job
On your Linux production server, schedule an automated weekly cleanup via `crontab -e`:
```cron
# Runs every Sunday at 3:00 AM to clean dead containers, dangling images, and build cache
0 3 * * 0 docker system prune -f >> /var/log/docker_prune.log 2>&1
```
> [!CAUTION]
> **Production Rule:** Never pass the `--volumes` flag to `docker system prune` in production. 
> `docker system prune -f` safely removes dead containers, dangling images, and build cache while leaving your database volume (`postgres_prod_data`) completely safe.

---

## 10. Daily Workflow Summary (Cheat Sheet)

| What you want to do | Exact Command to Run |
| :--- | :--- |
| **Start your work for the day** | `docker compose up -d` |
| **Stop your work for the day** | `docker compose stop` *(or `docker compose down`)* |
| **Save a database backup** | `.\backup_db.ps1` |
| **Restore previous backup** | `.\restore_db.ps1` |
| **Rebuild after adding packages** | `docker compose up -d --build` |
| **Deploy to Production & Clean Disk** | `./scripts/deploy.sh` |
| **Clean dangling Docker images** | `docker image prune -f` |
| **Check Docker disk usage** | `docker system df` |
| **View live backend logs** | `docker compose logs -f backend` |
| **View live frontend logs** | `docker compose logs -f frontend` |
| **Apply new database migrations** | `docker compose exec backend python manage.py migrate` |
| **Create a Superuser in terminal** | `docker compose exec backend python manage.py createsuperuser` |

---

## 11. Troubleshooting & FAQ

### Q1: Why did my database reset to blank?
**Answer:** In your Docker logs, if you see:
```text
✔ Volume jiraproject_postgres_data Created
```
That means Docker created a fresh empty volume because the previous one was deleted (e.g. via `docker compose down -v` or Docker Desktop "Delete volume"). 
**Solution:** Simply run `.\restore_db.ps1` to reload your data.

### Q2: Why is the backend saying `relation does not exist` or tables missing?
**Answer:** The database was cleared and migrations haven't run on the fresh database yet.
**Solution:** Run migrations:
```powershell
docker compose exec backend python manage.py migrate
```
*(Note: [docker-compose.yml](file:///c:/Users/JOJO/OneDrive%20-%20Dee%20and%20Lee%20Ltd/Desktop/jira%20project/docker-compose.yml) has already been updated to run `migrate` automatically whenever the backend starts).*

### Q3: My code changes are not showing up in the browser!
**Answer:** 
1. Check that the container is running: `docker compose ps`
2. Hard refresh your browser with `Ctrl + F5` (clears browser cache).
3. If you changed dependencies in `package.json` or `requirements.txt`, run `docker compose up -d --build`.
