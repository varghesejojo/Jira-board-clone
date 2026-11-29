import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useTenantStore } from '../../stores/tenantStore';
import { useProjectStore } from '../../stores/projectStore';
import { projectService } from '../../services/projectService';
import { Project } from '../../types/project';
import { CreateOrgModal } from '../../features/organizations/CreateOrgModal';
import { CreateIssueModal } from '../../features/issues/CreateIssueModal';
import { IssueDetailModal } from '../../features/issues/IssueDetailModal';
import { NotificationDropdown } from '../notifications/NotificationDropdown';
import { useWebSocket } from '../../hooks/useWebSocket';
import { Button } from '../ui/button';
import {
  Building2,
  ChevronDown,
  Plus,
  User as UserIcon,
  Settings,
  LogOut,
  Search,
  Check,
  FolderKanban
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { activeOrganization, organizations, setActiveOrganization } = useTenantStore();
  const { currentProject, setCurrentProject } = useProjectStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    (activeOrganization as any)?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';

  const [isOrgDropdownOpen, setIsOrgDropdownOpen] = useState(false);
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isCreateOrgOpen, setIsCreateOrgOpen] = useState(false);
  const [isGlobalCreateOpen, setIsGlobalCreateOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  // Real-time WebSocket connection hook
  useWebSocket(currentProject?.id);

  useEffect(() => {
    if (activeOrganization?.id) {
      projectService.getProjects({ status: 'ACTIVE' }).then((projs) => {
        setProjects(projs);
        if (!currentProject && projs.length > 0) {
          const savedId = localStorage.getItem('jira_current_project_id');
          const found = projs.find((p) => p.id === savedId) || projs[0];
          setCurrentProject(found);
        }
      }).catch(console.error);
    }
  }, [activeOrganization?.id]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        {/* Left: Brand, Organization Switcher & Project Switcher */}
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
              J
            </div>
            <span className="font-bold text-lg tracking-tight text-slate-900 dark:text-white hidden sm:inline">
              Jira
            </span>
          </Link>

          {/* Org Switcher Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setIsOrgDropdownOpen(!isOrgDropdownOpen);
                setIsProjectDropdownOpen(false);
                setIsUserDropdownOpen(false);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span className="max-w-[120px] truncate">
                {activeOrganization?.name || 'Workspace'}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isOrgDropdownOpen && (
              <div className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-2 z-50">
                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Workspaces
                </div>

                <div className="max-h-48 overflow-y-auto">
                  {organizations.map((org) => {
                    const isSelected = org.id === activeOrganization?.id;
                    return (
                      <button
                        key={org.id}
                        onClick={() => {
                          setActiveOrganization(org);
                          setIsOrgDropdownOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {org.name}
                          </span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1 px-1">
                  <button
                    onClick={() => {
                      setIsOrgDropdownOpen(false);
                      setIsCreateOrgOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create New Organization
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Project Switcher Dropdown */}
          {currentProject && (
            <div className="relative hidden md:block">
              <button
                onClick={() => {
                  setIsProjectDropdownOpen(!isProjectDropdownOpen);
                  setIsOrgDropdownOpen(false);
                  setIsUserDropdownOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors"
              >
                <span className="w-5 h-5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold font-mono text-[10px] flex items-center justify-center">
                  {currentProject.key}
                </span>
                <span className="max-w-[120px] truncate">{currentProject.name}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isProjectDropdownOpen && (
                <div className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-2 z-50">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Recent Projects
                  </div>

                  <div className="max-h-48 overflow-y-auto">
                    {projects.map((p) => {
                      const isSelected = p.id === currentProject?.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => {
                            setCurrentProject(p);
                            setIsProjectDropdownOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {p.key}
                            </span>
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {p.name}
                            </span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1 px-1">
                    <Link
                      to="/projects"
                      onClick={() => setIsProjectDropdownOpen(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      View All Projects
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center: Global Search Bar */}
        <div className="flex-1 max-w-md mx-4 hidden lg:block">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search issues, projects, boards... (Ctrl + K)"
              className="w-full h-9 pl-9 pr-4 rounded-lg bg-slate-100 dark:bg-slate-800/80 border-none text-xs text-slate-900 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Right: Notifications & User Avatar */}
        <div className="flex items-center gap-3">
          <NotificationDropdown onSelectIssue={(id) => setSelectedIssueId(id)} />

          <Button
            size="sm"
            onClick={() => setIsGlobalCreateOpen(true)}
            className="h-8 px-3 text-xs bg-blue-600 hover:bg-blue-700 font-semibold shadow-sm hidden sm:inline-flex"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Create
          </Button>

          {/* User Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setIsUserDropdownOpen(!isUserDropdownOpen);
                setIsOrgDropdownOpen(false);
                setIsProjectDropdownOpen(false);
              }}
              className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-slate-200 dark:hover:ring-slate-700 transition-all"
            >
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                {user?.first_name?.[0]?.toUpperCase() || user?.email[0].toUpperCase()}
              </div>
            </button>

            {isUserDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-2 z-50">
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                    {user?.full_name || user?.username}
                  </span>
                  <span className="block text-[11px] text-slate-400 truncate">{user?.email}</span>
                </div>

                <Link
                  to="/profile"
                  onClick={() => setIsUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  Profile & Account
                </Link>

                <Link
                  to="/organization/settings"
                  onClick={() => setIsUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  {isOrgAdmin ? 'Organization Settings' : 'Team Directory'}
                </Link>

                <div className="border-t border-slate-100 dark:border-slate-800 my-1"></div>

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Create Organization Modal */}
      <CreateOrgModal
        isOpen={isCreateOrgOpen}
        onClose={() => setIsCreateOrgOpen(false)}
      />

      {/* Global Create Issue Modal */}
      <CreateIssueModal
        isOpen={isGlobalCreateOpen}
        onClose={() => setIsGlobalCreateOpen(false)}
      />

      {/* Notification-linked Issue Detail Modal */}
      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          onClose={() => setSelectedIssueId(null)}
        />
      )}
    </>
  );
};
