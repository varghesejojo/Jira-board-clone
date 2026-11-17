import { WorkflowStatus } from './issue';

export interface BoardColumn {
  id: string;
  board: string;
  name: string;
  status: string;
  status_details?: WorkflowStatus;
  order_index: number;
  wip_limit?: number | null;
  created_at: string;
}

export interface Board {
  id: string;
  organization: string;
  project: string;
  project_key?: string;
  project_name?: string;
  name: string;
  board_type: 'KANBAN' | 'SCRUM';
  config: Record<string, any>;
  is_default: boolean;
  columns: BoardColumn[];
  created_at: string;
  updated_at: string;
}

export interface Sprint {
  id: string;
  organization: string;
  project: string;
  project_key?: string;
  project_name?: string;
  name: string;
  goal: string;
  status: 'PLANNING' | 'ACTIVE' | 'COMPLETED';
  start_date?: string | null;
  end_date?: string | null;
  sequence: number;
  total_issues: number;
  total_story_points: number;
  todo_story_points: number;
  in_progress_story_points: number;
  done_story_points: number;
  created_at: string;
  updated_at: string;
}

export interface CreateSprintPayload {
  project_id: string;
  name: string;
  goal?: string;
  start_date?: string | null;
  end_date?: string | null;
}
