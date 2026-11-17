import { User } from './auth';

export type TeamRole = 'LEAD' | 'MEMBER';

export interface TeamMembership {
  id: string;
  user: User;
  role: TeamRole;
  created_at: string;
}

export interface Team {
  id: string;
  organization: string;
  name: string;
  description: string;
  lead?: User | null;
  member_count: number;
  members?: TeamMembership[];
  created_at: string;
  updated_at: string;
}

export interface CreateTeamPayload {
  name: string;
  description?: string;
  lead_id?: string | null;
}
