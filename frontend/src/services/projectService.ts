import { api } from './api';
import { Project, ProjectMembership, CreateProjectPayload, UpdateProjectPayload, ProjectRole } from '../types/project';

export const projectService = {
  getProjects: async (params?: { search?: string; status?: string; project_type?: string }): Promise<Project[]> => {
    const response = await api.get<{ results?: Project[] } | Project[]>('/projects/', { params });
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.results || [];
  },

  getProject: async (id: string): Promise<Project> => {
    const response = await api.get<Project>(`/projects/${id}/`);
    return response.data;
  },

  createProject: async (data: CreateProjectPayload): Promise<{ success: boolean; project: Project }> => {
    const response = await api.post('/projects/', data);
    return response.data;
  },

  updateProject: async (id: string, data: UpdateProjectPayload): Promise<Project> => {
    const response = await api.patch<Project>(`/projects/${id}/`, data);
    return response.data;
  },

  deleteProject: async (id: string) => {
    return api.delete(`/projects/${id}/`);
  },

  toggleStar: async (id: string): Promise<{ success: boolean; is_starred: boolean; message?: string }> => {
    const response = await api.post(`/projects/${id}/star/`);
    return response.data;
  },

  toggleArchive: async (id: string): Promise<{ success: boolean; status: string; message?: string }> => {
    const response = await api.post(`/projects/${id}/archive/`);
    return response.data;
  },

  getMembers: async (projectId: string): Promise<ProjectMembership[]> => {
    const response = await api.get<ProjectMembership[]>(`/projects/${projectId}/members/`);
    return response.data;
  },

  addMember: async (
    projectId: string,
    data: { user_id?: string; email?: string; role: ProjectRole }
  ): Promise<{ success: boolean; member: ProjectMembership }> => {
    const response = await api.post(`/projects/${projectId}/members/`, data);
    return response.data;
  },

  updateMemberRole: async (projectId: string, memberId: string, role: ProjectRole) => {
    const response = await api.patch(`/projects/${projectId}/members/${memberId}/`, { role });
    return response.data;
  },

  removeMember: async (projectId: string, memberId: string) => {
    const response = await api.delete(`/projects/${projectId}/members/${memberId}/`);
    return response.data;
  },
};
