# Deployment Guide

Use [README.md](README.md) for everyday local Docker commands. This file covers environment variables, local/staging/production setup, backups, security, and troubleshooting.

## 1. Requirements

| Component | Requirement |
| :--- | :--- |
| OS | Windows 10+ (local) or Ubuntu 22.04+ (prod VPS) |
| Docker | Engine 24+ with Compose v2 |
| Ports (local) | 5173 (frontend), 8000 (API), 5432 (Postgres), 6379 (Redis) |
| Ports (prod compose) | 80 (Nginx frontend container) |

## 2. Environment variable table

| Name | Purpose | Example | Required |
| :--- | :--- | :--- | :---: |
| `DEBUG` | Django debug | `True` / `False` | Yes |
| `SECRET_KEY` | Django secret | long random string | Yes (prod) |
| `ALLOWED_HOSTS` | Host allowlist | `localhost,127.0.0.1,backend` | Yes |
| `CORS_ALLOWED_ORIGINS` | Browser origins (prod) | `https://jira.example.com` | Prod |
| `POSTGRES_DB` | Database name | `jira_clone` | Yes |
| `POSTGRES_USER` | DB user | `jira_user` (dev) / `jira_prod_user` (prod default in compose) | Yes |
| `POSTGRES_PASSWORD` | DB password | strong secret | Yes |
| `POSTGRES_HOST` | DB host | `postgres` | Yes in Docker |
| `POSTGRES_PORT` | DB port | `5432` | Yes |
| `REDIS_URL` | Channels/cache | `redis://redis:6379/0` | Yes |
| `CELERY_BROKER_URL` | Celery broker | `redis://redis:6379/1` | Yes |
| `REDIS_PASSWORD` | Redis auth (prod) | strong secret | Prod |
| `JWT_ACCESS_TOKEN_LIFETIME_MINUTES` | Access TTL | `60` | Optional |
| `JWT_REFRESH_TOKEN_LIFETIME_DAYS` | Refresh TTL | `7` | Optional |
| `VITE_API_BASE_URL` | Frontend API base | `http://localhost:8000/api/v1` or `/api/v1` | Yes |
| `VITE_WS_BASE_URL` | Frontend WS base | `ws://localhost:8000/ws` or `/ws` | Yes |
| `FRONTEND_URL` | Password-reset links | `http://localhost:5173` | Recommended |
| `EMAIL_BACKEND` | Django email backend | `django.core.mail.backends.console.EmailBackend` | Optional |
| `DEFAULT_FROM_EMAIL` | From address | `noreply@jira-clone.local` | Optional |
| `USE_SQLITE_DEV` | Dev SQLite toggle | Compose sets `False` for Postgres | Dev only |
| `DJANGO_SETTINGS_MODULE` | Settings module | `core.settings.production` (prod) | Prod |

Templates: [`.env.example`](.env.example), [`.env.production.example`](.env.production.example).

> Prod compose defaults `POSTGRES_USER` to `jira_prod_user` if unset. Align `.env` with that value (or override both compose and docs consistently).

## 3. Local setup (verified)

```powershell
cd Jira-board-clone
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

Access:

- App: http://localhost:5173
- API: http://localhost:8000/api/v1/
- Swagger: http://localhost:8000/api/docs/swagger/

Migrations run automatically on backend start (`migrate --noinput`).

### Database seed users

There is no fixture seed command. Create users via `/register` or:

```powershell
docker compose exec backend python manage.py createsuperuser
```

### Tests (verified commands)

```powershell
docker compose exec -T backend python manage.py test apps --verbosity=1
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run build
```

## 4. Staging

1. Copy `.env.production.example` → `.env` on the staging host.
2. Set `DEBUG=False`, staging hostnames, strong DB/Redis secrets, `FRONTEND_URL=https://staging.example.com`.
3. Launch:

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

4. Create an admin with `createsuperuser` as below.
5. Point DNS / TLS (Cloudflare or Certbot) at the host.

## 5. Production setup

### Build and run

```bash
cp .env.production.example .env
# edit secrets
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

Or use [`scripts/deploy.sh`](scripts/deploy.sh) on the server (git pull + compose build + image prune).

### GitHub Actions CD

Workflow: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

Required secrets: `PROD_SERVER_IP`, `PROD_SERVER_USER`, `PROD_SSH_PRIVATE_KEY`, optional `PROD_SERVER_PORT`, and **`PROD_APP_PATH`** (absolute path to the clone on the server, e.g. `/opt/jira-clone`).

### Database migrate / seed

```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py migrate --noinput
# entrypoint also migrates on container start
```

No automatic demo seed in production.

## 6. HTTPS, CORS, backups, logging, monitoring, rollback

**HTTPS:** Terminate TLS on host Nginx/Certbot or Cloudflare (Full Strict). App compose exposes HTTP to the proxy.

**CORS:** Set `CORS_ALLOWED_ORIGINS` to your HTTPS origin(s) in production settings.

**Backups (local Windows, verified script present):**

```powershell
.\backup_db.ps1
.\restore_db.ps1
```

**Backups (Linux prod):** [`scripts/backup_prod.sh`](scripts/backup_prod.sh), [`scripts/restore_prod.sh`](scripts/restore_prod.sh).

**Logging:**

```bash
docker compose -f docker-compose.prod.yml logs -f backend --tail=100
```

Prod compose caps json-file logs (`max-size: 10m`, `max-file: 3`).

**Monitoring:** Not bundled. Planned: healthchecks + external uptime (UptimeRobot/Better Stack) and log shipping.

**Rollback:** Redeploy previous git revision via `git checkout <sha>` + `./scripts/deploy.sh`, then restore DB dump if schema moved forward incompatibly.

## 7. Production security checklist

- [ ] `DEBUG=False`
- [ ] Unique strong `SECRET_KEY`, DB password, Redis password
- [ ] `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` locked to real domains
- [ ] HTTPS / WSS only publicly
- [ ] Rate limiting enabled (`AnonRateThrottle` / `UserRateThrottle` in settings)
- [ ] Backend runs as non-root `appuser` in `Dockerfile.prod`
- [ ] Never commit `.env`
- [ ] Rotate invite temporary passwords shown once in admin UI; force password change after first login (**planned** force-change flag)
- [ ] GitHub `PROD_APP_PATH` and SSH secrets restricted

## 8. Hosting notes

| Option | Fit |
| :--- | :--- |
| Single VPS + Docker Compose | Primary path (this repo) |
| AWS EC2 / Lightsail | Same compose; attach EBS for Docker volumes |
| DigitalOcean Droplet | Same |
| Render / Railway | Possible with managed Postgres/Redis; rewrite Docker/procfiles — **not packaged** |
| Vercel (frontend only) | SPA can deploy separately; API must stay on ASGI host |

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
| :--- | :--- | :--- |
| `relation does not exist` | Fresh volume, migrations not applied | `docker compose exec backend python manage.py migrate` |
| Empty DB after `down -v` | Volumes deleted | Restore `.\restore_db.ps1` |
| 403 on API with org header | Spoofed / wrong `X-Organization-ID` | Switch org in UI or use membership org id |
| Password reset “sent” but no inbox | Console email backend | Read `docker compose logs backend` for the message |
| Swagger 404 at `/api/docs/` | Wrong path | Use `/api/docs/swagger/` |
| Frontend cannot reach API | `VITE_API_BASE_URL` | Must be reachable from the browser (`localhost:8000` in local compose) |
| Redis auth errors in prod | Missing `REDIS_PASSWORD` alignment | Match URL and `redis-server --requirepass` |
