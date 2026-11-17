import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  Activity,
  ArrowRight,
  Clock,
  User as UserIcon,
} from 'lucide-react';
import { issueService } from '../../services/issueService';
import { ActivityHistoryItem } from '../../types/notification';

interface ActivityFeedProps {
  projectId?: string;
  onSelectIssue?: (issueId: string) => void;
  limit?: number;
}

export function ActivityFeed({ projectId, onSelectIssue, limit = 20 }: ActivityFeedProps) {
  const { data: activities = [], isLoading } = useQuery<ActivityHistoryItem[]>({
    queryKey: ['activity-stream', projectId],
    queryFn: () => issueService.getActivityStream(projectId),
    refetchInterval: 15000,
  });

  const displayList = activities.slice(0, limit);

  const renderActionText = (item: ActivityHistoryItem) => {
    switch (item.field_name) {
      case 'status':
        return (
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>changed status</span>
            <span className="line-through text-slate-400">{item.old_value}</span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <span className="font-semibold text-blue-600 dark:text-blue-400">{item.new_value}</span>
          </span>
        );
      case 'priority':
        return (
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>changed priority from</span>
            <span className="text-slate-400">{item.old_value}</span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <span className="font-semibold text-amber-600 dark:text-amber-400">{item.new_value}</span>
          </span>
        );
      case 'assignee':
        return (
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>assigned to</span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">{item.new_value}</span>
          </span>
        );
      case 'sprint':
        return (
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>moved sprint to</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{item.new_value}</span>
          </span>
        );
      case 'comment':
        return <span>added a comment</span>;
      case 'issue':
        return <span className="font-semibold text-emerald-600 dark:text-emerald-400">{item.new_value}</span>;
      default:
        return (
          <span className="flex items-center gap-1.5 flex-wrap">
            <span>updated {item.field_name}</span>
            {item.old_value && <span className="line-through text-slate-400">{item.old_value}</span>}
            {item.new_value && (
              <>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.new_value}</span>
              </>
            )}
          </span>
        );
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 text-center text-slate-400 text-sm">
        Loading recent activities...
      </div>
    );
  }

  if (displayList.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm flex flex-col items-center">
        <Activity className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
        <p className="font-medium text-slate-600 dark:text-slate-300">No activity recorded yet</p>
        <p className="text-xs text-slate-400 mt-0.5">Actions performed on issues will appear here in real-time.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {displayList.map((item) => {
        const actorName = item.user
          ? `${item.user.first_name} ${item.user.last_name}`.trim() || item.user.email
          : 'System';

        return (
          <div
            key={item.id}
            className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400 pb-3 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
          >
            <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold shrink-0 text-[10px]">
              {item.user ? item.user.first_name?.[0] || 'U' : <UserIcon className="w-3.5 h-3.5" />}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-slate-900 dark:text-white">{actorName}</span>
                {renderActionText(item)}
                {item.issue_key && (
                  <button
                    type="button"
                    onClick={() => onSelectIssue && onSelectIssue(item.issue_id)}
                    className="ml-1 px-1.5 py-0.5 font-mono text-[10px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-300 rounded transition"
                  >
                    {item.issue_key}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-1">
                <Clock className="w-3 h-3" />
                <span>{formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
