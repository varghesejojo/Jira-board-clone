import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthGuard } from './routes/AuthGuard';
import { GuestGuard } from './routes/GuestGuard';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { AcceptInvitePage } from './features/auth/AcceptInvitePage';
import { ProfilePage } from './features/auth/ProfilePage';
import { OrgSettingsPage } from './features/organizations/OrgSettingsPage';
import { ProjectsListPage } from './features/projects/ProjectsListPage';
import { ProjectDetailPage } from './features/projects/ProjectDetailPage';
import { IssuesListPage } from './features/issues/IssuesListPage';
import { KanbanBoardPage } from './features/boards/KanbanBoardPage';
import { BacklogPage } from './features/backlog/BacklogPage';
import { EpicRoadmapPage } from './features/epics/EpicRoadmapPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { TeamsPage } from './features/teams/TeamsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { AppLayout } from './components/layout/AppLayout';
import { useAuthStore } from './stores/authStore';
import { useTenantStore } from './stores/tenantStore';

export default function App() {
  const initAuth = useAuthStore((s) => s.initAuth);
  const initTenant = useTenantStore((s) => s.initTenant);

  useEffect(() => {
    initAuth();
    initTenant();
  }, [initAuth, initTenant]);

  return (
    <Routes>
      {/* Public Invitation Accept Route */}
      <Route path="/invite/accept" element={<AcceptInvitePage />} />

      {/* Public / Guest Routes */}
      <Route element={<GuestGuard />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Authenticated Protected Routes */}
      <Route element={<AuthGuard />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/organization/settings" element={<OrgSettingsPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          {/* Phase 3, 4, 5 & 6: Projects, Teams, Issues, Kanban Board, Backlog, Epics & Calendar */}
          <Route path="/projects" element={<ProjectsListPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/issues" element={<IssuesListPage />} />
          <Route path="/boards" element={<KanbanBoardPage />} />
          <Route path="/backlog" element={<BacklogPage />} />
          <Route path="/epics" element={<EpicRoadmapPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* Catch-all redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
