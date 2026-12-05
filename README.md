# Jira Clone Enterprise

Jira-style multi-tenant project management: organizations, projects, issues, Kanban/Scrum boards, sprints, notifications, and analytics.

## Feature list (implemented)

- Auth: register, login, logout, JWT refresh/blacklist, profile, change password, **forgot/reset password**
- Organizations: create, switch tenant, invite, direct-approve provision, member roles
- Teams and project memberships (`PROJECT_MANAGER`, `DEVELOPER`, `TESTER`, `VIEWER`)
- Projects: create/edit/archive/star, unique keys, Scrum/Kanban/General
- Issues: epic/story/task/bug/sub-task, priority, status, assignee, labels (JSON), due dates, estimates
- Comments (add/edit/delete own), worklogs, history, attachments UI, issue links UI
- Boards with @dnd-kit, WIP limits, backlog + sprint start/complete
- Epics roadmap, calendar, dashboard KPIs, burndown/velocity/workload reports
- In-app notifications + WebSocket channel
- Docker Compose local + production stacks

**Planned (not built):** saved filters, workflow transition rules, rich-text editor, dark-mode toggle, email digests as primary channel, Playwright E2E.

## Quick start (local)

```powershell
cd Jira-board-clone
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

| Service | URL |
| :--- | :--- |
| Frontend | http://localhost:5173 |
| API | http://localhost:8000/api/v1/ |
| Swagger | http://localhost:8000/api/docs/swagger/ |
| Dummy email inbox (Mailpit) | http://localhost:8025 |

Daily start/stop (no rebuild):

```powershell
docker compose up -d
docker compose stop
```

Rebuild only after dependency or Dockerfile changes: `docker compose up -d --build`.

## Environment variables

See [`.env.example`](.env.example) and the full table in [DEPLOYMENT.md](DEPLOYMENT.md). Minimum local:

- `SECRET_KEY`, `POSTGRES_*`, `REDIS_URL`, `CELERY_BROKER_URL`
- `VITE_API_BASE_URL=http://localhost:8000/api/v1`
- `VITE_WS_BASE_URL=ws://localhost:8000/ws`
- `FRONTEND_URL=http://localhost:5173` (password-reset links)

## Tests

```powershell
docker compose exec -T backend python manage.py test apps --verbosity=1
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run build
```

Last verified: **28** backend OK, **3** frontend OK, production build OK.

## Docs map

| File | Purpose |
| :--- | :--- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack, schema, API, permissions |
| [TEST_GUIDE.md](TEST_GUIDE.md) | Automated commands + manual checklist |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Env vars, staging/prod, security, troubleshooting |

## Backup / restore

### Local (Windows)

```powershell
.\backup_db.ps1
.\restore_db.ps1
```

### Production server (daily backup)

Scripts on the VPS (`/opt/jira-clone`):

| Script | Purpose |
| :--- | :--- |
| `scripts/backup_prod.sh` | Dump Postgres DB into `backups/` (gzip) |
| `scripts/restore_prod.sh` | Restore from latest or a chosen backup file |

**Enable daily backup** (keeps ~30 days of DB dumps on the server):

```bash
cd /opt/jira-clone
chmod +x scripts/backup_prod.sh scripts/restore_prod.sh
./scripts/backup_prod.sh          # test once
crontab -e                        # add the line below
```

```cron
0 2 * * * /opt/jira-clone/scripts/backup_prod.sh >> /opt/jira-clone/backups/backup.log 2>&1
```

Restore if data is lost:

```bash
cd /opt/jira-clone
./scripts/restore_prod.sh
# or: ./scripts/restore_prod.sh backups/db_prod_YYYYMMDD_HHMMSS.sql.gz
```

Do **not** commit `.env`, passwords, or private SSH keys. Keep secrets only on the server (and in GitHub Actions secrets for CI/CD). For stronger safety, copy `backups/` off the VM periodically (Object Storage / local PC).

## Server cheat sheet (copy/paste)

From your PC:

```powershell
ssh jira-oci
```

On the server (all paths under `/opt/jira-clone`):

```bash
cd /opt/jira-clone

# Status — backend, frontend, postgres, redis, celery worker/beat
docker compose -f docker-compose.prod.yml ps

# Live logs (Ctrl+C to stop)
docker compose -f docker-compose.prod.yml logs -f --tail=100
docker compose -f docker-compose.prod.yml logs -f backend --tail=100
docker compose -f docker-compose.prod.yml logs -f celery_worker --tail=100

# Restart one service or everything
docker compose -f docker-compose.prod.yml restart backend
docker compose -f docker-compose.prod.yml restart celery_worker celery_beat
docker compose -f docker-compose.prod.yml restart

# Redeploy after code changes on prod branch
./scripts/deploy.sh

# Backup now / list backups / cron
./scripts/backup_prod.sh
ls -lh backups/
crontab -l
tail -n 50 backups/backup.log

# Create admin user
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser

# Edit env (then restart/redeploy for changes to apply)
nano .env
./scripts/deploy.sh
```

App URL (IP demo): `http://YOUR_PUBLIC_IP` — replace with your OCI public IP.

## Production & CI/CD

- Develop on **`main`**
- Release on **`prod`** (push to `prod` → GitHub Actions deploys to your VPS)

Full step-by-step (branch, secrets, server, HTTPS, backups): **[DEPLOYMENT.md](DEPLOYMENT.md)**

```bash
# On server (first time)
cp .env.production.example .env   # edit secrets on the server only — never commit
./scripts/deploy.sh
```

SSH from your PC uses a local `~/.ssh/config` host alias (example: `ssh jira-oci`). Do not put private keys or real passwords in this README.

## Stack summary

React 18 + Vite + TypeScript + TanStack Query + Zustand + Tailwind · Django 5.1 + DRF + SimpleJWT + Channels + Celery · PostgreSQL 16 · Redis 7 · Docker Compose.
