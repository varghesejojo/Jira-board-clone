import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  KanbanSquare,
  ListTodo,
  Layers,
  Calendar,
  Users2,
  Building2,
  PieChart
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useTenantStore } from '../../stores/tenantStore';

interface SidebarProps {
  collapsed?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = () => {
  const { activeOrganization } = useTenantStore();
  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    activeOrganization?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
    { label: 'Projects', icon: FolderKanban, path: '/projects' },
    { label: 'Issues', icon: ListTodo, path: '/issues' },
    { label: 'Boards', icon: KanbanSquare, path: '/boards' },
    { label: 'Backlog', icon: Layers, path: '/backlog' },
    { label: 'Epics & Roadmap', icon: Layers, path: '/epics' },
    { label: 'Calendar', icon: Calendar, path: '/calendar' },
    { label: 'Reports & Analytics', icon: PieChart, path: '/reports' },
    { label: 'Teams', icon: Users2, path: '/teams' },
    { label: isOrgAdmin ? 'Org Settings' : 'Team Directory', icon: Building2, path: '/organization/settings' },
  ];

  return (
    <aside className="w-60 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col shrink-0 h-[calc(100vh-3.5rem)] sticky top-14 select-none">
      <div className="p-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 py-2">
          Planning & Tracking
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all',
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto p-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
        <div className="flex items-center justify-between">
          <span>Enterprise SaaS</span>
          <span className="font-mono text-[10px] bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded">v1.0.0</span>
        </div>
      </div>
    </aside>
  );
};
