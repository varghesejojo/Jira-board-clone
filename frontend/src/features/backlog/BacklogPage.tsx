import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Play,
  CheckCircle2,
  Plus,
  Search,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/projectStore';
import { useAuthStore } from '../../stores/authStore';
import { useTenantStore } from '../../stores/tenantStore';
import { projectService } from '../../services/projectService';
import { sprintService } from '../../services/sprintService';
import { issueService } from '../../services/issueService';
import { Sprint, CreateSprintPayload } from '../../types/board';
import { Issue, IssueType } from '../../types/issue';
import { renderIssueTypeIcon, renderPriorityIcon } from '../../utils/issueIcons';
import { IssueDetailModal } from '../issues/IssueDetailModal';
import { cn } from '../../utils/cn';

export const BacklogPage: React.FC = () => {
  const queryClient = useQueryClient();
  const currentProject = useProjectStore((s) => s.currentProject);
  const setCurrentProject = useProjectStore((s) => s.setCurrentProject);
  const { user } = useAuthStore();
  const { activeOrganization } = useTenantStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    (activeOrganization as any)?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';
  const isProjectLead =
    currentProject?.lead?.id === user?.id ||
    (currentProject as any)?.user_role === 'PROJECT_LEAD' ||
    (currentProject as any)?.user_role === 'PROJECT_MANAGER';
  const canManageSprints = isOrgAdmin || isProjectLead;

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);

  // Sprint Modals
  const [createSprintModalOpen, setCreateSprintModalOpen] = useState(false);
  const [completeSprintModalOpen, setCompleteSprintModalOpen] = useState<Sprint | null>(null);

  // Quick Backlog create input
  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState<IssueType>('STORY');

  // New Sprint Form state
  const [sprintName, setSprintName] = useState('');
  const [sprintGoal, setSprintGoal] = useState('');
  const [sprintDurationWeeks, setSprintDurationWeeks] = useState(2);

  // 1. Projects
  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectService.getProjects(),
  });

  useEffect(() => {
    if (!currentProject && projects.length > 0) {
      setCurrentProject(projects[0]);
    }
  }, [currentProject, projects, setCurrentProject]);

  const activeProjectId = currentProject?.id || (projects.length > 0 ? projects[0].id : null);

  // 2. Sprints
  const {
    data: sprints = [],
    refetch: refetchSprints,
  } = useQuery({
    queryKey: ['sprints', activeProjectId],
    queryFn: () => (activeProjectId ? sprintService.getSprints(activeProjectId) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  // 3. Issues
  const {
    data: allIssues = [],
    refetch: refetchIssues,
  } = useQuery({
    queryKey: ['issues', activeProjectId],
    queryFn: () => (activeProjectId ? issueService.getIssues({ project: activeProjectId }) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  // Segregate issues: sprint issues vs backlog issues
  const { sprintIssuesMap, backlogIssues } = useMemo(() => {
    const map: Record<string, Issue[]> = {};
    const backlog: Issue[] = [];

    for (const sprint of sprints) {
      map[sprint.id] = [];
    }

    for (const issue of allIssues) {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!issue.key.toLowerCase().includes(q) && !issue.title.toLowerCase().includes(q)) {
          continue;
        }
      }

      if (issue.sprint && map[issue.sprint]) {
        map[issue.sprint].push(issue);
      } else {
        backlog.push(issue);
      }
    }

    return { sprintIssuesMap: map, backlogIssues: backlog };
  }, [sprints, allIssues, searchQuery]);

  // Mutations
  const createSprintMutation = useMutation({
    mutationFn: (data: CreateSprintPayload) => sprintService.createSprint(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprints', activeProjectId] });
      setCreateSprintModalOpen(false);
      setSprintName('');
      setSprintGoal('');
      toast.success('Sprint created successfully.');
    },
    onError: () => {
      toast.error('Failed to create sprint.');
    },
  });

  const startSprintMutation = useMutation({
    mutationFn: (variables: { id: string; start_date?: string; end_date?: string }) =>
      sprintService.startSprint(variables.id, {
        start_date: variables.start_date,
        end_date: variables.end_date,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sprints', activeProjectId] });
      toast.success(res.sprint ? `Started sprint ${res.sprint.name}` : 'Sprint started successfully.');
    },
    onError: () => {
      toast.error('Failed to start sprint.');
    },
  });

  const completeSprintMutation = useMutation({
    mutationFn: (variables: { id: string; move_to_sprint_id?: string | null }) =>
      sprintService.completeSprint(variables.id, {
        move_to_sprint_id: variables.move_to_sprint_id,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sprints', activeProjectId] });
      queryClient.invalidateQueries({ queryKey: ['issues', activeProjectId] });
      setCompleteSprintModalOpen(null);
      toast.success(res.sprint ? `Completed sprint ${res.sprint.name}` : 'Sprint completed successfully.');
    },
    onError: () => {
      toast.error('Failed to complete sprint.');
    },
  });

  const moveIssueMutation = useMutation({
    mutationFn: (variables: { issueId: string; sprintId: string | null }) =>
      issueService.reorderIssue(variables.issueId, { sprint_id: variables.sprintId }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['issues', activeProjectId] });
      queryClient.invalidateQueries({ queryKey: ['sprints', activeProjectId] });
      const dest = res.issue.sprint_name || 'Backlog';
      toast.success(`Moved ${res.issue.key} to ${dest}`);
    },
    onError: () => {
      toast.error('Failed to move issue.');
    },
  });

  const quickCreateMutation = useMutation({
    mutationFn: (title: string) =>
      issueService.createIssue({
        project_id: activeProjectId!,
        title,
        issue_type: quickType,
        priority: 'MEDIUM',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['issues', activeProjectId] });
      setQuickTitle('');
      toast.success(`Created ${res.issue.key} in Backlog.`);
    },
    onError: () => {
      toast.error('Failed to create issue.');
    },
  });

  const handleCreateSprint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProjectId) return;
    const name = sprintName.trim() || `Sprint ${sprints.length + 1}`;
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + sprintDurationWeeks * 7);

    createSprintMutation.mutate({
      project_id: activeProjectId,
      name,
      goal: sprintGoal.trim(),
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    });
  };

  const handleStartSprintSubmit = (sprint: Sprint) => {
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + 14);

    startSprintMutation.mutate({
      id: sprint.id,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    });
  };

  const totalBacklogPoints = useMemo(() => {
    return backlogIssues.reduce((sum, i) => sum + (i.story_points || 0), 0);
  }, [backlogIssues]);

  if (loadingProjects) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading Backlog...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-3.5rem)] overflow-y-auto bg-slate-50 dark:bg-slate-950">
      {/* Top Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-10 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <select
              value={currentProject?.id || ''}
              onChange={(e) => {
                const p = projects.find((proj) => proj.id === e.target.value);
                if (p) setCurrentProject(p);
              }}
              className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm rounded-lg px-3 py-1.5 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>

            <span className="text-slate-300 dark:text-slate-700">|</span>

            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>Backlog & Sprint Planning</span>
              </h1>
            </div>
          </div>

          {canManageSprints && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setSprintName(`Sprint ${sprints.length + 1}`);
                  setCreateSprintModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Sprint</span>
              </button>
            </div>
          )}
        </div>

        {/* Search */}
        <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter backlog issues..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <span className="text-xs text-slate-400 ml-auto">
            {sprints.length} Sprints • {allIssues.length} Total Issues
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* SPRINTS SECTION */}
        {sprints.map((sprint) => {
          const issues = sprintIssuesMap[sprint.id] || [];
          const isActive = sprint.status === 'ACTIVE';
          const isCompleted = sprint.status === 'COMPLETED';

          return (
            <div
              key={sprint.id}
              className={cn(
                'bg-white dark:bg-slate-900 rounded-xl border transition-all shadow-xs overflow-hidden',
                isActive
                  ? 'border-blue-500/80 dark:border-blue-600/80 ring-2 ring-blue-500/10'
                  : 'border-slate-200 dark:border-slate-800'
              )}
            >
              {/* Sprint Header */}
              <div className="p-4 bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">{sprint.name}</h3>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
                        isActive
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          : isCompleted
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                      )}
                    >
                      {sprint.status}
                    </span>
                  </div>

                  {sprint.goal && (
                    <span className="text-xs text-slate-500 italic max-w-sm truncate hidden md:inline">
                      "{sprint.goal}"
                    </span>
                  )}
                </div>

                {/* Story Points & Actions */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      title="To Do Points"
                    >
                      {sprint.todo_story_points || 0}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                      title="In Progress Points"
                    >
                      {sprint.in_progress_story_points || 0}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                      title="Done Points"
                    >
                      {sprint.done_story_points || 0}
                    </span>
                  </div>

                  {canManageSprints && sprint.status === 'PLANNING' && (
                    <button
                      onClick={() => handleStartSprintSubmit(sprint)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>Start Sprint</span>
                    </button>
                  )}

                  {canManageSprints && sprint.status === 'ACTIVE' && (
                    <button
                      onClick={() => setCompleteSprintModalOpen(sprint)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Complete Sprint</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sprint Issues List */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {issues.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Plan this sprint by dragging issues from the backlog or moving them here.
                  </div>
                ) : (
                  issues.map((issue) => (
                    <div
                      key={issue.id}
                      onClick={() => setSelectedIssue(issue)}
                      className="p-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 cursor-pointer transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderIssueTypeIcon(issue.issue_type, 'w-3.5 h-3.5')}
                        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                          {issue.key}
                        </span>
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {issue.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            backgroundColor: `${issue.status?.color || '#0052CC'}15`,
                            color: issue.status?.color || '#0052CC',
                          }}
                        >
                          {issue.status?.name}
                        </span>

                        {issue.story_points !== null && issue.story_points !== undefined && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                            {issue.story_points}
                          </span>
                        )}

                        <span title={`Priority: ${issue.priority}`}>
                          {renderPriorityIcon(issue.priority, 'w-3.5 h-3.5')}
                        </span>

                        {issue.assignee ? (
                          <div
                            className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[9px] flex items-center justify-center"
                            title={`Assigned to ${issue.assignee.first_name || issue.assignee.username}`}
                          >
                            {(issue.assignee.first_name?.[0] || issue.assignee.username?.[0] || 'U').toUpperCase()}
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[10px] text-slate-400">
                            -
                          </div>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveIssueMutation.mutate({ issueId: issue.id, sprintId: null });
                          }}
                          className="text-[10px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity px-1 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                        >
                          Move to Backlog
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}

        {/* PRODUCT BACKLOG SECTION */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {/* Backlog Header */}
          <div className="p-4 bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Backlog</h3>
              <span className="text-xs text-slate-400">
                ({backlogIssues.length} issues • {totalBacklogPoints} story points)
              </span>
            </div>

            <div className="flex items-center gap-2">
              {sprints.length > 0 && (
                <span className="text-xs text-slate-400 hidden sm:inline">
                  Select a sprint from an issue row to assign it
                </span>
              )}
            </div>
          </div>

          {/* Quick inline issue creator */}
          <div className="p-3 bg-slate-50/30 dark:bg-slate-900/30 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <select
              value={quickType}
              onChange={(e) => setQuickType(e.target.value as IssueType)}
              className="text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 focus:outline-none"
            >
              <option value="STORY">Story</option>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
            </select>

            <input
              type="text"
              placeholder="What needs to be done? Press Enter to quickly add to Backlog..."
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickTitle.trim()) {
                  quickCreateMutation.mutate(quickTitle.trim());
                }
              }}
              className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <button
              disabled={!quickTitle.trim() || quickCreateMutation.isPending}
              onClick={() => quickCreateMutation.mutate(quickTitle.trim())}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs disabled:opacity-40 transition-colors cursor-pointer"
            >
              Add
            </button>
          </div>

          {/* Backlog Issues List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {backlogIssues.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Backlog is currently empty. Add your product items above to begin planning.
              </div>
            ) : (
              backlogIssues.map((issue) => (
                <div
                  key={issue.id}
                  onClick={() => setSelectedIssue(issue)}
                  className="p-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 cursor-pointer transition-colors group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderIssueTypeIcon(issue.issue_type, 'w-3.5 h-3.5')}
                    <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      {issue.key}
                    </span>
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {issue.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: `${issue.status?.color || '#6B778C'}15`,
                        color: issue.status?.color || '#6B778C',
                      }}
                    >
                      {issue.status?.name}
                    </span>

                    {issue.story_points !== null && issue.story_points !== undefined && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                        {issue.story_points}
                      </span>
                    )}

                    <span title={`Priority: ${issue.priority}`}>
                      {renderPriorityIcon(issue.priority, 'w-3.5 h-3.5')}
                    </span>

                    {issue.assignee ? (
                      <div
                        className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[9px] flex items-center justify-center"
                        title={`Assigned to ${issue.assignee.first_name || issue.assignee.username}`}
                      >
                        {(issue.assignee.first_name?.[0] || issue.assignee.username?.[0] || 'U').toUpperCase()}
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[10px] text-slate-400">
                        -
                      </div>
                    )}

                    {sprints.length > 0 && (
                      <select
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const sprintId = e.target.value;
                          if (sprintId) {
                            moveIssueMutation.mutate({ issueId: issue.id, sprintId });
                          }
                        }}
                        defaultValue=""
                        className="text-[11px] font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-slate-600 dark:text-slate-300 focus:outline-none"
                      >
                        <option value="" disabled>
                          Move to Sprint...
                        </option>
                        {sprints
                          .filter((s) => s.status !== 'COMPLETED')
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* CREATE SPRINT MODAL */}
      {createSprintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Create Sprint</h3>
              <button
                onClick={() => setCreateSprintModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSprint} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sprint Name *
                </label>
                <input
                  type="text"
                  required
                  value={sprintName}
                  onChange={(e) => setSprintName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Duration (Weeks)
                </label>
                <select
                  value={sprintDurationWeeks}
                  onChange={(e) => setSprintDurationWeeks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  <option value={1}>1 Week</option>
                  <option value={2}>2 Weeks (Standard)</option>
                  <option value={3}>3 Weeks</option>
                  <option value={4}>4 Weeks</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sprint Goal
                </label>
                <textarea
                  rows={2}
                  placeholder="What is the objective or outcome of this sprint?"
                  value={sprintGoal}
                  onChange={(e) => setSprintGoal(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateSprintModalOpen(false)}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSprintMutation.isPending}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs disabled:opacity-50"
                >
                  {createSprintMutation.isPending ? 'Creating...' : 'Create Sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMPLETE SPRINT MODAL */}
      {completeSprintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Complete {completeSprintModalOpen.name}
              </h3>
              <button
                onClick={() => setCompleteSprintModalOpen(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Completing this sprint will finalize completed tasks. Any incomplete open issues will automatically rollover into your selected target:
            </p>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Completed story points:</span>
                <span className="font-bold text-emerald-600">{completeSprintModalOpen.done_story_points || 0}</span>
              </div>
              <div className="flex justify-between">
                <span>Incomplete story points:</span>
                <span className="font-bold text-amber-600">
                  {(completeSprintModalOpen.todo_story_points || 0) + (completeSprintModalOpen.in_progress_story_points || 0)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompleteSprintModalOpen(null)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={completeSprintMutation.isPending}
                onClick={() =>
                  completeSprintMutation.mutate({
                    id: completeSprintModalOpen.id,
                    move_to_sprint_id: null,
                  })
                }
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {completeSprintMutation.isPending ? 'Completing...' : 'Complete & Rollover to Backlog'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ISSUE DETAIL MODAL */}
      {selectedIssue && (
        <IssueDetailModal
          issueId={selectedIssue.id}
          onClose={() => {
            setSelectedIssue(null);
            refetchIssues();
          }}
          onUpdated={() => {
            refetchIssues();
            refetchSprints();
          }}
        />
      )}
    </div>
  );
};
