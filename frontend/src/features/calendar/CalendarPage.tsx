import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  GanttChartSquare,
  Search,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { projectService } from '../../services/projectService';
import { issueService } from '../../services/issueService';
import { TimelineIssue } from '../../types/issue';
import { renderIssueTypeIcon } from '../../utils/issueIcons';
import { IssueDetailModal } from '../issues/IssueDetailModal';
import { CreateIssueModal } from '../issues/CreateIssueModal';
import { cn } from '../../utils/cn';

type ViewMode = 'CALENDAR' | 'GANTT';
type GanttGrouping = 'EPIC' | 'SPRINT' | 'ASSIGNEE' | 'NONE';

export const CalendarPage: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const setCurrentProject = useProjectStore((s) => s.setCurrentProject);

  // View & Nav State
  const [viewMode, setViewMode] = useState<ViewMode>('CALENDAR');
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [ganttGrouping, setGanttGrouping] = useState<GanttGrouping>('EPIC');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Modals
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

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

  // 2. Fetch Issues for Calendar / Timeline
  const {
    data: timelineIssues = [],
    isLoading: loadingTimeline,
    refetch: refetchTimeline,
  } = useQuery({
    queryKey: ['timeline', activeProjectId],
    queryFn: () => (activeProjectId ? issueService.getTimelineIssues(activeProjectId) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  // Calendar Days calculation
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 }); // Sunday
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [currentMonth]);

  // Filtered issues
  const filteredIssues = useMemo(() => {
    return timelineIssues.filter((issue) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!issue.key.toLowerCase().includes(q) && !issue.title.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (selectedType !== 'ALL' && issue.issue_type !== selectedType) {
        return false;
      }
      if (selectedCategory !== 'ALL' && issue.status_category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [timelineIssues, searchQuery, selectedType, selectedCategory]);

  // Group issues by due date for calendar view
  const issuesByDateMap = useMemo(() => {
    const map: Record<string, TimelineIssue[]> = {};

    for (const issue of filteredIssues) {
      const dateStr = issue.due_date || issue.start_date;
      if (dateStr) {
        if (!map[dateStr]) map[dateStr] = [];
        map[dateStr].push(issue);
      }
    }

    return map;
  }, [filteredIssues]);

  // Gantt Grouped Items
  const ganttGrouped = useMemo(() => {
    const groups: Record<string, { label: string; color?: string; items: TimelineIssue[] }> = {};

    if (ganttGrouping === 'NONE') {
      return { 'all': { label: 'All Tasks', items: filteredIssues } };
    }

    for (const issue of filteredIssues) {
      let groupKey = 'ungrouped';
      let groupLabel = 'Unassigned';
      let color: string | undefined = undefined;

      if (ganttGrouping === 'EPIC') {
        if (issue.epic) {
          groupKey = issue.epic;
          groupLabel = `${issue.epic_key}: ${issue.epic_title || 'Epic'}`;
          color = issue.epic_color || '#8B5CF6';
        } else {
          groupKey = 'no-epic';
          groupLabel = 'Issues without Epic';
        }
      } else if (ganttGrouping === 'SPRINT') {
        if (issue.sprint) {
          groupKey = issue.sprint;
          groupLabel = issue.sprint_name || 'Sprint';
        } else {
          groupKey = 'backlog';
          groupLabel = 'Backlog (No Sprint)';
        }
      } else if (ganttGrouping === 'ASSIGNEE') {
        if (issue.assignee) {
          groupKey = String(issue.assignee.id);
          groupLabel = issue.assignee_name;
        } else {
          groupKey = 'unassigned';
          groupLabel = 'Unassigned';
        }
      }

      if (!groups[groupKey]) {
        groups[groupKey] = { label: groupLabel, color, items: [] };
      }
      groups[groupKey].items.push(issue);
    }

    return groups;
  }, [filteredIssues, ganttGrouping]);

  // Gantt Timeline scale: 60 days around today
  const ganttScale = useMemo(() => {
    const days: Date[] = [];
    const base = new Date();
    base.setDate(base.getDate() - 10); // Start 10 days ago

    for (let i = 0; i < 45; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      days.push(d);
    }
    return days;
  }, []);

  const ganttStartMs = ganttScale[0].getTime();
  const ganttEndMs = ganttScale[ganttScale.length - 1].getTime();
  const totalGanttDuration = ganttEndMs - ganttStartMs;

  const getGanttBarSpan = (issue: TimelineIssue) => {
    const nowMs = Date.now();
    let startMs = issue.start_date ? new Date(issue.start_date).getTime() : (issue.due_date ? new Date(issue.due_date).getTime() - 2 * 86400000 : nowMs);
    let endMs = issue.due_date ? new Date(issue.due_date).getTime() : startMs + 3 * 86400000;

    if (endMs <= startMs) {
      endMs = startMs + 86400000;
    }

    const left = Math.max(0, Math.min(100, ((startMs - ganttStartMs) / totalGanttDuration) * 100));
    const right = Math.max(0, Math.min(100, ((endMs - ganttStartMs) / totalGanttDuration) * 100));
    const width = Math.max(2, right - left);

    return {
      left: `${left}%`,
      width: `${width}%`,
    };
  };

  const ganttTodayPercent = useMemo(() => {
    const now = Date.now();
    if (now < ganttStartMs || now > ganttEndMs) return null;
    return ((now - ganttStartMs) / totalGanttDuration) * 100;
  }, [ganttStartMs, ganttEndMs, totalGanttDuration]);

  if (loadingProjects || loadingTimeline) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading Calendar & Timeline...</span>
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
              className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm rounded-lg px-3 py-1.5 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>

            <span className="text-slate-300 dark:text-slate-700">|</span>

            {/* View Mode Switcher */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100 dark:bg-slate-800">
              <button
                onClick={() => setViewMode('CALENDAR')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
                  viewMode === 'CALENDAR'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                )}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>Calendar</span>
              </button>
              <button
                onClick={() => setViewMode('GANTT')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
                  viewMode === 'GANTT'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                )}
              >
                <GanttChartSquare className="w-3.5 h-3.5" />
                <span>Gantt Timeline</span>
              </button>
            </div>
          </div>

          {/* Mode Controls */}
          {viewMode === 'CALENDAR' ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold text-sm text-slate-800 dark:text-slate-200 w-36 text-center">
                {format(currentMonth, 'MMMM yyyy')}
              </span>
              <button
                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentMonth(new Date())}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Today
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-medium">Group by:</span>
              <select
                value={ganttGrouping}
                onChange={(e) => setGanttGrouping(e.target.value as GanttGrouping)}
                className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="EPIC">Epic</option>
                <option value="SPRINT">Sprint</option>
                <option value="ASSIGNEE">Assignee</option>
                <option value="NONE">No Grouping</option>
              </select>
            </div>
          )}
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center gap-2.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">All Types</option>
            <option value="STORY">Story</option>
            <option value="TASK">Task</option>
            <option value="BUG">Bug</option>
            <option value="EPIC">Epic</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </select>

          <span className="text-xs text-slate-400 ml-auto">
            {filteredIssues.length} Scheduled Tasks
          </span>
        </div>
      </div>

      {/* VIEW CONTENT */}
      {viewMode === 'CALENDAR' ? (
        /* CALENDAR MONTH GRID */
        <div className="flex-1 flex flex-col p-4 overflow-y-auto">
          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center font-bold text-xs uppercase tracking-wider text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 flex-1 auto-rows-fr gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden mt-2">
            {calendarDays.map((day) => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const isCurrent = isSameMonth(day, currentMonth);
              const isTodayDate = isToday(day);
              const dayTasks = issuesByDateMap[dateKey] || [];

              return (
                <div
                  key={dateKey}
                  onClick={() => {
                    setCreateModalOpen(true);
                  }}
                  className={cn(
                    'p-2 flex flex-col bg-white dark:bg-slate-900 min-h-[100px] overflow-hidden transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer group',
                    !isCurrent && 'opacity-40 bg-slate-50/50 dark:bg-slate-950/40'
                  )}
                >
                  {/* Day Number Header */}
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={cn(
                        'w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold',
                        isTodayDate
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-700 dark:text-slate-300'
                      )}
                    >
                      {format(day, 'd')}
                    </span>

                    {dayTasks.length > 0 && (
                      <span className="text-[10px] font-bold text-slate-400">
                        {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                    )}
                  </div>

                  {/* Tasks on this Day */}
                  <div className="space-y-1 overflow-y-auto flex-1 max-h-24">
                    {dayTasks.map((t) => {
                      const isOverdue =
                        t.due_date &&
                        new Date(t.due_date) < new Date() &&
                        t.status_category !== 'DONE';

                      return (
                        <div
                          key={t.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssueId(t.id);
                          }}
                          className={cn(
                            'p-1.5 rounded-md text-[11px] font-medium border flex items-center gap-1.5 transition-shadow hover:shadow-sm cursor-pointer truncate',
                            t.status_category === 'DONE'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                              : isOverdue
                              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 font-semibold'
                              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          )}
                          title={`${t.key}: ${t.title} (${t.status_name})`}
                        >
                          {renderIssueTypeIcon(t.issue_type, 'w-3 h-3 shrink-0')}
                          <span className="font-mono text-[10px] font-bold shrink-0">{t.key}</span>
                          <span className="truncate">{t.title}</span>
                          {isOverdue && <AlertCircle className="w-3 h-3 text-rose-600 shrink-0 ml-auto" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* GANTT TIMELINE VIEW */
        <div className="flex-1 flex overflow-hidden">
          {/* Left Table Panel: Task Details */}
          <div className="w-80 shrink-0 border-r border-slate-200 dark:border-slate-800 overflow-y-auto bg-white/70 dark:bg-slate-900/60 divide-y divide-slate-100 dark:divide-slate-800/80">
            <div className="p-3 bg-slate-50 dark:bg-slate-900 font-bold text-xs uppercase tracking-wider text-slate-400 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
              Task Breakdown
            </div>

            {Object.entries(ganttGrouped).map(([grpKey, grp]) => (
              <div key={grpKey} className="space-y-1">
                {/* Group Heading */}
                <div
                  className="p-2 px-3 bg-slate-100/70 dark:bg-slate-800/70 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between"
                  style={grp.color ? { borderLeft: `4px solid ${grp.color}` } : undefined}
                >
                  <span className="truncate">{grp.label}</span>
                  <span className="text-[10px] text-slate-400 font-normal">({grp.items.length})</span>
                </div>

                {/* Items in Group */}
                {grp.items.map((issue) => (
                  <div
                    key={issue.id}
                    onClick={() => setSelectedIssueId(issue.id)}
                    className="p-2.5 px-3 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 cursor-pointer flex items-center justify-between gap-2 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {renderIssueTypeIcon(issue.issue_type, 'w-3.5 h-3.5 shrink-0')}
                      <span className="font-mono text-[11px] font-bold text-slate-500 shrink-0">
                        {issue.key}
                      </span>
                      <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {issue.title}
                      </span>
                    </div>

                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 uppercase"
                      style={{
                        backgroundColor: `${issue.status_color || '#0052CC'}15`,
                        color: issue.status_color || '#0052CC',
                      }}
                    >
                      {issue.status_name}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Right Gantt Scale & Bars Area */}
          <div className="flex-1 flex flex-col overflow-x-auto overflow-y-auto bg-slate-100/40 dark:bg-slate-950/60 select-none">
            {/* Header: Timeline Days */}
            <div className="sticky top-0 z-10 flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-w-[1200px] h-10">
              {ganttScale.map((d) => (
                <div
                  key={d.toISOString()}
                  className={cn(
                    'flex-1 border-r border-slate-200/80 dark:border-slate-800 flex flex-col items-center justify-center text-[10px] font-semibold',
                    isToday(d)
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 font-bold'
                      : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <span>{format(d, 'MMM d')}</span>
                  <span className="text-[8px] uppercase">{format(d, 'EEE')}</span>
                </div>
              ))}
            </div>

            {/* Gantt Rows Area */}
            <div className="relative flex-1 min-w-[1200px] p-3 space-y-3">
              {/* Today marker */}
              {ganttTodayPercent !== null && (
                <div
                  className="absolute top-0 bottom-0 z-0 border-l-2 border-blue-500 pointer-events-none"
                  style={{ left: `${ganttTodayPercent}%` }}
                />
              )}

              {Object.entries(ganttGrouped).map(([grpKey, grp]) => (
                <div key={grpKey} className="space-y-2 pt-2">
                  <div className="h-6" /> {/* Spacer matching group header */}

                  {grp.items.map((issue) => {
                    const span = getGanttBarSpan(issue);
                    const barHex = issue.epic_color || issue.status_color || '#3B82F6';

                    return (
                      <div key={issue.id} className="relative h-8 flex items-center">
                        <div
                          onClick={() => setSelectedIssueId(issue.id)}
                          style={{
                            left: span.left,
                            width: span.width,
                            backgroundColor: `${barHex}25`,
                            borderColor: barHex,
                          }}
                          className="absolute h-7 rounded-md border shadow-2xs flex items-center px-2 cursor-pointer group hover:scale-[1.01] transition-all overflow-hidden"
                        >
                          <div
                            className="absolute inset-y-0 left-0 opacity-30"
                            style={{
                              width: issue.status_category === 'DONE' ? '100%' : issue.status_category === 'IN_PROGRESS' ? '50%' : '15%',
                              backgroundColor: barHex,
                            }}
                          />
                          <div className="relative z-10 flex items-center gap-1.5 w-full min-w-0">
                            <span className="font-bold text-[10px] text-slate-900 dark:text-slate-100 truncate">
                              {issue.key}: {issue.title}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ISSUE DETAIL MODAL */}
      {selectedIssueId && (
        <IssueDetailModal
          issueId={selectedIssueId}
          onClose={() => {
            setSelectedIssueId(null);
            refetchTimeline();
          }}
          onUpdated={() => {
            refetchTimeline();
          }}
        />
      )}

      {/* CREATE ISSUE MODAL */}
      {createModalOpen && (
        <CreateIssueModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onCreated={() => {
            refetchTimeline();
          }}
        />
      )}
    </div>
  );
};
