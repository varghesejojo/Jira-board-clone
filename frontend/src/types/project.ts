import { User } from './auth';

export type ProjectType = 'SCRUM' | 'KANBAN' | 'GENERAL';
export type ProjectPriority = 'HIGHEST' | 'HIGH' | 'MEDIUM' | 'LOW' | 'LOWEST';
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
export type ProjectRole = 'PROJECT_MANAGER' | 'DEVELOPER' | 'TESTER' | 'VIEWER';

export interface ProjectMembership {
  id: string;
  user: User;
  role: ProjectRole;
  is_starred: boolean;
  created_at: string;
}

export interface Project {
  id: string;
  organization: string;
  name: string;
  key: string;
  project_type: ProjectType;
  description: string;
  lead?: User | null;
  priority: ProjectPriority;
  status: ProjectStatus;
  start_date?: string | null;
  end_date?: string | null;
  avatar_url?: string | null;
  current_issue_sequence: number;
  member_count: number;
  user_role?: ProjectRole | null;
  is_starred: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectPayload {
  name: string;
  key?: string;
  project_type: ProjectType;
  description?: string;
  priority?: ProjectPriority;
  start_date?: string | null;
  end_date?: string | null;
  lead_id?: string | null;
  avatar_url?: string | null;
}

export interface UpdateProjectPayload {
  name?: string;
  description?: string;
  priority?: ProjectPriority;
  status?: ProjectStatus;
  start_date?: string | null;
  end_date?: string | null;
  lead_id?: string | null;
}
