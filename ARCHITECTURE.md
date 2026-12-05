# Jira Clone — Architecture

Verified against the running codebase (Django 5.1.15, React 18.3, Vite 5.4) on 2026-12-01.

## 1. Overview and tech stack

Multi-tenant Jira-style project management SaaS: organizations scope all work data; JWT auth; Kanban/Scrum boards; sprints; in-app notifications over WebSockets.

| Layer | Technology | Version range (pinned loosely in lock/requirements) |
| :--- | :--- | :--- |
| Backend framework | Django + Django REST Framework | Django `>=5.1,<5.2`, DRF `>=3.15.2,<3.16` |
| Auth | djangorestframework-simplejwt (+ blacklist) | `>=5.3.1,<5.4` |
| Realtime | Django Channels + channels-redis + Daphne | Channels `>=4.1,<4.2`, Daphne `>=4.1.2,<4.2` |
| Jobs | Celery + Redis | Celery `>=5.4,<5.5`, Redis `>=5.0.8,<5.1` |
| Database | PostgreSQL 16 (Docker) | `psycopg2-binary` |
| API docs | drf-spectacular | OpenAPI at `/api/schema/`, UI at `/api/docs/swagger/` |
| Frontend | React + TypeScript + Vite | React `^18.3.1`, Vite `^5.4.6`, TS `^5.6.2` |
| State / data | Zustand + TanStack Query v5 | Zustand `^4.5.5`, Query `^5.56.2` |
| UI | Tailwind CSS + Radix primitives | Tailwind `^3.4.11` |
| DnD / charts | `@dnd-kit/*`, Recharts | dnd-kit core `^6.3.1`, Recharts `^2.12.7` |

## 2. Folder structure

```
Jira-board-clone/
├── backend/                 # Django project (ASGI via Daphne)
│   ├── core/                # Settings, URLs, ASGI/WSGI, Celery, WS routing
│   └── apps/                # Domain apps (auth, orgs, teams, projects, …)
├── frontend/                # Vite React SPA
│   └── src/
│       ├── features/        # Route-level feature pages
│       ├── components/      # Layout + shared UI
│       ├── services/        # Axios API clients
│       ├── stores/          # Zustand stores
│       └── routes/          # Auth/Guest guards
├── nginx/                   # Production reverse-proxy snippets
├── scripts/                 # Production deploy/backup/restore (Bash)
├── backups/                 # Local SQL dumps (gitignored content)
├── docker-compose.yml       # Local development stack
└── docker-compose.prod.yml  # Production stack
```

Backend apps (one-line purpose):

| Path | Purpose |
| :--- | :--- |
| `apps/common` | Base models, tenant middleware, pagination, permissions, shared tests |
| `apps/authentication` | User model, JWT login/register, profile, password reset tokens |
| `apps/organizations` | Tenants, memberships, invitations, direct approve |
| `apps/teams` | Teams and team membership |
| `apps/projects` | Projects, project memberships, archive/star |
| `apps/workflows` | Workflow statuses, boards, board columns |
| `apps/issues` | Issues, comments, attachments, worklogs, history, links, epics |
| `apps/sprints` | Sprint lifecycle (planning → active → completed) |
| `apps/notifications` | In-app notifications + Channels consumer + optional email Celery task |
| `apps/analytics` | Dashboard KPIs and agile reports (no dedicated DB models) |

## 3. System diagram

```mermaid
flowchart TD
  Browser["React SPA :5173"] -->|"JWT + X-Organization-ID"| API["Django ASGI / Daphne :8000"]
  Browser -->|"WSS /ws/realtime/?token="| API
  API --> Postgres[("PostgreSQL 16")]
  API --> Redis[("Redis 7")]
  CeleryWorker["Celery worker"] --> Redis
  CeleryWorker --> Postgres
  CeleryBeat["Celery beat"] --> Redis
  API -.-> CeleryWorker
```

## 4. Database schema

Tenant boundary: every business row that matters carries `organization_id` (via `TenantScopedModel`), except user-global tables (`auth_users`, notifications, password reset tokens).

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : has
    USER ||--o{ ORGANIZATION_MEMBERSHIP : joins
    ORGANIZATION ||--o{ TEAM : contains
    ORGANIZATION ||--o{ PROJECT : owns
    PROJECT ||--o{ PROJECT_MEMBERSHIP : assigns
  PROJECT ||--o{ WORKFLOW_STATUS : defines
    PROJECT ||--o{ BOARD : provides
  BOARD ||--o{ BOARD_COLUMN : has
  BOARD_COLUMN }o--|| WORKFLOW_STATUS : maps
  PROJECT ||--o{ SPRINT : plans
    PROJECT ||--o{ ISSUE : contains
  ISSUE }o--o| SPRINT : optional
  ISSUE ||--o{ ISSUE_COMMENT : has
  ISSUE ||--o{ ISSUE_ATTACHMENT : has
  ISSUE ||--o{ ISSUE_WORKLOG : has
  ISSUE ||--o{ ISSUE_HISTORY : has
    ISSUE ||--o{ ISSUE_LINK : source
    USER ||--o{ NOTIFICATION : receives
  USER ||--o{ PASSWORD_RESET_TOKEN : has
```

Notable design facts (as implemented):

- Issue keys: `{PROJECT_KEY}-{n}` using `Project.current_issue_sequence` under `select_for_update`.
- Sprint membership is `Issue.sprint` FK (no join table).
- Labels are `Issue.labels` JSON list (not a Label table).
- No `WorkflowTransition` model — any status can be set (board DnD / PATCH).
- Indexes: see `Meta.indexes` on `Issue`, `Project`, `Sprint`, memberships.

## 5. Auth and permissions

1. **JWT**: access + refresh; refresh rotation + blacklist on logout.
2. **Tenant header**: `X-Organization-ID` set by frontend from Zustand tenant store.
3. **DRF default permissions**: `IsAuthenticated` + `IsTenantMember` (403 if header org is not a membership). Views that set `permission_classes` explicitly also include `IsTenantMember` for tenant apps.
4. **Org roles**: `SUPER_ADMIN`, `ORG_ADMIN`, `MEMBER`, `GUEST`.
5. **Project roles**: `PROJECT_MANAGER`, `DEVELOPER`, `TESTER`, `VIEWER`. Project settings require org admin, project lead user, or `PROJECT_MANAGER` membership.

| Capability | Org admin | Member | Project manager | Viewer (project) |
| :--- | :---: | :---: | :---: | :---: |
| Invite org members / approve | Yes | No (UI hidden) | — | — |
| Create project / team | Yes | No (UI) | — | — |
| Edit project settings | Yes | If PM/lead | Yes | No |
| Create/edit issues, board moves | Yes* | Yes* | Yes* | Read-oriented UI; API still authenticated |
| Start/complete sprint | Org admin / lead / PM | Limited | Yes | No |

\*Backend issue mutations are authenticated + tenant-scoped; fine-grained VIEWER write blocks are **planned**, not fully enforced on every issue endpoint.

Password reset: `PasswordResetToken` (1 hour); email via `EMAIL_BACKEND` (console in local Docker).

## 6. API reference (primary routes)

Base: `/api/v1/`. Auth: Bearer JWT unless noted. Tenant-scoped routes expect `X-Organization-ID`.

| Method | Route | Auth | Notes |
| :--- | :--- | :---: | :--- |
| POST | `/auth/register/` | No | Creates user + optional org |
| POST | `/auth/login/` | No | Returns user, orgs, tokens |
| POST | `/auth/logout/` | Yes | Blacklists refresh |
| POST | `/auth/token/refresh/` | Refresh | New access token |
| GET/PATCH | `/auth/me/` | Yes | Profile |
| POST | `/auth/change-password/` | Yes | |
| POST | `/auth/forgot-password/` | No | Always generic success |
| POST | `/auth/reset-password/` | No | Body: `token`, `new_password` |
| CRUD | `/organizations/` | Yes | Members, invitations, approve |
| POST | `/organizations/invitations/accept/` | Yes | |
| CRUD | `/projects/` | Yes | `star`, `archive`, `members` |
| CRUD | `/teams/` | Yes | Members nested |
| CRUD | `/workflows/statuses/`, `/workflows/boards/`, `/workflows/board-columns/` | Yes | |
| CRUD | `/issues/` | Yes | Nested: comments, worklogs, history, links, attachments, epics, timeline, calendar, activity, reorder |
| PATCH/DELETE | `/issues/{id}/comments/{comment_id}/` | Yes | Author only |
| CRUD + start/complete | `/sprints/` | Yes | |
| GET/POST | `/notifications/` | Yes | mark-read, unread-count |
| GET | `/analytics/dashboard/`, `/analytics/reports/` | Yes | |
| WS | `/ws/realtime/?token=...` | JWT query | Live notifications / invalidation |

Example login request/response:

```http
POST /api/v1/auth/login/
{"email":"admin@acme.com","password":"AdminPassword123!"}

→ 200 {"success":true,"user":{...},"organizations":[{...}],"tokens":{"access":"...","refresh":"..."}}
```

OpenAPI UI (verified): `http://localhost:8000/api/docs/swagger/`

## 7. Design decisions and known limitations

**Decisions**

- Row-level multi-tenancy in one Postgres DB (not schema-per-tenant).
- Thin views + services for writes; serializers for validation.
- Optimistic Kanban DnD on the client with reorder APIs.
- Console email in development; SMTP configurable via env for production.

**Limitations / planned**

- No saved filters.
- No workflow transition rules engine.
- Description is plain text (no rich-text editor).
- Dark-mode CSS classes exist; no theme toggle UI.
- Email digests for notifications are optional (`notifications.tasks.send_email_notification`); most alerts are in-app + WebSocket.
- Celery beat ships with the stack; periodic product jobs beyond Celery defaults are minimal.
- GitHub CD requires secret `PROD_APP_PATH` on the server.

## 8. Tests (verified)

```bash
docker compose exec -T backend python manage.py test apps --verbosity=1
# Ran 28 tests — OK

docker compose exec -T frontend npm test
# 3 passed

docker compose exec -T frontend npm run build
# OK
```
