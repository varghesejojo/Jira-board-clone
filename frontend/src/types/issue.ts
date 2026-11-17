import { User } from './auth';

export type IssueType = 'EPIC' | 'STORY' | 'TASK' | 'BUG' | 'SUBTASK';
export type IssuePriority = 'HIGHEST' | 'HIGH' | 'MEDIUM' | 'LOW' | 'LOWEST';

export interface WorkflowStatus {
  id: string;
  organization: string;
  project?: string | null;
  name: string;
  category: 'TODO' | 'IN_PROGRESS' | 'DONE';
  color: string;
  order_index: number;
  is_default: boolean;
  created_at: string;
}

export interface IssueComment {
  id: string;
  author: User;
  content: string;
  mentions: string[];
  created_at: string;
}

export interface IssueAttachment {
  id: string;
  uploader: User;
  file: string;
  file_url: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  created_at: string;
}

export interface IssueWorklog {
  id: string;
  author: User;
  time_spent_minutes: number;
  description: string;
  started_at: string;
  created_at: string;
}

export interface IssueHistory {
  id: string;
  actor?: User | null;
  field_name: string;
  old_value?: string | null;
  new_value?: string | null;
  created_at: string;
}

export interface IssueLink {
  id: string;
  source_issue: string;
  target_issue: string;
  source_key: string;
  target_key: string;
  target_title: string;
  target_status: WorkflowStatus;
  link_type: 'BLOCKS' | 'IS_BLOCKED_BY' | 'RELATES_TO' | 'DUPLICATES' | 'IS_DUPLICATED_BY';
}

export interface Issue {
  id: string;
  key: string;
  project: string;
  project_key: string;
  project_name?: string;
  title: string;
  description: string;
  issue_type: IssueType;
  status: WorkflowStatus;
  priority: IssuePriority;
  assignee?: User | null;
  reporter?: User;
  parent?: string | null;
  parent_key?: string | null;
  epic?: string | null;
  epic_key?: string | null;
  sprint?: string | null;
  sprint_name?: string | null;
  story_points?: number | null;
  estimated_minutes?: number | null;
  logged_minutes: number;
  start_date?: string | null;
  due_date?: string | null;
  color?: string;
  labels: string[];
  order_index: number;
  subtasks?: Issue[];
  subtask_count?: number;
  comments?: IssueComment[];
  attachments?: IssueAttachment[];
  worklogs?: IssueWorklog[];
  history?: IssueHistory[];
  source_links?: IssueLink[];
  created_at: string;
  updated_at: string;
}

export interface CreateIssuePayload {
  project_id: string;
  title: string;
  description?: string;
  issue_type?: IssueType;
  status_id?: string | null;
  priority?: IssuePriority;
  assignee_id?: string | null;
  parent_id?: string | null;
  epic_id?: string | null;
  sprint_id?: string | null;
  story_points?: number | null;
  estimated_minutes?: number | null;
  start_date?: string | null;
  due_date?: string | null;
  color?: string;
  labels?: string[];
}

export interface UpdateIssuePayload {
  title?: string;
  description?: string;
  issue_type?: IssueType;
  status_id?: string | null;
  priority?: IssuePriority;
  assignee_id?: string | null;
  parent_id?: string | null;
  epic_id?: string | null;
  sprint_id?: string | null;
  story_points?: number | null;
  estimated_minutes?: number | null;
  start_date?: string | null;
  due_date?: string | null;
  color?: string;
  labels?: string[];
  order_index?: number;
}

export interface EpicChildIssue {
  id: string;
  key: string;
  title: string;
  issue_type: IssueType;
  status: WorkflowStatus;
  priority: IssuePriority;
  assignee?: User | null;
  story_points?: number | null;
  due_date?: string | null;
}

export interface Epic {
  id: string;
  key: string;
  project: string;
  title: string;
  description: string;
  issue_type: 'EPIC';
  status: WorkflowStatus;
  priority: IssuePriority;
  assignee?: User | null;
  start_date?: string | null;
  due_date?: string | null;
  color: string;
  child_issues: EpicChildIssue[];
  total_issues: number;
  completed_issues: number;
  progress_percentage: number;
  total_story_points: number;
  completed_story_points: number;
  created_at: string;
  updated_at: string;
}

export interface TimelineIssue {
  id: string;
  key: string;
  title: string;
  issue_type: IssueType;
  status: string;
  status_name: string;
  status_category: 'TODO' | 'IN_PROGRESS' | 'DONE';
  status_color: string;
  priority: IssuePriority;
  assignee?: User | null;
  assignee_name: string;
  start_date?: string | null;
  due_date?: string | null;
  color?: string;
  story_points?: number | null;
  epic?: string | null;
  epic_key?: string | null;
  epic_title?: string | null;
  epic_color?: string | null;
  sprint?: string | null;
  sprint_name?: string | null;
  dependencies: Array<{ target_id: string; target_key: string; link_type: string }>;
}
