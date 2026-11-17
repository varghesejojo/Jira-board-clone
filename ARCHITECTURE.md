# Jira Clone – Enterprise Project Management System
## Enterprise Architecture & Technical Specification

---

## 1. System Overview & Architectural Principles

### 1.1 Architectural Vision
The system is designed as an enterprise-grade, multi-tenant software-as-a-service (SaaS) project management platform modeled after Atlassian Jira with modern UX paradigms from Linear and ClickUp. It is built to ensure:
- **Strict Multi-Tenant Isolation**: Zero cross-tenant data leakage via tenant-scoped querysets, schema/database constraints, and tenant-aware permissions.
- **High Concurrency & Scalability**: Asynchronous WebSocket event streaming (Django Channels + Redis Channel Layer) and Celery workers for heavy background workloads (burndown calculation, email notifications, audit logging).
- **Domain-Driven Modular Backend**: Separation of concerns across Views (Thin controllers), Serializers (Validation/DTOs), Services (Business logic & transactions), and Selectors (Optimized reads with zero N+1 queries).
- **Type-Safe, Reactive Frontend**: Vite + React + TypeScript + TanStack Query v5 + Zustand + Tailwind CSS + Shadcn UI, featuring optimistic UI updates for drag-and-drop Kanban and Scrum boards.

---

## 2. Multi-Tenant Architecture & Security Model

### 2.1 Multi-Tenancy Strategy: Pooled Database with Row-Level Tenant Scoping
- **Tenant Entity**: `Organization` is the primary tenant boundary.
- **Data Scoping**: Every business entity (`Project`, `Team`, `Board`, `Issue`, `Sprint`, `Epic`, `ActivityLog`) maintains an explicit foreign key to `Organization`.
- **Query Protection**: A custom `TenantManager` and `TenantQuerySet` automatically filters querysets by the request's active organization header (`X-Organization-ID`) or session context.
- **Tenant Context Middleware**: Extracts and verifies tenant membership on every authenticated request before passing control to viewsets.

```mermaid
flowchart TD
    Client[Client App: React + TS] -->|JWT + X-Organization-ID| Gateway[API Gateway / Nginx]
    Gateway --> Django[Django ASGI / Daphne]
    Django --> TenantMW[Tenant Context Middleware]
    TenantMW --> AuthCheck{Valid Member of Tenant?}
    AuthCheck -- No --> Deny[403 Forbidden]
    AuthCheck -- Yes --> LayeredApp[Domain App]
    LayeredApp --> Permissions[DRF Permission Layer: RBAC]
    Permissions --> View[Thin ViewSet]
    View --> Service[Service Layer - Atomic Tx]
    View --> Selector[Selector Layer - select/prefetch_related]
    Service --> Postgres[(PostgreSQL 16: Multi-Tenant Schema)]
    Selector --> Postgres
    Service -.-> Celery[Celery Tasks via Redis]
    Service -.-> ChannelLayer[Redis Channel Layer]
    ChannelLayer -.-> WS[WebSocket Consumer -> Live Updates]
```

### 2.2 Role-Based Access Control (RBAC) Matrix
The application implements dual-tier RBAC:
1. **Organization-Level Roles**:
   - `Super Admin`: Global platform oversight.
   - `Org Admin`: Full control over organization settings, billing, members, and teams.
   - `Member`: Standard organization collaborator.
   - `Guest / External`: Restricted access to assigned projects only.
2. **Project-Level Roles**:
   - `Project Manager`: Project configuration, board management, sprint lifecycle, workflow settings.
   - `Developer`: Issue creation, editing, moving statuses, logging work, branching/commits.
   - `Tester`: Issue creation, bug reporting, test execution status updates.
   - `Viewer`: Read-only access to boards, roadmaps, and reports.

---

## 3. Database Schema & Entity-Relationship Design

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : has
    USER ||--o{ ORGANIZATION_MEMBERSHIP : joins
    ORGANIZATION ||--o{ TEAM : contains
    TEAM ||--o{ TEAM_MEMBERSHIP : has
    USER ||--o{ TEAM_MEMBERSHIP : belongs_to
    ORGANIZATION ||--o{ PROJECT : owns
    PROJECT ||--o{ PROJECT_MEMBERSHIP : assigns
    USER ||--o{ PROJECT_MEMBERSHIP : participates
    PROJECT ||--o{ BOARD : provides
    BOARD ||--o{ BOARD_COLUMN : configures
    PROJECT ||--o{ ISSUE : contains
    ORGANIZATION ||--o{ ISSUE : scopes
    PROJECT ||--o{ EPIC : structures
    EPIC ||--o{ ISSUE : classifies
    PROJECT ||--o{ SPRINT : plans
    SPRINT ||--o{ SPRINT_ISSUE : schedules
    ISSUE ||--o{ SPRINT_ISSUE : placed_in
    ISSUE ||--o{ ISSUE_COMMENT : contains
    ISSUE ||--o{ ISSUE_ATTACHMENT : holds
    ISSUE ||--o{ ISSUE_WORKLOG : logs
    ISSUE ||--o{ ISSUE_HISTORY : records
    ISSUE ||--o{ ISSUE_LINK : source
    ISSUE ||--o{ ISSUE_LINK : target
    USER ||--o{ NOTIFICATION : receives

    ORGANIZATION {
        uuid id PK
        string name
        string slug UK
        string logo_url
        string billing_email
        string tier
        jsonb settings
        datetime created_at
        datetime updated_at
    }

    USER {
        uuid id PK
        string email UK
        string username UK
        string first_name
        string last_name
        string avatar_url
        boolean is_active
        boolean is_verified
        string role
        datetime last_login
        datetime created_at
    }

    PROJECT {
        uuid id PK
        uuid organization_id FK
        string name
        string key UK "e.g. WEB, APP, API"
        string project_type "SCRUM, KANBAN, GENERAL"
        string description
        uuid lead_id FK
        datetime start_date
        datetime end_date
        string status "ACTIVE, ARCHIVED"
        integer current_issue_sequence "Atomic counter"
    }

    ISSUE {
        uuid id PK
        uuid organization_id FK
        uuid project_id FK
        string key UK "e.g. WEB-101"
        string title
        text description
        string issue_type "EPIC, STORY, TASK, BUG, SUBTASK"
        string priority "HIGHEST, HIGH, MEDIUM, LOW, LOWEST"
        uuid status_id FK
        uuid parent_id FK
        uuid epic_id FK
        uuid assignee_id FK
        uuid reporter_id FK
        float story_points
        integer estimated_minutes
        integer logged_minutes
        date due_date
        date start_date
        datetime created_at
        datetime updated_at
    }

    SPRINT {
        uuid id PK
        uuid project_id FK
        string name
        text goal
        string status "FUTURE, ACTIVE, CLOSED"
        datetime start_date
        datetime end_date
        datetime completed_at
    }

    BOARD {
        uuid id PK
        uuid project_id FK
        string name
        string board_type "KANBAN, SCRUM"
        jsonb config
    }

    BOARD_COLUMN {
        uuid id PK
        uuid board_id FK
        string name
        integer order_index
        uuid status_mapping_id FK
        integer wip_limit
    }
```

---

## 4. Issue Key Sequence Generation & Atomic Concurrency
To guarantee continuous, zero-collision issue keys (`WEB-1`, `WEB-2`, etc.) in high-concurrency environments:
- We utilize PostgreSQL `SELECT FOR UPDATE` over the parent `Project.current_issue_sequence` counter or dedicated PostgreSQL sequence per project.
- Database unique constraint: `UNIQUE(project_id, key)` and global index on `key`.

---

## 5. Technology Stack & Backend Structure

### 5.1 Backend Service Decomposition (Django Domain Apps)
```
backend/
├── manage.py
├── core/                       # Core Django configuration & ASGI/WSGI
│   ├── settings/
│   │   ├── base.py
│   │   ├── development.py
│   │   └── production.py
│   ├── asgi.py
│   ├── wsgi.py
│   ├── urls.py
│   ├── routing.py              # WebSocket routing
│   └── celery.py               # Celery app configuration
├── apps/
│   ├── common/                 # Base models, tenant context, pagination, error handlers
│   ├── authentication/         # Users, JWT, profile, passwords, verification
│   ├── organizations/          # Multi-tenant logic, memberships, invites
│   ├── teams/                  # Teams, team memberships
│   ├── projects/               # Projects, project members, project settings
│   ├── workflows/              # Custom statuses, workflow transitions, boards & columns
│   ├── issues/                 # Issues, epics, comments, attachments, worklogs, history
│   ├── sprints/                # Sprints, burndown metrics, backlog management
│   ├── notifications/          # Real-time notifications, email dispatches
│   └── analytics/              # Dashboard metrics, velocity, workload, resolution time
```

### 5.2 Frontend Application Decomposition (Feature-Based)
```
frontend/
├── index.html
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/                 # App routing with protected/tenant guards
│   ├── assets/                 # Icons, images, static styles
│   ├── components/             # Reusable design system components (Shadcn UI)
│   │   ├── ui/                 # Button, Dialog, Dropdown, Input, Avatar, etc.
│   │   ├── layout/             # Sidebar, Navbar, ProjectNav, AppLayout
│   │   ├── feedback/           # Skeletons, EmptyStates, Toast, ConfirmDialog
│   │   └── data-display/       # DataTable, FilterBar, Badge, PriorityIcon
│   ├── features/               # Modular business features
│   │   ├── auth/               # Login, Register, ForgotPassword, Profile
│   │   ├── organizations/      # OrgSwitcher, OrgSettings, InviteMembers
│   │   ├── projects/           # ProjectList, ProjectCreateModal, ProjectSettings
│   │   ├── issues/             # IssueDetailModal, IssueCreateModal, IssueList
│   │   ├── boards/             # KanbanBoard, ScrumBoard, Column, TaskCard, dnd-kit logic
│   │   ├── backlog/            # BacklogView, SprintPlanDropZone, StoryPointBadge
│   │   ├── epics/              # EpicRoadmap, EpicCard, EpicTimeline
│   │   ├── calendar/           # GanttView, CalendarView, TimelineView
│   │   ├── analytics/          # BurndownChart, VelocityChart, WorkloadChart
│   │   └── notifications/      # NotificationBell, NotificationDropdown
│   ├── hooks/                  # Custom hooks (useTenant, useDebounce, useWebSocket)
│   ├── stores/                 # Zustand global stores (authStore, tenantStore, uiStore)
│   ├── services/               # Axios API client, interceptors, token refresh logic
│   ├── types/                  # TypeScript interfaces and Zod schemas
│   └── utils/                  # Formatters, date utils, classNames helper
```

---

## 6. Docker & Infrastructure Setup

The local and production environments are containerized via Docker Compose:
- **`frontend`**: Node 22 Vite development server with hot-reload (development) / Multi-stage Nginx (production).
- **`backend`**: Python 3.13 + Daphne ASGI server for HTTP & WebSockets.
- **`postgres`**: PostgreSQL 16 Alpine with persistent volume.
- **`redis`**: Redis 7 Alpine for Celery broker, caching, and Django Channels message broker.
- **`celery_worker`**: Celery worker executing background jobs.
- **`celery_beat`**: Celery beat running scheduled tasks (sprint health, overdue reminders).

---

## 7. 10-Phase Implementation Roadmap

1. **Phase 1: Project Scaffolding, Architecture & Infrastructure** (Completed)
   - Architectural design, DB ERD, folder structure.
   - Backend Django initialization with ASGI, Celery, Redis & Postgres.
   - Frontend Vite + React + TS + Tailwind + Shadcn UI setup.
   - Docker & Docker Compose configuration.
2. **Phase 2: Authentication, Multi-Tenancy & RBAC** (Completed)
   - User registration, login, logout, profile management, password change.
   - JWT authentication with automatic background refresh on 401.
   - Multi-tenant Organization model, tenant scoping middleware, invitation system.
   - Dual-tier RBAC (`ORG_ADMIN`, `MEMBER`, `GUEST`, `SUPER_ADMIN`).
   - Automated unit tests covering registration, login, and invitation workflows.
3. **Phase 3: Team & Project Management** (Completed)
   - Project creation with unique issue key prefix generation (`WEB`, `APP`, `API`) and auto-key algorithm.
   - Project types (`SCRUM`, `KANBAN`, `GENERAL`), status (`ACTIVE`, `ARCHIVED`, `COMPLETED`), priority, and lead assignment.
   - Project membership with functional roles (`PROJECT_MANAGER`, `DEVELOPER`, `TESTER`, `VIEWER`) and starring.
   - Teams model, cross-functional squads, and team membership management.
   - Strict multi-tenant organization isolation verified with automated tests.
4. **Phase 4: Issue Management & Workflow Engine** (Completed)
   - Issue lifecycle supporting Epics, Stories, Tasks, Bugs, and Sub-tasks.
   - Atomic sequence counter locking (`Project.objects.select_for_update()`) ensuring collision-free keys (`WEB-1`, `WEB-2`).
   - Configurable `WorkflowStatus` states (`TODO`, `IN_PROGRESS`, `DONE`) with automated default provisioning.
   - Comprehensive audit logging via `IssueHistory` on every field mutation (status, priority, assignee, etc.).
   - Comments with user @mention detection, worklogs tracking time spent against estimates, and directional issue links.
5. **Phase 5: Kanban & Scrum Boards (dnd-kit)** (Completed)
   - Interactive drag-and-drop Kanban board using `@dnd-kit/core` with optimistic local state updates and backend synchronization.
   - Configurable `Board` and `BoardColumn` entities with automated default provisioning.
   - Work In Progress (WIP) limits per column with real-time visual alerts and configuration modals.
   - Live filters: search by key/title, assignee ("Only my issues"), issue type, and priority.
   - Product Backlog view with sprint planning (Active Sprint, Planned Sprints, and unassigned Backlog).
   - Sprint lifecycle state machine (`PLANNING`, `ACTIVE`, `COMPLETED`) with automated rollover of incomplete open issues to backlog.
   - Quick inline issue creation for Backlog and Kanban columns.
   - Reordering endpoints with atomic order index calculations and audit logging.
6. **Phase 6: Sprint Lifecycle, Epics & Timeline** (Completed)
   - Epic management system with custom color palettes, strategic goal tracking, and child story aggregations.
   - Real-time progress computation (`completed_issues / total_issues`, completed story points).
   - Visual Epic Roadmap view with horizontal Gantt time bars, live progress fills, and quick story provisioning.
   - Monthly Calendar view with task deadline indicators and overdue task visual warnings.
   - Interactive Project Timeline (Gantt-style) with flexible grouping (by Epic, by Sprint, by Assignee, or Flat), zoom scales, and dependency links.
7. **Phase 7: WebSockets & Collaboration** (Completed)
   - Django Channels real-time updates for issue status changes, comments, and in-app notifications.
   - JWT-authenticated WebSocket connection (`/ws/realtime/?token=...`) supporting user-level (`user_{id}`) and project-level (`project_{id}`) channels.
   - In-app Notification model with unread counters, mark as read, and mark all read capabilities.
   - Real-time notification dispatch on issue assignments, status transitions, and `@username` comment mentions.
   - Frontend `NotificationDropdown` in navbar with real-time badges, interactive popover, and direct issue modal navigation.
   - Real-time `useWebSocket` hook with automated reconnect and TanStack query cache invalidation on live events.
   - Project-wide and issue-specific `ActivityFeed` audit trail tracking user changes and timestamps.
8. **Phase 8: Dashboard, Reports & Analytics** (Completed)
   - Real-time Executive SaaS Dashboard featuring KPI metric cards (Total Projects, Tasks, Overdue, In Progress, Assigned to Me, Story Points).
   - Global multi-dimensional filters: Organization, Project switcher, and dynamic date ranges (`7d`, `30d`, `90d`, `year`).
   - Recharts Visualizations:
     - Donut Chart: Task priority distribution with urgency coloring.
     - Bar Chart: Issue types breakdown (Epics, Stories, Tasks, Bugs, Subtasks).
     - Horizontal Bar Chart: Lifecycle workflow status distribution.
   - Project Progress Matrix: Table displaying project keys, leads, and animated delivery progress bars with percentages.
   - Upcoming Deadlines Card: Priority badges, countdown dates, and one-click `IssueDetailModal` inspection.
   - Agile Reports Page (`/reports`):
     - Sprint Burndown Chart: Ideal line vs actual remaining points calculated day-by-day.
     - Sprint Velocity Chart: Committed vs completed points across past sprints with average velocity computation.
     - Team Workload: Stacked horizontal bars and capacity allocation table per team member.
     - Resolution Metrics: Cycle time and lead time calculation.
9. **Phase 9: Automated Testing, Security & Optimization** (Completed)
   - Comprehensive end-to-end integration test suite (`apps.common.tests`) covering the full SaaS lifecycle (Registration -> Project -> Issues -> Sprint Planning -> Worklogs -> Sprint Completion Rollover -> Analytics verification).
   - Strict cross-tenant isolation enforcement across all querysets (`ProjectViewSet`, `IssueViewSet`, `SprintViewSet`), preventing unauthorized object access even with spoofed `X-Organization-ID` headers.
   - File upload security validation: maximum 25MB file size limit and blocking of dangerous executable/script extensions (`.exe`, `.bat`, `.cmd`, `.sh`, `.vbs`, `.php`, etc.).
   - Rate limiting and API throttling configured via `AnonRateThrottle` and `UserRateThrottle`.
   - Query efficiency optimization reducing redundant prefetch overhead on issue and board listing views.
   - Frontend unit test runner via Node test runner validating calculation formulas, velocity averages, and burndown logic.
   - 26/26 backend test suite passing; frontend TypeScript build and unit tests passing 100%.
10. **Phase 10: Production Docker & Deployment** (Completed)
    - Production-grade multi-stage `Dockerfile.prod` for Frontend with Nginx Alpine static serving, gzip compression, and long-term asset caching.
    - Production `Dockerfile.prod` for Backend running non-root unprivileged `appuser` (UID 1000) with health checks and Daphne ASGI server.
    - Automated container migration and static assets collection via `backend/entrypoint.sh`.
    - Production orchestration `docker-compose.prod.yml` coordinating PostgreSQL 16 (with persistent volume & health checks), Redis 7 (with password authentication & AOF persistence), Django Daphne ASGI, Celery worker (4 concurrency), Celery Beat, and Nginx reverse proxy.
    - Reverse proxy routing for REST API (`/api/`), Django Admin (`/admin/`), and real-time WebSockets (`/ws/`).
    - Production environment configuration template `.env.production.example`.
    - Enterprise Operations Runbook `DEPLOYMENT.md` covering SSL/TLS termination, automated daily backups, disaster recovery, and logging.

---

## 8. Implemented API Endpoints (Phase 2 - Phase 8)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register/` | Register user + initial organization | No |
| `POST` | `/api/v1/auth/login/` | Authenticate with email/password & return tokens | No |
| `POST` | `/api/v1/auth/logout/` | Blacklist refresh token | Yes |
| `POST` | `/api/v1/auth/token/refresh/` | Issue new access token | No (Refresh Token) |
| `GET` | `/api/v1/auth/me/` | Fetch current user & organizations | Yes |
| `PATCH` | `/api/v1/auth/me/` | Update user profile | Yes |
| `POST` | `/api/v1/auth/change-password/` | Rotate password | Yes |
| `GET` | `/api/v1/organizations/` | List user's organizations | Yes |
| `POST` | `/api/v1/organizations/` | Create new organization | Yes |
| `GET` | `/api/v1/organizations/{id}/members/` | List members of organization | Yes |
| `POST` | `/api/v1/organizations/{id}/members/` | Invite member via email | Yes (Org Admin) |
| `PATCH` | `/api/v1/organizations/{id}/members/{id}/` | Update member role | Yes (Org Admin) |
| `DELETE` | `/api/v1/organizations/{id}/members/{id}/` | Remove member | Yes (Org Admin) |
| `GET` | `/api/v1/organizations/{id}/invitations/` | List pending invitations | Yes |
| `POST` | `/api/v1/organizations/invitations/accept/` | Accept invitation token | Yes |
| `GET` | `/api/v1/projects/` | List organization projects with search & filtering | Yes |
| `POST` | `/api/v1/projects/` | Create project with auto/custom key & lead | Yes |
| `GET` | `/api/v1/projects/{id}/` | Retrieve project details | Yes |
| `PATCH` | `/api/v1/projects/{id}/` | Update project configuration | Yes |
| `DELETE` | `/api/v1/projects/{id}/` | Delete project | Yes |
| `POST` | `/api/v1/projects/{id}/star/` | Toggle project starring | Yes |
| `POST` | `/api/v1/projects/{id}/archive/` | Toggle project archive state | Yes |
| `GET` | `/api/v1/projects/{id}/members/` | List project members | Yes |
| `POST` | `/api/v1/projects/{id}/members/` | Add member to project | Yes |
| `PATCH` | `/api/v1/projects/{id}/members/{id}/` | Update member project role | Yes |
| `DELETE` | `/api/v1/projects/{id}/members/{id}/` | Remove member from project | Yes |
| `GET` | `/api/v1/teams/` | List organization teams | Yes |
| `POST` | `/api/v1/teams/` | Create team with lead assignment | Yes |
| `GET` | `/api/v1/teams/{id}/` | Retrieve team details | Yes |
| `GET` | `/api/v1/teams/{id}/members/` | List team members | Yes |
| `POST` | `/api/v1/teams/{id}/members/` | Add member to team | Yes |
| `DELETE` | `/api/v1/teams/{id}/members/{id}/` | Remove member from team | Yes |
| `GET` | `/api/v1/workflows/statuses/` | List workflow statuses (by project or org) | Yes |
| `POST` | `/api/v1/workflows/statuses/` | Create custom workflow status | Yes |
| `GET` | `/api/v1/workflows/boards/` | List project boards & auto-provision default columns | Yes |
| `POST` | `/api/v1/workflows/boards/` | Create custom board | Yes |
| `POST` | `/api/v1/workflows/boards/{id}/columns/` | Add column to board | Yes |
| `PATCH` | `/api/v1/workflows/board-columns/{id}/` | Update column WIP limit, name, order | Yes |
| `DELETE` | `/api/v1/workflows/board-columns/{id}/` | Delete board column | Yes |
| `GET` | `/api/v1/sprints/` | List project sprints with story point aggregations | Yes |
| `POST` | `/api/v1/sprints/` | Create new sprint | Yes |
| `POST` | `/api/v1/sprints/{id}/start/` | Start planned sprint | Yes |
| `POST` | `/api/v1/sprints/{id}/complete/` | Complete active sprint with issue rollover | Yes |
| `GET` | `/api/v1/issues/` | Search & filter issues across projects and sprints | Yes |
| `POST` | `/api/v1/issues/` | Create issue with atomic key generation | Yes |
| `GET` | `/api/v1/issues/{id}/` | Retrieve full issue details with activity & links | Yes |
| `PATCH` | `/api/v1/issues/{id}/` | Update issue & log audit history | Yes |
| `DELETE` | `/api/v1/issues/{id}/` | Delete issue | Yes |
| `PATCH` | `/api/v1/issues/{id}/reorder/` | Reorder issue within/between columns & sprints | Yes |
| `POST` | `/api/v1/issues/bulk-reorder/` | Bulk update issue ordering indices | Yes |
| `GET` | `/api/v1/issues/epics/` | List project epics with child aggregations & progress % | Yes |
| `GET` | `/api/v1/issues/timeline/` | Retrieve issues formatted for Gantt timeline roadmap | Yes |
| `GET` | `/api/v1/issues/calendar/` | Retrieve scheduled tasks bounded by date interval | Yes |
| `POST` | `/api/v1/issues/{id}/assign-epic/` | Assign/unassign issue to epic with audit history | Yes |
| `GET` | `/api/v1/issues/activity/` | Stream project audit activity history | Yes |
| `GET` | `/api/v1/issues/{id}/comments/` | List issue comments | Yes |
| `POST` | `/api/v1/issues/{id}/comments/` | Add comment with @user mentions | Yes |
| `GET` | `/api/v1/issues/{id}/worklogs/` | List logged time records | Yes |
| `POST` | `/api/v1/issues/{id}/worklogs/` | Log time & increment issue counter | Yes |
| `GET` | `/api/v1/issues/{id}/history/` | View issue audit trail | Yes |
| `GET` | `/api/v1/issues/{id}/links/` | List directional issue links | Yes |
| `POST` | `/api/v1/issues/{id}/links/` | Create link (blocks, duplicates, relates) | Yes |
| `POST` | `/api/v1/issues/{id}/attachments/` | Upload file attachment | Yes |
| `GET` | `/api/v1/notifications/` | List user in-app notifications | Yes |
| `GET` | `/api/v1/notifications/unread-count/` | Count of unread user notifications | Yes |
| `POST` | `/api/v1/notifications/{id}/mark-read/` | Mark single notification as read | Yes |
| `POST` | `/api/v1/notifications/mark-all-read/` | Mark all notifications as read | Yes |
| `WS` | `/ws/realtime/?token=...` | Live WebSocket stream (user notifications, live board updates) | Yes (JWT Token) |
| `GET` | `/api/v1/analytics/dashboard/` | Real-time executive dashboard KPIs, distributions, deadlines & progress | Yes |
| `GET` | `/api/v1/analytics/reports/` | Agile reports: sprint burndown, velocity history, workload & lead times | Yes |

