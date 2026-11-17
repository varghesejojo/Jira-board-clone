import { api } from './api';
import { Sprint, CreateSprintPayload } from '../types/board';

export const sprintService = {
  getSprints: async (projectId: string, status?: string): Promise<Sprint[]> => {
    const res = await api.get<{ results?: Sprint[] } | Sprint[]>('/sprints/', {
      params: { project_id: projectId, status },
    });
    if (Array.isArray(res.data)) {
      return res.data;
    }
    return res.data.results || [];
  },

  getSprint: async (id: string): Promise<Sprint> => {
    const res = await api.get<Sprint>(`/sprints/${id}/`);
    return res.data;
  },

  createSprint: async (data: CreateSprintPayload): Promise<Sprint> => {
    const res = await api.post<Sprint>('/sprints/', data);
    return res.data;
  },

  updateSprint: async (id: string, data: Partial<CreateSprintPayload>): Promise<Sprint> => {
    const res = await api.patch<Sprint>(`/sprints/${id}/`, data);
    return res.data;
  },

  startSprint: async (id: string, data?: { start_date?: string; end_date?: string }): Promise<{ success: boolean; sprint: Sprint }> => {
    const res = await api.post(`/sprints/${id}/start/`, data || {});
    return res.data;
  },

  completeSprint: async (id: string, data?: { move_to_sprint_id?: string | null }): Promise<{ success: boolean; sprint: Sprint }> => {
    const res = await api.post(`/sprints/${id}/complete/`, data || {});
    return res.data;
  },

  deleteSprint: async (id: string): Promise<void> => {
    await api.delete(`/sprints/${id}/`);
  },
};
