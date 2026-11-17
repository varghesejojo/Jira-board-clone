import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Zap,
  Plus,
  Search,
  Calendar,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/projectStore';
import { projectService } from '../../services/projectService';
import { issueService } from '../../services/issueService';
import { Epic } from '../../types/issue';
import { renderIssueTypeIcon } from '../../utils/issueIcons';
import { IssueDetailModal } from '../issues/IssueDetailModal';
import { CreateIssueModal } from '../issues/CreateIssueModal';
import { cn } from '../../utils/cn';

const EPIC_PALETTE = [
  '#8B5CF6', // Purple
  '#6366F1', // Indigo
  '#3B82F6', // Blue
  '#0EA5E9', // Sky
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#64748B', // Slate
];

export const EpicRoadmapPage: React.FC = () => {
  const queryClient = useQueryClient();
  const currentProject = useProjectStore((s) => s.currentProject);
  const setCurrentProject = useProjectStore((s) => s.setCurrentProject);

  // Filters & State
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedEpics, setExpandedEpics] = useState<Record<string, boolean>>({});
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  // Modals
  const [createEpicOpen, setCreateEpicOpen] = useState(false);
  const [createChildForEpic, setCreateChildForEpic] = useState<Epic | null>(null);

  // New Epic Form State
  const [epicTitle, setEpicTitle] = useState('');
  const [epicDescription, setEpicDescription] = useState('');
  const [epicColor, setEpicColor] = useState(EPIC_PALETTE[0]);
  const [epicStartDate, setEpicStartDate] = useState('');
  const [epicDueDate, setEpicDueDate] = useState('');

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

  // 2. Fetch Epics
  const {
    data: epics = [],
    isLoading: loadingEpics,
    refetch: refetchEpics,
  } = useQuery({
    queryKey: ['epics', activeProjectId],
    queryFn: () => (activeProjectId ? issueService.getEpics(activeProjectId) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  // Toggle epic child list expand
  const toggleExpand = (epicId: string) => {
    setExpandedEpics((prev) => ({ ...prev, [epicId]: !prev[epicId] }));
  };

  // Mutation: Create Epic
  const createEpicMutation = useMutation({
    mutationFn: (data: {
      project_id: string;
      title: string;
      description: string;
      color: string;
      start_date?: string;
      due_date?: string;
    }) =>
      issueService.createIssue({
        project_id: data.project_id,
        title: data.title,
        description: data.description,
        issue_type: 'EPIC',
        color: data.color,
        start_date: data.start_date || null,
        due_date: data.due_date || null,
        priority: 'HIGH',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['epics', activeProjectId] });
      setCreateEpicOpen(false);
      setEpicTitle('');
      setEpicDescription('');
      setEpicStartDate('');
      setEpicDueDate('');
      toast.success(`Created Epic ${res.issue.key}`);
    },
    onError: () => {
      toast.error('Failed to create epic.');
    },
  });

  const handleCreateEpicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProjectId || !epicTitle.trim()) return;

    createEpicMutation.mutate({
      project_id: activeProjectId,
      title: epicTitle.trim(),
      description: epicDescription.trim(),
      color: epicColor,
      start_date: epicStartDate || undefined,
      due_date: epicDueDate || undefined,
    });
  };

  // Filtered epics
  const filteredEpics = useMemo(() => {
    return epics.filter((e) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = e.title.toLowerCase().includes(q);
        const matchKey = e.key.toLowerCase().includes(q);
        const matchChild = e.child_issues?.some(
          (c) => c.key.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)
        );
        return matchTitle || matchKey || matchChild;
      }
      return true;
    });
  }, [epics, searchQuery]);

  // Timeline Scale Calculation: generate 6 consecutive months
  const timelineMonths = useMemo(() => {
    const months = [];
    const now = new Date();
    // Start 1 month prior to now
    const base = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
      months.push({
        date: d,
        label: d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
        startMs: d.getTime(),
        endMs: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59).getTime(),
      });
    }
    return months;
  }, []);

  const timelineStartMs = timelineMonths[0].startMs;
  const timelineEndMs = timelineMonths[timelineMonths.length - 1].endMs;
  const totalTimelineDuration = timelineEndMs - timelineStartMs;

  // Calculate bar span for an Epic on the timeline
  const getEpicTimelineSpan = (epic: Epic) => {
    const nowMs = Date.now();
    let startMs = epic.start_date ? new Date(epic.start_date).getTime() : nowMs;
    let endMs = epic.due_date ? new Date(epic.due_date).getTime() : startMs + 30 * 24 * 60 * 60 * 1000; // default 30 days

    if (endMs <= startMs) {
      endMs = startMs + 14 * 24 * 60 * 60 * 1000;
    }

    // Clamp to timeline boundaries
    const leftPercent = Math.max(0, Math.min(100, ((startMs - timelineStartMs) / totalTimelineDuration) * 100));
    const rightPercent = Math.max(0, Math.min(100, ((endMs - timelineStartMs) / totalTimelineDuration) * 100));
    const widthPercent = Math.max(4, rightPercent - leftPercent);

    return {
      left: `${leftPercent}%`,
      width: `${widthPercent}%`,
      hasCustomDates: !!(epic.start_date && epic.due_date),
    };
  };

  // Today marker line calculation
  const todayMarkerPercent = useMemo(() => {
    const now = Date.now();
    if (now < timelineStartMs || now > timelineEndMs) return null;
    return ((now - timelineStartMs) / totalTimelineDuration) * 100;
  }, [timelineStartMs, timelineEndMs, totalTimelineDuration]);

  if (loadingProjects) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading Epic Roadmap...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Top Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <select
              value={currentProject?.id || ''}
              onChange={(e) => {
                const p = projects.find((proj) => proj.id === e.target.value);
                if (p) setCurrentProject(p);
              }}
              className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm rounded-lg px-3 py-1.5 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                <Zap className="w-5 h-5 text-purple-600 fill-purple-100 dark:fill-purple-950" />
                <span>Epics & Strategic Roadmap</span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCreateEpicOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Epic</span>
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter epics or child stories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
          </div>
          <span className="text-xs text-slate-400 ml-auto">
            {epics.length} Epics • {epics.reduce((s, e) => s + e.total_issues, 0)} Linked Stories
          </span>
        </div>
      </div>

      {/* Main Roadmap Split View */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Epics List & Progress */}
        <div className="w-[420px] shrink-0 border-r border-slate-200 dark:border-slate-800 overflow-y-auto p-4 space-y-4 bg-white/70 dark:bg-slate-900/40">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            <span>Epics Breakdown</span>
            <span>Progress</span>
          </div>

          {loadingEpics ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading epics...</div>
          ) : filteredEpics.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
              <Zap className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">No epics found for this project.</p>
              <button
                onClick={() => setCreateEpicOpen(true)}
                className="text-xs font-semibold text-purple-600 hover:text-purple-700 underline"
              >
                Create your first epic
              </button>
            </div>
          ) : (
            filteredEpics.map((epic) => {
              const isExpanded = !!expandedEpics[epic.id];
              const epicHex = epic.color || '#8B5CF6';

              return (
                <div
                  key={epic.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden transition-all hover:border-slate-300 dark:hover:border-slate-700"
                >
                  {/* Epic Card Header */}
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          onClick={() => toggleExpand(epic.id)}
                          className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>

                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold text-white uppercase tracking-wider shrink-0"
                          style={{ backgroundColor: epicHex }}
                        >
                          {epic.key}
                        </span>

                        <h3
                          onClick={() => setSelectedIssueId(epic.id)}
                          className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate hover:text-purple-600 cursor-pointer"
                          title={epic.title}
                        >
                          {epic.title}
                        </h3>
                      </div>

                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-bold shrink-0"
                        style={{
                          backgroundColor: `${epic.status?.color || '#0052CC'}15`,
                          color: epic.status?.color || '#0052CC',
                        }}
                      >
                        {epic.status?.name}
                      </span>
                    </div>

                    {/* Progress Bar & Metrics */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          {epic.completed_issues}/{epic.total_issues} issues done
                        </span>
                        <span className="font-semibold">{epic.progress_percentage}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${epic.progress_percentage}%`,
                            backgroundColor: epicHex,
                          }}
                        />
                      </div>
                    </div>

                    {/* Dates & Add Story button */}
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>
                          {epic.start_date || epic.due_date
                            ? `${epic.start_date ? new Date(epic.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Start'} – ${epic.due_date ? new Date(epic.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Due'}`
                            : 'No dates planned'}
                        </span>
                      </div>

                      <button
                        onClick={() => setCreateChildForEpic(epic)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Story</span>
                      </button>
                    </div>
                  </div>

                  {/* Expanded Child Issues Drawer */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/60 divide-y divide-slate-100 dark:divide-slate-800/80">
                      {epic.child_issues?.length === 0 ? (
                        <div className="p-3 text-center text-[11px] text-slate-400">
                          No stories linked to this epic yet.
                        </div>
                      ) : (
                        epic.child_issues.map((child) => (
                          <div
                            key={child.id}
                            onClick={() => setSelectedIssueId(child.id)}
                            className="p-2.5 px-4 flex items-center justify-between gap-2 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 cursor-pointer transition-colors text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {renderIssueTypeIcon(child.issue_type, 'w-3.5 h-3.5')}
                              <span className="font-mono text-[11px] font-bold text-slate-500">
                                {child.key}
                              </span>
                              <span className="text-slate-800 dark:text-slate-200 truncate font-medium">
                                {child.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {child.story_points !== null && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                                  {child.story_points} pts
                                </span>
                              )}
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase"
                                style={{
                                  backgroundColor: `${child.status?.color || '#0052CC'}15`,
                                  color: child.status?.color || '#0052CC',
                                }}
                              >
                                {child.status?.name}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Visual Timeline / Roadmap Grid */}
        <div className="flex-1 flex flex-col overflow-x-auto overflow-y-auto bg-slate-100/40 dark:bg-slate-950/60 select-none">
          {/* Timeline Months Scale Header */}
          <div className="sticky top-0 z-10 flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-w-[800px] h-10">
            {timelineMonths.map((m) => (
              <div
                key={m.label}
                className="flex-1 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                {m.label}
              </div>
            ))}
          </div>

          {/* Timeline Gantt Rows Area */}
          <div className="relative flex-1 min-w-[800px] p-4 space-y-4">
            {/* Today vertical line */}
            {todayMarkerPercent !== null && (
              <div
                className="absolute top-0 bottom-0 z-0 border-l-2 border-blue-500 pointer-events-none"
                style={{ left: `${todayMarkerPercent}%` }}
              >
                <span className="sticky top-1 -translate-x-1/2 inline-block px-1.5 py-0.5 rounded bg-blue-600 text-white font-bold text-[9px] shadow-sm">
                  Today
                </span>
              </div>
            )}

            {/* Epic Timeline Rows */}
            {filteredEpics.map((epic) => {
              const span = getEpicTimelineSpan(epic);
              const epicHex = epic.color || '#8B5CF6';

              return (
                <div key={epic.id} className="relative h-14 flex items-center">
                  {/* Horizontal Bar */}
                  <div
                    onClick={() => setSelectedIssueId(epic.id)}
                    style={{
                      left: span.left,
                      width: span.width,
                      backgroundColor: `${epicHex}25`,
                      borderColor: epicHex,
                    }}
                    className="absolute h-9 rounded-lg border-2 shadow-xs flex items-center px-3 cursor-pointer group hover:scale-[1.01] transition-all overflow-hidden"
                  >
                    {/* Inner Progress Bar */}
                    <div
                      className="absolute inset-y-0 left-0 opacity-40 transition-all duration-300"
                      style={{
                        width: `${epic.progress_percentage}%`,
                        backgroundColor: epicHex,
                      }}
                    />

                    {/* Bar Label */}
                    <div className="relative z-10 flex items-center justify-between w-full min-w-0 gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                        {epic.key}: {epic.title}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 shrink-0">
                        {epic.progress_percentage}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredEpics.length === 0 && (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                Timeline roadmap will render here once epics are created.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CREATE EPIC MODAL */}
      {createEpicOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Zap className="w-5 h-5 text-purple-600" />
                <span>Create Strategic Epic</span>
              </h3>
              <button
                onClick={() => setCreateEpicOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEpicSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Epic Name / Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Modern Authentication Architecture"
                  value={epicTitle}
                  onChange={(e) => setEpicTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Epic Color
                </label>
                <div className="flex items-center gap-2">
                  {EPIC_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEpicColor(c)}
                      className={cn(
                        'w-7 h-7 rounded-full border-2 transition-transform cursor-pointer',
                        epicColor === c
                          ? 'border-slate-900 dark:border-white scale-110 shadow-sm'
                          : 'border-transparent hover:scale-105'
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={epicStartDate}
                    onChange={(e) => setEpicStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Due Date
                  </label>
                  <input
                    type="date"
                    value={epicDueDate}
                    onChange={(e) => setEpicDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description / Strategic Goal
                </label>
                <textarea
                  rows={2}
                  placeholder="Explain the broader strategic initiative this epic encompasses..."
                  value={epicDescription}
                  onChange={(e) => setEpicDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateEpicOpen(false)}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createEpicMutation.isPending}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 shadow-xs disabled:opacity-50"
                >
                  {createEpicMutation.isPending ? 'Creating...' : 'Create Epic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE CHILD STORY FOR EPIC */}
      {createChildForEpic && (
        <CreateIssueModal
          isOpen={!!createChildForEpic}
          onClose={() => setCreateChildForEpic(null)}
          onCreated={() => {
            setCreateChildForEpic(null);
            refetchEpics();
          }}
        />
      )}

      {/* ISSUE DETAIL MODAL */}
      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          onClose={() => {
            setSelectedIssueId(null);
            refetchEpics();
          }}
          onUpdated={() => {
            refetchEpics();
          }}
        />
      )}
    </div>
  );
};
