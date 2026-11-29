# End-to-End Functional Test Guide — Jira Clone Enterprise

A complete, chronological 12-step test guide to verify every feature, multi-tenant boundary, role-based access control (RBAC), and database operation from scratch.

---

## 📑 Test Suite Overview
* **Step 1:** Initial Registration & Organization Creation (Multi-Tenancy)
* **Step 2:** Project Creation (Scrum & Kanban Workspaces)
* **Step 3:** Team Management, Member Invitation & Direct Approval
* **Step 4:** Team Member Sign-In & Password Update (Self-Service)
* **Step 5:** RBAC Security & Permission Restrictions Audit
* **Step 6:** Issue Creation, Hierarchy & Collaborator Discussions
* **Step 7:** Sprint Planning & Backlog Management
* **Step 8:** Interactive Agile Boards (Drag-and-Drop)
* **Step 9:** Sprint Completion & Automatic Backlog Rollover
* **Step 10:** Epic Roadmap & Timeline Tracking
* **Step 11:** Calendar View & Reports Analytics
* **Step 12:** Database Inspection & Backup/Restore Verification

---

## Step 1: Initial Registration & Organization Creation (Multi-Tenancy)
**Goal:** Verify user onboarding and tenant organization initialization.

1. Navigate to: **[http://localhost:5173/register](http://localhost:5173/register)**
2. Fill in the form:
   * **First Name:** `Admin`
   * **Last Name:** `User`
   * **Work Email:** `admin@acme.com`
   * **Password:** `AdminPassword123!`
   * **Organization Name:** `Acme Corp`
3. Click **Complete Registration**.
4. **✅ Expected Verification:**
   * You are redirected into the Jira Dashboard (`/`).
   * Top-left organization switcher displays **Acme Corp**.
   * Top-right profile badge shows your user initials `A`.
   * Left navigation displays the administrative menu item **Org Settings**.

---

## Step 2: Project Creation (Scrum & Kanban Workspaces)
**Goal:** Verify dual agile methodology project initialization.

1. In the left sidebar, click **Projects** (`/projects`).
2. Click the blue **+ Create Project** button in the top right.
3. Create **Project 1 (Scrum)**:
   * **Project Name:** `Mobile Application`
   * **Project Key:** `MOB`
   * **Methodology:** Select `Scrum`
   * **Priority:** `High`
   * **Description:** `Core iOS & Android customer mobile app.`
   * Click **Create Project**.
4. Click **+ Create Project** again to create **Project 2 (Kanban)**:
   * **Project Name:** `Customer Support`
   * **Project Key:** `SUP`
   * **Methodology:** Select `Kanban`
   * **Priority:** `Medium`
   * Click **Create Project**.
5. **✅ Expected Verification:**
   * Both `MOB` and `SUP` appear in your projects table.
   * Clicking `Mobile Application` sets `MOB` as your active workspace in the top navbar.

---

## Step 3: Team Management, Member Invitation & Direct Approval
**Goal:** Test department squads, invitation tokens, and direct approval auto-provisioning.

1. In the left sidebar, click **Teams** (`/teams`).
2. Click **+ Create Team**:
   * **Team Name:** `Mobile Core Team`
   * **Description:** `Cross-functional squad for mobile delivery.`
   * **Team Lead:** Select `Admin User`
   * Click **Create Team**.
3. In the left sidebar, click **Org Settings** (`/organization/settings`).
4. Click **+ Invite Member**:
   * **Email Address:** `developer@acme.com`
   * **Assigned Role:** `Member (Full Access)`
   * Click **Send Invitation**.
5. Under **Pending Invitations**, locate `developer@acme.com`:
   * Click the green **Direct Approve** button.
6. **✅ Expected Verification:**
   * A green banner appears at the top:
     > *"Invitation approved! Account provisioned for developer@acme.com. Temporary password: TempPassword123!"*
   * `developer@acme.com` immediately moves into the **Organization Members** table above.
7. Return to **Teams** (`/teams`):
   * On the **Mobile Core Team** card, click the **+ Add** button.
   * Select `developer@acme.com`, role `Member`, and click **Add Member**.
   * Both `Admin User` (Lead) and `developer@acme.com` (Member) are visible on the team card.

---

## Step 4: Team Member Sign-In & Password Update (Self-Service) 
**Goal:** Verify provisioned user authentication and self-service password update.

1. Click the top-right user avatar `A` → click **Sign Out**.
2. On the sign-in page (**[http://localhost:5173/login](http://localhost:5173/login)**):
   * **Email:** `developer@acme.com`
   * **Password:** `TempPassword123!`
   * Click **Sign In**.
3. **✅ Expected Verification:**
   * You log in successfully and land on the Dashboard.
   * Top-right avatar shows initial `D` (or `developer`).
4. Click the avatar icon → click **Profile & Account** (`/profile`).
5. On the **Security & Password** card on the right:
   * **Current Password:** `TempPassword123!`
   * **New Password:** `DeveloperNewPass123!`
   * **Confirm New Password:** `DeveloperNewPass123!`
   * Click **Change Password**.
6. **✅ Expected Verification:**
   * Green alert: *"Password changed successfully."*
   * User can now sign in using their new personal password.

---

## Step 5: RBAC Security & Permission Restrictions Audit 
**Goal:** Confirm strict role-based access control prevents regular members from unauthorized actions.

*(Remain logged in as `developer@acme.com`)*

1. Check the left sidebar:
   * **✅ Verification:** The menu item is automatically labeled **Team Directory** (instead of *Org Settings*).
2. Click **Team Directory** (`/organization/settings`):
   * **✅ Verification:** 
     * The `+ Invite Member` button is **hidden**.
     * Member roles are displayed as read-only text (no dropdown selector).
     * Member trash delete icons are **hidden**.
     * The `Pending Invitations` management card is **hidden**.
3. Click **Teams** (`/teams`):
   * **✅ Verification:** 
     * The `+ Create Team` header button is **hidden**.
     * On the `Mobile Core Team` card, the `+ Add` button is **hidden** (since Developer is not the Team Lead).
     * Member trash delete icons are **hidden**.
4. Click **Projects** (`/projects`):
   * **✅ Verification:** 
     * The `+ Create Project` button is **hidden**.
5. Click on project `Mobile Application` (`/projects/:id`):
   * **✅ Verification:** 
     * `Archive Project` and `Add Member` buttons are **hidden**.
     * Project General Settings fields are **read-only / disabled**, and the `Save Settings` button is **hidden**.
     * Member action column and delete trash icons are **hidden**.

*(Log out and log back in as `admin@acme.com` / `AdminPassword123!` to continue full testing).*

---

 
## Step 6: Issue Creation, Hierarchy & Collaborator Discussions
**Goal:** Verify Jira task taxonomy (Epic, Story, Bug, Task), story estimation, and activity feed.

1. Click the blue **+ Create** button in the top navigation bar.
2. **Create Parent Epic (MOB-1):**
   * **Project:** `Mobile Application (MOB)`
   * **Issue Type:** `Epic`
   * **Title:** `User Authentication & Biometrics Module`
   * **Priority:** `Highest`
   * **Story Points:** `13`
   * Click **Create Issue**.
3. **Create Standard Tasks linked to the Project:**
   * Click **+ Create** again:
     * **Type:** `Story` | **Title:** `FaceID and TouchID Keychain Authentication` | **Points:** `5` | **Priority:** `High` | **Assignee:** `developer@acme.com`
     * Generates `MOB-2`.
   * Click **+ Create** again:
     * **Type:** `Bug` | **Title:** `Login button unresponsive on network timeout` | **Points:** `3` | **Priority:** `Highest` | **Assignee:** `Admin User`
     * Generates `MOB-3`.
   * Click **+ Create** again:
     * **Type:** `Task` | **Title:** `Configure APNS and Firebase Push Notification Keys` | **Points:** `2` | **Priority:** `Medium`
     * Generates `MOB-4`.
4. **Test Issue Details, Comments & Activity:**
   * In the left sidebar, click **Issues** (`/issues`).
   * Click on `MOB-2` (`FaceID and TouchID Keychain Authentication`).
   * Add a comment: *"FaceID library integrated, writing local keychain fallback test."*
   * Click **Post Comment**.
   * **✅ Expected Verification:** The comment appears in the discussion stream, and the **Activity Feed** tab logs the update timestamp.

---

## Step 7: Sprint Planning & Backlog Management
**Goal:** Verify sprint lifecycle (Planning → Active) and issue allocation.

1. In the left sidebar, click **Backlog** (`/backlog`).
2. Notice all issues (`MOB-1` through `MOB-4`) are located in the **Backlog** section.
3. Click **Create Sprint**:
   * Creates `MOB Sprint 1` with status `PLANNING`.
4. Move issues into the Sprint:
   * Drag or use the sprint move action to place `MOB-2`, `MOB-3`, and `MOB-4` into `MOB Sprint 1`.
   * Leave `MOB-1` (the Epic) in the Backlog.
5. Click **Start Sprint**:
   * **Sprint Name:** `Sprint 1 - Core Auth & Notifications`
   * **Duration:** `2 weeks`
   * **Sprint Goal:** `Complete biometric security and push notifications baseline.`
   * Click **Start Sprint**.
6. **✅ Expected Verification:**
   * `MOB Sprint 1` turns status to `ACTIVE`.
   * Story point badge displays `10 Points` allocated.

---

## Step 8: Interactive Agile Boards (Drag-and-Drop)
**Goal:** Verify real-time Kanban & Scrum board state management and search filtering.

1. In the left sidebar, click **Boards** (`/boards`).
2. Notice the 4 agile columns:
   * **To Do** | **In Progress** | **In Review** | **Done**
3. **Test Drag-and-Drop:**
   * Drag `MOB-2` from **To Do** → **In Progress**.
   * Drag `MOB-3` from **To Do** → **In Progress** → **In Review** → **Done**.
4. **Test Search & Filters:**
   * In the search input at the top of the board, type `FaceID`.
   * **✅ Verification:** Only `MOB-2` remains visible.
   * Clear the search and filter by priority: select `Highest`.
   * **✅ Verification:** Only `MOB-3` is shown. Clear the filter.

---

## Step 9: Sprint Completion & Automatic Backlog Rollover
**Goal:** Test sprint closing modal and rollover of unfinished work.

1. In **Boards** or **Backlog**, click the green **Complete Sprint** button on `Sprint 1`.
2. A confirmation dialog appears summarizing the sprint:
   * **1 Completed Issue** (`MOB-3`)
   * **2 Uncompleted Issues** (`MOB-2`, `MOB-4`)
3. Select **Move open issues to:** `Backlog`.
4. Click **Complete Sprint**.
5. **✅ Expected Verification:**
   * Sprint 1 status changes to `COMPLETED`.
   * `MOB-3` is marked resolved.
   * `MOB-2` and `MOB-4` are cleanly returned to the **Backlog** section for future sprint planning.

---

## Step 10: Epic Roadmap & Timeline Tracking
**Goal:** Verify visual roadmap progression based on child story deliverables.

1. In the left sidebar, click **Epics & Roadmap** (`/epics`).
2. Inspect the roadmap timeline:
   * Locate the bar for `MOB-1` (*User Authentication & Biometrics Module*).
3. **✅ Expected Verification:**
   * The visual Gantt/timeline bar reflects the scheduled dates.
   * The progress indicator dynamically calculates and displays completion status based on closed issues.

---

## Step 11: Calendar View & Reports Analytics
**Goal:** Verify due-date plotting and automated agile metrics calculation.

1. In the left sidebar, click **Calendar** (`/calendar`):
   * Switch between **Month** and **Week** views.
   * **✅ Verification:** Issues with deadlines appear on their scheduled days. Clicking an issue opens its detail drawer.
2. In the left sidebar, click **Reports & Analytics** (`/reports`):
   * **Burndown Chart:** Inspect the ideal guideline line vs. actual remaining story points.
   * **Velocity Chart:** Displays completed story points for Sprint 1.
   * **Priority & Workload Distribution:** View the interactive pie and bar charts showing task distribution across assignees.

---

## Step 12: Database Inspection & Backup/Restore Verification
**Goal:** Verify data persistence inside Docker PostgreSQL and test disaster recovery scripts.

1. **Verify tables and users inside PostgreSQL:**
   Open PowerShell and run:
   ```powershell
   docker compose exec postgres psql -U jira_user -d jira_clone -c "SELECT email, first_name, last_name, is_active FROM auth_users;"
   ```
   * **✅ Verification:** Both `admin@acme.com` and `developer@acme.com` are listed in the table.
2. **Take a Live Backup:**
   In PowerShell, run:
   ```powershell
   .\backup_db.ps1
   ```
   * **✅ Verification:** Backup completes and outputs:
     `Success! Database backup saved to: backups/jira_db_YYYYMMDD_HHMMSS.sql and latest_backup.sql`.
3. **Test Database Restore:**
   In PowerShell, run:
   ```powershell
   .\restore_db.ps1
   ```
   * **✅ Verification:** Outputs `Success! Database has been restored from backup.`
   * Refresh **[http://localhost:5173](http://localhost:5173)** in your browser — all organizations, projects, teams, and issues are intact!

---

## 🎉 Test Suite Completion Sign-Off

When all 12 steps pass successfully:
* Multi-tenancy and data isolation are working.
* Scrum and Kanban methodology are operational.
* User provisioning and self-service password management are functional.
* RBAC boundaries are strictly enforced.
* Sprints, boards, and drag-and-drop are responsive.
* Backup and recovery scripts are verified.
