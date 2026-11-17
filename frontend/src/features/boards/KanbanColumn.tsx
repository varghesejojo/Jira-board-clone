import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, AlertTriangle, Settings2 } from 'lucide-react';
import { BoardColumn } from '../../types/board';
import { Issue } from '../../types/issue';
import { TaskCard } from './TaskCard';
import { cn } from '../../utils/cn';

interface KanbanColumnProps {
  column: BoardColumn;
  issues: Issue[];
  onSelectIssue: (issue: Issue) => void;
  onQuickCreate: (statusId: string) => void;
  onEditColumn?: (column: BoardColumn) => void;
}

export const KanbanColumn: React.FC<KanbanColumnProps> = ({
  column,
  issues,
  onSelectIssue,
  onQuickCreate,
  onEditColumn,
}) => {
  // Use status id as droppable container ID so dropping into empty area targets this status!
  const statusId = column.status;
  const { setNodeRef, isOver } = useDroppable({
    id: statusId,
    data: {
      type: 'Column',
      column,
      statusId,
    },
  });

  const category = column.status_details?.category || 'TODO';
  const wipLimit = column.wip_limit;
  const isOverWip = wipLimit !== undefined && wipLimit !== null && issues.length > wipLimit;

  const renderCategoryDot = () => {
    switch (category) {
      case 'DONE':
        return <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />;
      case 'IN_PROGRESS':
        return <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />;
      case 'TODO':
      default:
        return <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />;
    }
  };

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'w-72 shrink-0 flex flex-col bg-slate-100/80 dark:bg-slate-900/50 rounded-xl border border-slate-200/80 dark:border-slate-800 transition-colors max-h-[calc(100vh-12rem)]',
        isOver && 'border-blue-500 bg-blue-50/30 dark:bg-blue-950/20 ring-2 ring-blue-500/20',
        isOverWip && 'border-rose-300 dark:border-rose-900/60'
      )}
    >
      {/* Column Header */}
      <div className="p-3 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {renderCategoryDot()}
          <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wider truncate">
            {column.name}
          </span>
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
            {issues.length}
          </span>
        </div>

        {/* WIP Limit / Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          {wipLimit ? (
            <button
              onClick={() => onEditColumn && onEditColumn(column)}
              title={isOverWip ? `WIP limit exceeded: ${issues.length} / ${wipLimit}` : `WIP limit: ${wipLimit}`}
              className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors',
                isOverWip
                  ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 animate-pulse'
                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300'
              )}
            >
              {isOverWip && <AlertTriangle className="w-3 h-3 text-rose-600" />}
              <span>
                {issues.length}/{wipLimit}
              </span>
            </button>
          ) : (
            <button
              onClick={() => onEditColumn && onEditColumn(column)}
              title="Configure WIP limit"
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Cards List */}
      <div className="flex-1 p-2 space-y-2 overflow-y-auto min-h-[150px]">
        <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {issues.map((issue) => (
            <TaskCard key={issue.id} issue={issue} onSelect={onSelectIssue} />
          ))}
        </SortableContext>

        {issues.length === 0 && (
          <div className="h-24 flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-800/80 rounded-lg text-[11px] text-slate-400">
            Drop issues here
          </div>
        )}
      </div>

      {/* Column Footer: Quick create */}
      <div className="p-2 border-t border-slate-200/70 dark:border-slate-800/80">
        <button
          onClick={() => onQuickCreate(statusId)}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create issue</span>
        </button>
      </div>
    </div>
  );
};
