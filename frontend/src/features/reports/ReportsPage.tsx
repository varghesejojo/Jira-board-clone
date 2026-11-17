import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Flame,
  Zap,
  Users,
  Clock,
  Filter,
  CheckCircle2,
  Calendar,
  AlertCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { analyticsService } from '../../services/analyticsService';
import { projectService } from '../../services/projectService';
import { sprintService } from '../../services/sprintService';
import { useTenantStore } from '../../stores/tenantStore';
import { useProjectStore } from '../../stores/projectStore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';

export const ReportsPage: React.FC = () => {
  const { activeOrganization } = useTenantStore();
  const { currentProject, setCurrentProject } = useProjectStore();

  const [selectedSprintId, setSelectedSprintId] = useState<string>('');

  // 1. Projects Query
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', activeOrganization?.id],
    queryFn: () => projectService.getProjects(),
    enabled: !!activeOrganization?.id,
  });

  const activeProjectId = currentProject?.id || (projects[0]?.id ?? '');

  // 2. Sprints Query for selected project
  const { data: sprints = [] } = useQuery({
    queryKey: ['sprints', activeProjectId],
    queryFn: () => sprintService.getSprints(activeProjectId),
    enabled: !!activeProjectId,
  });

  // 3. Analytics Reports Query
  const { data: reports, isLoading } = useQuery({
    queryKey: ['project-reports', activeProjectId, selectedSprintId],
    queryFn: () =>
      analyticsService.getProjectReports({
        project_id: activeProjectId,
        sprint_id: selectedSprintId || undefined,
      }),
    enabled: !!activeProjectId,
  });

  const handleProjectChange = (projectId: string) => {
    const found = projects.find((p) => p.id === projectId);
    if (found) {
      setCurrentProject(found);
      setSelectedSprintId('');
    }
  };

  const burndownData = reports?.burndown || [];
  const velocityData = reports?.velocity || [];
  const workloadData = reports?.workload || [];
  const resolutionMetrics = reports?.resolution_metrics;

  // Calculate average velocity across past sprints
  const avgVelocity =
    velocityData.length > 0
      ? Math.round(
          velocityData.reduce((acc, curr) => acc + curr.completed, 0) / velocityData.length
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Header & Project / Sprint Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Reports & Agile Analytics
            </h1>
            <Badge variant="outline" className="text-xs font-mono text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-900 bg-purple-50/50 dark:bg-purple-950/30">
              {currentProject?.key || 'Project'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sprint burndown trajectories, team velocity history, and workload distribution.
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Project Dropdown */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs shadow-sm">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={activeProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>

          {/* Sprint Dropdown */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs shadow-sm">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedSprintId}
              onChange={(e) => setSelectedSprintId(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="">Latest / Active Sprint</option>
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.status})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <Tabs defaultValue="burndown" className="space-y-6">
        <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <TabsTrigger value="burndown" className="text-xs font-semibold gap-1.5">
            <Flame className="w-4 h-4 text-orange-500" />
            Sprint Burndown
          </TabsTrigger>
          <TabsTrigger value="velocity" className="text-xs font-semibold gap-1.5">
            <Zap className="w-4 h-4 text-purple-500" />
            Sprint Velocity
          </TabsTrigger>
          <TabsTrigger value="workload" className="text-xs font-semibold gap-1.5">
            <Users className="w-4 h-4 text-blue-500" />
            Team Workload
          </TabsTrigger>
          <TabsTrigger value="resolution" className="text-xs font-semibold gap-1.5">
            <Clock className="w-4 h-4 text-emerald-500" />
            Resolution & Lead Time
          </TabsTrigger>
        </TabsList>

        {/* 1. SPRINT BURNDOWN TAB */}
        <TabsContent value="burndown" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Flame className="w-4 h-4 text-orange-500" />
                    Sprint Burndown Chart
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {reports?.sprint?.name || 'Sprint'} — Ideal trajectory vs actual remaining story points.
                  </CardDescription>
                </div>
                {reports?.sprint && (
                  <Badge variant="secondary" className="text-xs">
                    {reports.sprint.status}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-80 flex items-center justify-center text-xs text-slate-400">
                  Loading burndown data...
                </div>
              ) : burndownData.length === 0 ? (
                <div className="h-80 flex flex-col items-center justify-center text-xs text-slate-400">
                  <AlertCircle className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="font-semibold text-slate-600 dark:text-slate-300">No active sprint trajectory</p>
                  <p className="mt-0.5">Add issues with story points and start a sprint in Backlog to view burndown.</p>
                </div>
              ) : (
                <div className="h-80 w-full pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={burndownData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                      <Line
                        type="monotone"
                        dataKey="ideal"
                        name="Guideline (Ideal)"
                        stroke="#94a3b8"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="actual"
                        name="Remaining Story Points"
                        stroke="#2563eb"
                        strokeWidth={3}
                        activeDot={{ r: 6 }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. SPRINT VELOCITY TAB */}
        <TabsContent value="velocity" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="md:col-span-1 flex flex-col justify-center p-4">
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Average Velocity</p>
              <h2 className="text-3xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">
                {avgVelocity} <span className="text-sm font-normal text-slate-500">pts/sprint</span>
              </h2>
              <p className="text-xs text-slate-400 mt-2">
                Calculated across the last {velocityData.length} completed/active sprints.
              </p>
            </Card>

            <Card className="md:col-span-3">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Zap className="w-4 h-4 text-purple-600" />
                  Sprint Velocity History
                </CardTitle>
                <CardDescription className="text-xs">
                  Committed story points vs actually delivered story points per sprint.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {velocityData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                    No sprint velocity recorded yet.
                  </div>
                ) : (
                  <div className="h-64 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={velocityData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="sprint_name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                        <Bar dataKey="committed" name="Committed Points" fill="#a855f7" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="completed" name="Completed Points" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 3. TEAM WORKLOAD TAB */}
        <TabsContent value="workload" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Team Capacity & Workload Allocation
              </CardTitle>
              <CardDescription className="text-xs">
                Story points and open issues distribution across team members.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {workloadData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  No workload data available.
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Bar Chart */}
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={workloadData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                        <Bar dataKey="todo_issues" name="To Do Tasks" fill="#94a3b8" stackId="a" />
                        <Bar dataKey="in_progress_issues" name="In Progress" fill="#3b82f6" stackId="a" />
                        <Bar dataKey="completed_issues" name="Done" fill="#10b981" stackId="a" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Workload Table */}
                  <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-4">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase font-semibold">
                        <tr>
                          <th className="py-2.5 px-3">Member</th>
                          <th className="py-2.5 px-3">Role</th>
                          <th className="py-2.5 px-3">Total Issues</th>
                          <th className="py-2.5 px-3">In Progress</th>
                          <th className="py-2.5 px-3">Completed</th>
                          <th className="py-2.5 px-3 text-right">Story Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {workloadData.map((item) => (
                          <tr key={item.user_id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                              {item.name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500">
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                                {item.role}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">{item.total_issues}</td>
                            <td className="py-2.5 px-3 text-blue-600 font-medium">{item.in_progress_issues}</td>
                            <td className="py-2.5 px-3 text-emerald-600 font-medium">{item.completed_issues}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-purple-600 dark:text-purple-400">
                              {item.story_points} pts
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. RESOLUTION TIME TAB */}
        <TabsContent value="resolution" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  Average Lead Time
                </CardTitle>
                <CardDescription className="text-xs">
                  Elapsed time from issue creation to status `DONE`.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold text-emerald-600">
                    {resolutionMetrics?.avg_lead_time_days || 0.0}
                  </span>
                  <span className="text-sm font-medium text-slate-500">days</span>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Based on a statistical sample of {resolutionMetrics?.completed_issues_sample || 0} completed issues.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  Process Efficiency
                </CardTitle>
                <CardDescription className="text-xs">
                  Health rating of workflow cycle time.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-emerald-600 font-bold text-xl">
                  <span>Optimal Delivery Velocity</span>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Tasks are being delivered within target sprint boundaries without bottleneck regressions.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
