import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  Search,
  X,
  Plus,
  RefreshCw,
  FolderKanban,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/projectStore';
import { useAuthStore } from '../../stores/authStore';
import { projectService } from '../../services/projectService';
import { boardService } from '../../services/boardService';
import { issueService } from '../../services/issueService';
import { Board, BoardColumn as IBoardColumn } from '../../types/board';
import { Issue } from '../../types/issue';
import { KanbanColumn } from './KanbanColumn';
import { TaskCard } from './TaskCard';
import { IssueDetailModal } from '../issues/IssueDetailModal';
import { CreateIssueModal } from '../issues/CreateIssueModal';
import { cn } from '../../utils/cn';

export const KanbanBoardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const currentProject = useProjectStore((s) => s.currentProject);
  const setCurrentProject = useProjectStore((s) => s.setCurrentProject);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMyIssues, setOnlyMyIssues] = useState(false);
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL');

  // UI States
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [quickCreateStatusId, setQuickCreateStatusId] = useState<string | undefined>(undefined);
  const [editingColumn, setEditingColumn] = useState<IBoardColumn | null>(null);
  const [wipLimitInput, setWipLimitInput] = useState<string>('');

  // Drag and Drop States
  const [activeIssue, setActiveIssue] = useState<Issue | null>(null);
  const [localIssues, setLocalIssues] = useState<Issue[]>([]);

  // Setup sensors with 5px distance threshold to preserve clicks for modal opening
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  // 1. Fetch Projects list
  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectService.getProjects(),
  });

  // Set default project if none selected
  useEffect(() => {
    if (!currentProject && projects.length > 0) {
      setCurrentProject(projects[0]);
    }
  }, [currentProject, projects, setCurrentProject]);

  const activeProjectId = currentProject?.id || (projects.length > 0 ? projects[0].id : null);

  // 2. Fetch Board & Columns
  const {
    data: boards = [],
    isLoading: loadingBoards,
  } = useQuery({
    queryKey: ['boards', activeProjectId],
    queryFn: () => (activeProjectId ? boardService.getBoards(activeProjectId) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  const activeBoard: Board | undefined = boards[0];

  // 3. Fetch Issues for the project
  const {
    data: remoteIssues = [],
    isLoading: loadingIssues,
    refetch: refetchIssues,
  } = useQuery({
    queryKey: ['issues', activeProjectId],
    queryFn: () => (activeProjectId ? issueService.getIssues({ project: activeProjectId }) : Promise.resolve([])),
    enabled: !!activeProjectId,
  });

  // Keep local issues in sync with remote issues
  useEffect(() => {
    setLocalIssues(remoteIssues);
  }, [remoteIssues]);

  // Filtered issues
  const filteredIssues = useMemo(() => {
    return localIssues.filter((issue) => {
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesKey = issue.key.toLowerCase().includes(q);
        const matchesTitle = issue.title.toLowerCase().includes(q);
        if (!matchesKey && !matchesTitle) return false;
      }
      // Only my issues
      if (onlyMyIssues && user) {
        if (!issue.assignee || issue.assignee.id !== user.id) return false;
      }
      // Type
      if (selectedType !== 'ALL' && issue.issue_type !== selectedType) {
        return false;
      }
      // Priority
      if (selectedPriority !== 'ALL' && issue.priority !== selectedPriority) {
        return false;
      }
      return true;
    });
  }, [localIssues, searchQuery, onlyMyIssues, user, selectedType, selectedPriority]);

  // Group issues by column / status ID
  const columnIssuesMap = useMemo(() => {
    const map: Record<string, Issue[]> = {};
    if (!activeBoard?.columns) return map;

    for (const col of activeBoard.columns) {
      map[col.status] = [];
    }

    for (const issue of filteredIssues) {
      const statusId = issue.status?.id;
      if (statusId && map[statusId]) {
        map[statusId].push(issue);
      } else if (activeBoard.columns.length > 0) {
        const firstColStatus = activeBoard.columns[0].status;
        if (map[firstColStatus]) {
          map[firstColStatus].push(issue);
        }
      }
    }

    // Sort issues by order_index ascending
    for (const key in map) {
      map[key].sort((a, b) => a.order_index - b.order_index);
    }

    return map;
  }, [activeBoard, filteredIssues]);

  // Mutation to persist reordering to backend
  const reorderMutation = useMutation({
    mutationFn: (variables: { issueId: string; statusId: string; orderIndex: number }) =>
      issueService.reorderIssue(variables.issueId, {
        status_id: variables.statusId,
        order_index: variables.orderIndex,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['issues', activeProjectId] });
      toast.success(`Moved ${res.issue.key} to ${res.issue.status.name}`, { duration: 1500 });
    },
    onError: () => {
      toast.error('Failed to update task position. Reverting changes.');
      refetchIssues();
    },
  });

  // Mutation to update column WIP limit
  const updateColumnMutation = useMutation({
    mutationFn: (variables: { columnId: string; wipLimit: number | null }) =>
      boardService.updateColumn(variables.columnId, { wip_limit: variables.wipLimit }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['boards', activeProjectId] });
      setEditingColumn(null);
      toast.success('Column WIP limit updated.');
    },
    onError: () => {
      toast.error('Failed to update WIP limit.');
    },
  });

  // Drag handlers
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const issue = localIssues.find((i) => i.id === active.id);
    if (issue) {
      setActiveIssue(issue);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const isActiveAnIssue = active.data.current?.type === 'Issue';
    if (!isActiveAnIssue) return;

    const currentActiveIssue = localIssues.find((i) => i.id === activeId);
    if (!currentActiveIssue) return;

    const isOverAColumn = activeBoard?.columns?.some((c) => c.status === overId);

    if (isOverAColumn) {
      const targetStatusId = String(overId);
      if (currentActiveIssue.status?.id !== targetStatusId) {
        setLocalIssues((prev) => {
          return prev.map((issue) => {
            if (issue.id === activeId) {
              const targetCol = activeBoard?.columns?.find((c) => c.status === targetStatusId);
              return {
                ...issue,
                status: targetCol?.status_details || issue.status,
              };
            }
            return issue;
          });
        });
      }
    } else {
      const overIssue = localIssues.find((i) => i.id === overId);
      if (overIssue && overIssue.status?.id && currentActiveIssue.status?.id !== overIssue.status.id) {
        setLocalIssues((prev) => {
          return prev.map((issue) => {
            if (issue.id === activeId) {
              return {
                ...issue,
                status: overIssue.status,
              };
            }
            return issue;
          });
        });
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveIssue(null);

    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const draggedIssue = localIssues.find((i) => i.id === activeId);
    if (!draggedIssue) return;

    let targetStatusId: string = draggedIssue.status?.id || '';
    const isOverAColumn = activeBoard?.columns?.some((c) => c.status === overId);

    if (isOverAColumn) {
      targetStatusId = overId;
    } else {
      const overIssue = localIssues.find((i) => i.id === overId);
      if (overIssue && overIssue.status?.id) {
        targetStatusId = overIssue.status.id;
      }
    }

    if (!targetStatusId) return;

    const issuesInTargetCol = localIssues.filter(
      (i) => i.id !== activeId && (i.status?.id === targetStatusId || (isOverAColumn && i.status?.id === targetStatusId))
    );
    issuesInTargetCol.sort((a, b) => a.order_index - b.order_index);

    let newOrderIndex = 65535.0;

    if (issuesInTargetCol.length === 0) {
      newOrderIndex = 1000.0;
    } else if (isOverAColumn) {
      const last = issuesInTargetCol[issuesInTargetCol.length - 1];
      newOrderIndex = last.order_index + 1000.0;
    } else {
      const overIndex = issuesInTargetCol.findIndex((i) => i.id === overId);
      if (overIndex === -1) {
        newOrderIndex = issuesInTargetCol[issuesInTargetCol.length - 1].order_index + 1000.0;
      } else if (overIndex === 0) {
        newOrderIndex = issuesInTargetCol[0].order_index / 2;
      } else {
        const prev = issuesInTargetCol[overIndex - 1];
        const next = issuesInTargetCol[overIndex];
        newOrderIndex = (prev.order_index + next.order_index) / 2;
      }
    }

    setLocalIssues((prev) =>
      prev.map((i) => {
        if (i.id === activeId) {
          const targetCol = activeBoard?.columns?.find((c) => c.status === targetStatusId);
          return {
            ...i,
            order_index: newOrderIndex,
            status: targetCol?.status_details || i.status,
          };
        }
        return i;
      })
    );

    reorderMutation.mutate({
      issueId: activeId,
      statusId: targetStatusId,
      orderIndex: newOrderIndex,
    });
  };

  const handleQuickCreate = (statusId: string) => {
    setQuickCreateStatusId(statusId);
    setCreateModalOpen(true);
  };

  const handleOpenEditWip = (col: IBoardColumn) => {
    setEditingColumn(col);
    setWipLimitInput(col.wip_limit ? String(col.wip_limit) : '');
  };

  const handleSaveWipLimit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingColumn) return;
    const limit = wipLimitInput.trim() === '' ? null : parseInt(wipLimitInput, 10);
    if (limit !== null && (isNaN(limit) || limit < 1)) {
      toast.error('Please enter a valid positive number for WIP limit.');
      return;
    }
    updateColumnMutation.mutate({
      columnId: editingColumn.id,
      wipLimit: limit,
    });
  };

  const isFiltered = searchQuery.trim() !== '' || onlyMyIssues || selectedType !== 'ALL' || selectedPriority !== 'ALL';

  const clearFilters = () => {
    setSearchQuery('');
    setOnlyMyIssues(false);
    setSelectedType('ALL');
    setSelectedPriority('ALL');
  };

  if (loadingProjects) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
        <span className="ml-2 text-sm text-slate-500">Loading workspace...</span>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex-1 p-8 max-w-lg mx-auto text-center space-y-4">
        <FolderKanban className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">No Projects Found</h2>
        <p className="text-xs text-slate-500">
          Create your first project in the Projects directory to start managing Kanban boards.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Top Header / Project Bar */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* Project Switcher */}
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
                <span>{activeBoard?.name || 'Kanban Board'}</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {activeBoard?.board_type || 'KANBAN'}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setQuickCreateStatusId(undefined);
                setCreateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Issue</span>
            </button>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {/* Search */}
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter by key or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Only my issues toggle */}
          <button
            onClick={() => setOnlyMyIssues(!onlyMyIssues)}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
              onlyMyIssues
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 font-semibold'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
            )}
          >
            Only my issues
          </button>

          {/* Issue Type */}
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
            <option value="SUBTASK">Sub-task</option>
          </select>

          {/* Priority */}
          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">All Priorities</option>
            <option value="HIGHEST">Highest</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="LOWEST">Lowest</option>
          </select>

          {/* Clear Filters */}
          {isFiltered && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 py-1 px-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear filters</span>
            </button>
          )}

          <div className="ml-auto flex items-center gap-2 text-xs text-slate-400">
            <span>
              Showing {filteredIssues.length} of {localIssues.length} issues
            </span>
          </div>
        </div>
      </div>

      {/* Board Scrollable Columns Container */}
      <div className="flex-1 overflow-x-auto p-4 flex gap-4 items-start select-none">
        {loadingBoards || loadingIssues ? (
          <div className="flex-1 flex items-center justify-center p-12">
            <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
            <span className="ml-2 text-sm text-slate-500">Loading board columns...</span>
          </div>
        ) : activeBoard?.columns?.length ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            {activeBoard.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                issues={columnIssuesMap[column.status] || []}
                onSelectIssue={(issue) => setSelectedIssue(issue)}
                onQuickCreate={handleQuickCreate}
                onEditColumn={handleOpenEditWip}
              />
            ))}

            <DragOverlay>
              {activeIssue ? <TaskCard issue={activeIssue} isOverlay /> : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <div className="flex-1 text-center py-12 text-slate-400 text-sm">
            No columns configured for this board.
          </div>
        )}
      </div>

      {/* WIP Limit Config Dialog */}
      {editingColumn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-blue-600" />
                <span>Column WIP Limit: {editingColumn.name}</span>
              </h3>
              <button
                onClick={() => setEditingColumn(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Work In Progress (WIP) limits restrict the maximum number of issues allowed in this column to prevent bottlenecks.
            </p>

            <form onSubmit={handleSaveWipLimit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Maximum Issues (Leave blank for no limit)
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="e.g. 5"
                  value={wipLimitInput}
                  onChange={(e) => setWipLimitInput(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingColumn(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateColumnMutation.isPending}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-xs disabled:opacity-50"
                >
                  {updateColumnMutation.isPending ? 'Saving...' : 'Save Limit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Detail Modal */}
      {selectedIssue && (
        <IssueDetailModal
          issueId={selectedIssue.id}
          onClose={() => {
            setSelectedIssue(null);
            refetchIssues();
          }}
          onUpdated={() => {
            refetchIssues();
          }}
        />
      )}

      {/* Create Issue Modal */}
      {createModalOpen && (
        <CreateIssueModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          defaultStatusId={quickCreateStatusId}
          onCreated={() => {
            refetchIssues();
          }}
        />
      )}
    </div>
  );
};
