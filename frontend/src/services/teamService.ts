import { api } from './api';
import { Team, TeamMembership, CreateTeamPayload, TeamRole } from '../types/team';

export const teamService = {
  getTeams: async (): Promise<Team[]> => {
    const response = await api.get<{ results?: Team[] } | Team[]>('/teams/');
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.results || [];
  },

  getTeam: async (id: string): Promise<Team> => {
    const response = await api.get<Team>(`/teams/${id}/`);
    return response.data;
  },

  createTeam: async (data: CreateTeamPayload): Promise<{ success: boolean; team: Team }> => {
    const response = await api.post('/teams/', data);
    return response.data;
  },

  deleteTeam: async (id: string) => {
    return api.delete(`/teams/${id}/`);
  },

  getMembers: async (teamId: string): Promise<TeamMembership[]> => {
    const response = await api.get<TeamMembership[]>(`/teams/${teamId}/members/`);
    return response.data;
  },

  addMember: async (
    teamId: string,
    data: { user_id?: string; email?: string; role: TeamRole }
  ): Promise<{ success: boolean; member: TeamMembership }> => {
    const response = await api.post(`/teams/${teamId}/members/`, data);
    return response.data;
  },

  removeMember: async (teamId: string, memberId: string) => {
    const response = await api.delete(`/teams/${teamId}/members/${memberId}/`);
    return response.data;
  },
};
