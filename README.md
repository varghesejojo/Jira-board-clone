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

## Backup / restore (Windows)

```powershell
.\backup_db.ps1
.\restore_db.ps1
```

## Production & CI/CD

- Develop on **`main`**
- Release on **`prod`** (push to `prod` → GitHub Actions deploys to your VPS)

Full step-by-step (branch, secrets, server, HTTPS, backups): **[DEPLOYMENT.md](DEPLOYMENT.md)**

```bash
# On server (first time)
cp .env.production.example .env   # edit secrets
./scripts/deploy.sh
```

## Stack summary

React 18 + Vite + TypeScript + TanStack Query + Zustand + Tailwind · Django 5.1 + DRF + SimpleJWT + Channels + Celery · PostgreSQL 16 · Redis 7 · Docker Compose.
