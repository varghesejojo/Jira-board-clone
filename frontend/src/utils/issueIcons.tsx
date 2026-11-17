import {
  Bookmark,
  CheckSquare,
  CircleDot,
  Zap,
  ListTodo,
  ChevronsUp,
  ChevronUp,
  Equal,
  ChevronDown,
  ChevronsDown,
} from 'lucide-react';
import { IssueType, IssuePriority } from '../types/issue';

export const renderIssueTypeIcon = (type: IssueType, className = 'w-4 h-4') => {
  switch (type) {
    case 'STORY':
      return <Bookmark className={`${className} text-emerald-500 fill-emerald-500`} />;
    case 'TASK':
      return <CheckSquare className={`${className} text-blue-500 fill-blue-500/20`} />;
    case 'BUG':
      return <CircleDot className={`${className} text-red-500 fill-red-500/20`} />;
    case 'EPIC':
      return <Zap className={`${className} text-purple-500 fill-purple-500`} />;
    case 'SUBTASK':
      return <ListTodo className={`${className} text-teal-500`} />;
    default:
      return <CheckSquare className={`${className} text-blue-500`} />;
  }
};

export const renderPriorityIcon = (priority: IssuePriority, className = 'w-4 h-4') => {
  switch (priority) {
    case 'HIGHEST':
      return <ChevronsUp className={`${className} text-red-600 font-bold`} />;
    case 'HIGH':
      return <ChevronUp className={`${className} text-orange-500`} />;
    case 'MEDIUM':
      return <Equal className={`${className} text-amber-500`} />;
    case 'LOW':
      return <ChevronDown className={`${className} text-blue-500`} />;
    case 'LOWEST':
      return <ChevronsDown className={`${className} text-slate-400`} />;
    default:
      return <Equal className={`${className} text-amber-500`} />;
  }
};
