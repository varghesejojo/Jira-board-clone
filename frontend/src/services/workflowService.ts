import { api } from './api';
import { WorkflowStatus } from '../types/issue';

export const workflowService = {
  getWorkflowStatuses: async (projectId?: string): Promise<WorkflowStatus[]> => {
    const params = projectId ? { project_id: projectId } : undefined;
    const response = await api.get<{ results?: WorkflowStatus[] } | WorkflowStatus[]>('/workflows/statuses/', { params });
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.results || [];
  },
};
