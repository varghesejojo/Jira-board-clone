# Deployment & CI/CD Guide

## Branch model

| Branch | Purpose | Auto-deploy? |
| :--- | :--- | :---: |
| `main` | Development / default GitHub branch | No |
| `prod` | Production release branch | **Yes** → live server |

**Release flow:** work on `main` → merge `main` into `prod` → push `prod` → GitHub Actions SSHs to your VPS and runs `./scripts/deploy.sh`.

---

## Part A — One-time GitHub setup (`prod` branch + secrets)

### A1. Commit your latest work on `main` (local)

```powershell
cd Jira-board-clone
git checkout main
git add -A
git status
git commit -m "Prepare production CI/CD, Mailpit SMTP demo, and deploy docs"
git push -u origin main
```

### A2. Create and push the `prod` branch

```powershell
git checkout main
git pull origin main
git checkout -b prod
git push -u origin prod
```

After this, GitHub will show both `main` and `prod`.

### A3. Add GitHub Actions secrets

Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

| Secret name | Example / meaning |
| :--- | :--- |
| `PROD_SERVER_IP` | `203.0.113.10` (VPS public IP) |
| `PROD_SERVER_USER` | `ubuntu` or `root` (SSH user) |
| `PROD_SSH_PRIVATE_KEY` | Full private key text (`-----BEGIN ... KEY-----`) |
| `PROD_SERVER_PORT` | `22` (optional; default 22) |
| `PROD_APP_PATH` | `/opt/jira-clone` (absolute path of the git clone on the server) |

**SSH key tips**

1. On your PC (or server), create a deploy key if needed:
   ```bash
   ssh-keygen -t ed25519 -C "github-deploy" -f deploy_key -N ""
   ```
2. Put **public** key in server `~/.ssh/authorized_keys`.
3. Put **private** key contents into GitHub secret `PROD_SSH_PRIVATE_KEY`.

---

## Part B — One-time server setup (VPS)

### B1. Server requirements

- Ubuntu 22.04+ (or similar)
- 2–4 vCPU, **4–8 GB RAM**, 40+ GB SSD
- Docker Engine + Compose v2 installed
- Ports **22** (SSH), **80** (HTTP), **443** (HTTPS if you terminate TLS on host)

Install Docker (Ubuntu example):

```bash
sudo apt update
sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# log out and back in
docker --version
docker compose version
```

### B2. Clone the repo on the server (first time only)

```bash
sudo mkdir -p /opt
sudo git clone -b prod https://github.com/varghesejojo/Jira-board-clone.git /opt/jira-clone
cd /opt/jira-clone
```

Use SSH clone if the repo is private:

```bash
sudo git clone -b prod git@github.com:varghesejojo/Jira-board-clone.git /opt/jira-clone
```

Make sure the GitHub Actions SSH user can `cd /opt/jira-clone` and run Docker (own the folder or use a docker group user).

```bash
sudo chown -R $USER:$USER /opt/jira-clone
chmod +x /opt/jira-clone/scripts/*.sh
```

### B3. Create production `.env` on the server

```bash
cd /opt/jira-clone
cp .env.production.example .env
nano .env
```

Fill **real** values (never commit this file):

- Strong `SECRET_KEY`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`
- `ALLOWED_HOSTS=your-domain-or-ip,backend,frontend,localhost`
- `CORS_ALLOWED_ORIGINS=https://your-domain` (or `http://YOUR_IP` for IP-only demo)
- `FRONTEND_URL=https://your-domain` (or `http://YOUR_IP`)
- SMTP settings if you want real email (optional for first demo)

> Keep `POSTGRES_USER=jira_prod_user` unless you change compose defaults too.

### B4. First manual deploy (prove the server works)

```bash
cd /opt/jira-clone
git checkout prod
git pull origin prod
./scripts/deploy.sh
docker compose -f docker-compose.prod.yml ps
```

Create admin:

```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

Open: `http://YOUR_SERVER_IP` (port 80).

### B5. HTTPS (recommended for real demos)

**Option 1 — Cloudflare:** point DNS A record to server IP, SSL mode Full/Flexible as appropriate.

**Option 2 — Certbot on host Nginx** in front of Docker port 80.

Until HTTPS is ready, you can demo on `http://IP`.

---

## Part C — Everyday release (after setup)

### From your PC

```powershell
# 1) Finish work on main
git checkout main
git add -A
git commit -m "Your change summary"
git push origin main

# 2) Promote main → prod
git checkout prod
git pull origin prod
git merge main
git push origin prod
```

Pushing `prod` triggers **Deploy Production** in GitHub Actions.

### Watch the deploy

GitHub repo → **Actions** → latest **Deploy Production** run → confirm green.

On server logs (optional):

```bash
cd /opt/jira-clone
docker compose -f docker-compose.prod.yml logs -f backend --tail=100
```

---

## Part D — What CI/CD does

File: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)

1. Trigger: **push to `prod` only**
2. GitHub runner SSHs into your VPS
3. `cd $PROD_APP_PATH`
4. `git checkout prod && git pull`
5. Runs [`scripts/deploy.sh`](scripts/deploy.sh):
   - `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`
   - prune old images

`.env` stays **only on the server** (not in Git).

---

## Part E — Backups on the server

```bash
cd /opt/jira-clone
chmod +x ./scripts/backup_prod.sh ./scripts/restore_prod.sh
./scripts/backup_prod.sh
```

Cron example (daily 02:00):

```cron
0 2 * * * /opt/jira-clone/scripts/backup_prod.sh >> /var/log/jira_backup.log 2>&1
```

---

## Part F — Environment variables (production)

See [`.env.production.example`](.env.production.example). Important ones:

| Name | Required | Notes |
| :--- | :---: | :--- |
| `SECRET_KEY` | Yes | Long random string |
| `DEBUG` | Yes | Must be `False` |
| `ALLOWED_HOSTS` | Yes | Domain/IP list |
| `CORS_ALLOWED_ORIGINS` | Yes | Browser origin(s) |
| `POSTGRES_*` | Yes | Match compose |
| `REDIS_PASSWORD` | Yes | Used in Redis URL |
| `FRONTEND_URL` | Yes | Password-reset links |
| `EMAIL_*` | Demo optional | Real SMTP for live email |

Local demo SMTP uses Mailpit (`http://localhost:8025`). Production should use SendGrid/SES/Mailgun/etc.

---

## Part G — Troubleshooting CI/CD

| Problem | Fix |
| :--- | :--- |
| Actions fails: Permission denied (publickey) | Wrong private key / user / `authorized_keys` |
| Actions fails: No such file `PROD_APP_PATH` | Secret path wrong; clone repo first |
| Actions fails: `.env` missing | Create `.env` on server (Part B3) |
| Deploy OK but site blank | Check `docker compose ... ps` and frontend/nginx logs |
| 403 / CORS errors | Fix `CORS_ALLOWED_ORIGINS` + `ALLOWED_HOSTS` |
| DB password auth failed | `.env` `POSTGRES_*` must match first-created volume; don’t change user/password after first boot without resetting volume |

---

## Security checklist (before company demo)

- [ ] `DEBUG=False`
- [ ] Strong secrets in server `.env` only
- [ ] HTTPS if sharing outside LAN
- [ ] Firewall: only 22/80/443 public
- [ ] Daily backup cron tested once with restore
- [ ] GitHub secrets restricted to this repo
- [ ] `main` used for work; only `prod` goes live
