# Test Guide — Jira Clone

## Prerequisites

- Docker Desktop running
- Repo at `Jira-board-clone/`
- Commands verified on Windows PowerShell with Compose v2

```powershell
cd Jira-board-clone
Copy-Item .env.example .env   # if missing
docker compose up -d --build
docker compose ps             # all services Up; postgres/redis healthy
```

- Frontend: http://localhost:5173  
- API docs: http://localhost:8000/api/docs/swagger/  
- **Dummy mail inbox (Mailpit):** http://localhost:8025  

All app emails in local Docker go to Mailpit (not a real Gmail inbox). Open Mailpit to read password-reset and invite messages.

### Seed / test users

There is no management seed command. Create users during the manual checklist (or register via API).

| Role | Email (suggested) | Password (suggested) | How created |
| :--- | :--- | :--- | :--- |
| Org admin | `admin@acme.com` | `AdminPassword123!` | Register form (Step 1) |
| Member | `developer@acme.com` | *shown once on Direct Approve* | Org Settings → Invite → Direct Approve |

Direct Approve generates a **random** temporary password and shows it once in the success banner (copy it immediately).

---

## Automated tests

### Backend (integration / API)

```powershell
docker compose exec -T backend python manage.py test apps --verbosity=1
```

**Verified result (2026-12-01):** `Ran 28 tests` — **OK**

Coverage includes: register/login, invitation accept, password reset, project manager update regression, issue keys, comments edit/delete, sprints, boards, notifications, analytics, upload security, cross-tenant 403.

### Frontend unit

```powershell
docker compose exec -T frontend npm test
```

**Verified:** 3/3 passed (velocity / completion % / burndown math helpers).

### Frontend production build

```powershell
docker compose exec -T frontend npm run build
```

**Verified:** TypeScript + Vite build succeeds.

### End-to-end browser automation

**Planned** — no Playwright/Cypress suite yet. Use the manual checklist below for E2E.

---

## Manual test checklist

Mark each item after you run it.

### Auth

- [ ] **Register** — `/register` with Admin User / `admin@acme.com` / `AdminPassword123!` / org `Acme Corp` → lands on Dashboard; org switcher shows Acme; **Org Settings** visible for admin.
- [ ] **Login / logout** — Sign out → `/login` with same credentials → Dashboard; avatar menu Sign Out works.
- [ ] **Forgot / reset password** — `/forgot-password` with admin email → success message; reset link appears in `docker compose logs backend` (console email); open `/reset-password?token=...` → set new password → login works.
- [ ] **Profile change password** — `/profile` Security card updates password successfully.

### Projects / org / teams

- [ ] **Create projects** — `/projects` create Scrum `Mobile Application` / `MOB` and Kanban `Customer Support` / `SUP`.
- [ ] **Invite + Direct Approve** — Org Settings invite `developer@acme.com` as Member → Direct Approve → copy **random** temp password from banner → member appears in table.
- [ ] **Teams** — Create `Mobile Core Team`, add developer as Member.
- [ ] **RBAC as member** — Login as developer with temp password → sidebar shows **Team Directory** (not Org Settings admin controls); Create Project / Invite / Create Team hidden; project settings read-only.

### Issues

- [ ] **Create epic/story/bug/task** via navbar **+ Create** (`MOB-1`…).
- [ ] **Issue detail** — Comments add; edit/delete own comment; Activity/History updates.
- [ ] **Attachments** — Upload a `.txt`/`.png` from issue detail; dangerous `.exe` rejected by API.
- [ ] **Links** — Link `MOB-2` relates-to another key from issue detail.
- [ ] **Sub-tasks** — Add sub-task on a parent issue.
- [ ] **Worklog** — Log time; total logged updates.

### Board / sprints

- [ ] **Backlog** — Create sprint, move stories into sprint, **Start Sprint**.
- [ ] **Board** — `/boards` shows default columns (Backlog, To Do, In Progress, In Review, Testing, Done). Drag cards between columns; search by title; filter priority / my issues.
- [ ] **Complete sprint** — Incomplete issues can roll to Backlog.

### Search / other

- [ ] **Issues list** — `/issues` lists keys; open detail modal.
- [ ] **Epics roadmap** — `/epics` shows epic bars/progress.
- [ ] **Calendar** — `/calendar` month/week; issues with due dates appear.
- [ ] **Dashboard / Reports** — `/` KPIs; `/reports` burndown/velocity/workload (needs active/completed sprint data).
- [ ] **Notifications** — Assignment/mention produces in-app notification (bell).

### Backup

- [ ] `.\backup_db.ps1` creates `backups/jira_db_*.sql` and `latest_backup.sql`.
- [ ] `.\restore_db.ps1` restores without error; refresh app still shows data.

---

## Edge cases / negative tests

- [ ] Login with wrong password → error, no tokens.
- [ ] Register duplicate email → validation error.
- [ ] API call with Bearer token + **foreign** `X-Organization-ID` → **403**.
- [ ] Access another org’s issue UUID while in your org → **404**.
- [ ] Upload forbidden extension (`.exe`) → **400**.
- [ ] Reset password with bogus token → validation error.
- [ ] Empty projects list / empty board when no project selected → empty state UI, no crash.

---

## Known issues

| Issue | Status |
| :--- | :--- |
| Rich-text descriptions | Planned (plain textarea today) |
| Saved filters | Planned |
| Workflow transition rules | Planned (free status moves) |
| Dark mode toggle | Planned (`dark:` classes only) |
| Forced password change after invite | Planned (temp password shown once) |
| Browser E2E suite | Planned |

## How to report a bug

1. Note environment (`docker compose ps`, browser, OS).
2. Steps to reproduce + expected vs actual.
3. Relevant API status from Network tab or `docker compose logs backend --tail=100`.
4. Open an issue / PR in the project repository with that detail.
