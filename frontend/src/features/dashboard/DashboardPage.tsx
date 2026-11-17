import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UserCheck,
  TrendingUp,
  Calendar,
  Filter,
  Layers,
  Sparkles,
  ChevronRight,
  Target
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { analyticsService } from '../../services/analyticsService';
import { projectService } from '../../services/projectService';
import { useAuthStore } from '../../stores/authStore';
import { useTenantStore } from '../../stores/tenantStore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { IssueDetailModal } from '../issues/IssueDetailModal';

const PRIORITY_COLORS: Record<string, string> = {
  HIGHEST: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#f59e0b',
  LOW: '#10b981',
  LOWEST: '#64748b',
};

const TYPE_COLORS: Record<string, string> = {
  EPIC: '#8b5cf6',
  STORY: '#10b981',
  TASK: '#3b82f6',
  BUG: '#ef4444',
  SUBTASK: '#64748b',
};

export const DashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const { activeOrganization } = useTenantStore();

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [dateRange, setDateRange] = useState<string>('30d');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  // Fetch projects list for filter dropdown
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', activeOrganization?.id],
    queryFn: () => projectService.getProjects(),
    enabled: !!activeOrganization?.id,
  });

  // Fetch Dashboard Analytics
  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard-analytics', activeOrganization?.id, selectedProjectId, dateRange],
    queryFn: () =>
      analyticsService.getDashboardAnalytics({
        project_id: selectedProjectId || undefined,
        date_range: dateRange,
      }),
    enabled: !!activeOrganization?.id,
  });

  const summary = dashboard?.summary;

  return (
    <div className="space-y-8">
      {/* Top Welcome & Context Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Executive Dashboard
            </h1>
            <Badge variant="outline" className="text-xs font-mono text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30">
              {activeOrganization?.name || 'Workspace'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Welcome back, {user?.first_name || 'Collaborator'}! Real-time project metrics, team distribution, and upcoming delivery deadlines.
          </p>
        </div>

        {/* Global Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs shadow-sm">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs shadow-sm">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="year">Past Year</option>
            </select>
          </div>

          <Link to="/reports">
            <Button size="sm" variant="outline" className="h-8 text-xs font-semibold gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
              Agile Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        {/* Total Projects */}
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Projects</p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {isLoading ? '...' : summary?.total_projects || 0}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Active workspaces</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600">
              <FolderKanban className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        {/* Total Tasks & Completion */}
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Tasks</p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {isLoading ? '...' : summary?.total_tasks || 0}
              </h3>
              <span className="text-[11px] text-emerald-600 font-medium">
                {summary?.completion_rate || 0}% completed
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        {/* In Progress Tasks */}
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">In Progress</p>
              <h3 className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {isLoading ? '...' : summary?.in_progress_tasks || 0}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Actively worked on</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600">
              <Clock className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        {/* Overdue Tasks */}
        <Card className="hover:shadow-md transition-shadow border-red-100 dark:border-red-950/50">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-red-600 uppercase tracking-wider">Overdue</p>
              <h3 className="text-2xl font-bold text-red-600 mt-1">
                {isLoading ? '...' : summary?.overdue_tasks || 0}
              </h3>
              <p className="text-[11px] text-red-500/80 mt-0.5">Past deadline</p>
            </div>
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        {/* Assigned to Me */}
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">My Open Tasks</p>
              <h3 className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                {isLoading ? '...' : summary?.assigned_to_me || 0}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Assigned to you</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600">
              <UserCheck className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        {/* Story Points Burn */}
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Story Points</p>
              <h3 className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                {isLoading ? '...' : `${summary?.completed_story_points || 0}/${summary?.total_story_points || 0}`}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Points delivered</p>
            </div>
            <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600">
              <Target className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Visual Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Task Priority Distribution Donut */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Task Priority Breakdown</span>
              <Layers className="w-4 h-4 text-slate-400" />
            </CardTitle>
            <CardDescription className="text-xs">Distribution of issue urgency levels</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {dashboard?.priority_distribution?.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No priority data recorded
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dashboard?.priority_distribution || []}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={3}
                    >
                      {dashboard?.priority_distribution.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={PRIORITY_COLORS[entry.priority] || '#94a3b8'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: any, name: any) => [`${value} tasks`, `${name}`]}
                      contentStyle={{ borderRadius: '8px', fontSize: '11px' }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Task Type Distribution Bar Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Issue Types</span>
              <Sparkles className="w-4 h-4 text-slate-400" />
            </CardTitle>
            <CardDescription className="text-xs">Stories, Tasks, Bugs & Epics</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {dashboard?.type_distribution?.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No task type records
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboard?.type_distribution || []}>
                    <XAxis dataKey="type" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {dashboard?.type_distribution.map((entry, index) => (
                        <Cell
                          key={`bar-${index}`}
                          fill={TYPE_COLORS[entry.type] || '#3b82f6'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Workflow Status Flow</span>
              <CheckCircle2 className="w-4 h-4 text-slate-400" />
            </CardTitle>
            <CardDescription className="text-xs">Count of tasks in each lifecycle state</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {dashboard?.status_distribution?.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No active workflow tasks
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dashboard?.status_distribution || []}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                  >
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                    <YAxis dataKey="status" type="category" width={80} tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                    <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Project Progress Matrix & Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Project Progress Matrix (2 Cols) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-blue-600" />
                Project Progress Matrix
              </span>
              <Link to="/projects" className="text-xs text-blue-600 hover:underline flex items-center">
                All Projects <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </CardTitle>
            <CardDescription className="text-xs">
              Delivery progress, issue completion percentages, and project leads.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard?.project_progress?.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No projects found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Project</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Lead</th>
                      <th className="py-2.5 px-3">Completion</th>
                      <th className="py-2.5 px-3 text-right">Tasks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dashboard?.project_progress.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3 px-3">
                          <Link to={`/projects/${p.id}`} className="font-semibold text-slate-900 dark:text-white hover:text-blue-600 flex items-center gap-1.5">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold">
                              {p.key}
                            </span>
                            <span>{p.name}</span>
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                            {p.project_type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {p.lead_name}
                        </td>
                        <td className="py-3 px-3 w-44">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full transition-all duration-500"
                                style={{ width: `${p.progress_percentage}%` }}
                              />
                            </div>
                            <span className="font-semibold text-[11px] text-slate-700 dark:text-slate-300 w-9 text-right">
                              {p.progress_percentage}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-slate-700 dark:text-slate-300">
                          {p.completed_issues}/{p.total_issues}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Deadlines (1 Col) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              Upcoming Deadlines
            </CardTitle>
            <CardDescription className="text-xs">
              Urgent tasks requiring completion
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard?.upcoming_deadlines?.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No upcoming deadlines in the near horizon.
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard?.upcoming_deadlines.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setSelectedIssueId(task.id)}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 cursor-pointer transition text-xs"
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-mono text-[10px] font-bold text-blue-600 dark:text-blue-400">
                        {task.key}
                      </span>
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded uppercase"
                        style={{
                          backgroundColor: `${PRIORITY_COLORS[task.priority] || '#64748b'}20`,
                          color: PRIORITY_COLORS[task.priority] || '#64748b',
                        }}
                      >
                        {task.priority}
                      </span>
                    </div>

                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {task.title}
                    </p>

                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/60 text-[10px] text-slate-400">
                      <span>Due {task.due_date}</span>
                      <span className="text-slate-600 dark:text-slate-300">{task.assignee_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Issue Detail Modal for quick inspection */}
      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          onClose={() => setSelectedIssueId(null)}
        />
      )}
    </div>
  );
};
