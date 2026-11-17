import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, AlertCircle } from 'lucide-react';
import { Issue } from '../../types/issue';
import { renderIssueTypeIcon, renderPriorityIcon } from '../../utils/issueIcons';
import { cn } from '../../utils/cn';

interface TaskCardProps {
  issue: Issue;
  onSelect?: (issue: Issue) => void;
  isOverlay?: boolean;
}

export const TaskCard: React.FC<TaskCardProps> = ({ issue, onSelect, isOverlay = false }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: issue.id,
    data: {
      type: 'Issue',
      issue,
    },
    disabled: isOverlay,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue = issue.due_date && new Date(issue.due_date) < new Date();

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelect && onSelect(issue)}
      className={cn(
        'group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs transition-all cursor-grab active:cursor-grabbing hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md select-none',
        isDragging && 'opacity-30 border-dashed border-blue-500',
        isOverlay && 'shadow-xl ring-2 ring-blue-500 rotate-1 cursor-grabbing scale-102'
      )}
    >
      {/* Top Row: Type, Key, Priority */}
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {renderIssueTypeIcon(issue.issue_type, 'w-3.5 h-3.5')}
          <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-tight">
            {issue.key}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0" title={`Priority: ${issue.priority}`}>
          {renderPriorityIcon(issue.priority, 'w-3.5 h-3.5')}
        </div>
      </div>

      {/* Title */}
      <h4 className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug mb-2.5">
        {issue.title}
      </h4>

      {/* Footer: Due date, Story points, Assignee */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          {issue.story_points !== undefined && issue.story_points !== null && (
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {issue.story_points}
            </span>
          )}

          {issue.due_date && (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded',
                isOverdue
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              {isOverdue ? <AlertCircle className="w-3 h-3 shrink-0" /> : <Calendar className="w-3 h-3 shrink-0" />}
              {new Date(issue.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>

        {/* Assignee Avatar */}
        <div className="shrink-0">
          {issue.assignee ? (
            <div
              className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[9px] flex items-center justify-center ring-1 ring-white dark:ring-slate-900"
              title={`Assigned to ${issue.assignee.first_name || issue.assignee.username || issue.assignee.email}`}
            >
              {(issue.assignee.first_name?.[0] || issue.assignee.username?.[0] || issue.assignee.email[0]).toUpperCase()}
            </div>
          ) : (
            <div
              className="w-5 h-5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[10px] text-slate-400"
              title="Unassigned"
            >
              -
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
