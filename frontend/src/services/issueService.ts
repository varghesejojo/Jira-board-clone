import { api } from './api';
import {
  Issue,
  CreateIssuePayload,
  UpdateIssuePayload,
  IssueComment,
  IssueWorklog,
  IssueHistory,
  IssueAttachment,
  IssueLink,
  Epic,
  TimelineIssue,
} from '../types/issue';

export const issueService = {
  getIssues: async (params?: {
    project?: string;
    issue_type?: string;
    status?: string;
    priority?: string;
    assignee?: string;
    search?: string;
    ordering?: string;
  }): Promise<Issue[]> => {
    const response = await api.get<{ results?: Issue[] } | Issue[]>('/issues/', { params });
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.results || [];
  },

  getIssue: async (id: string): Promise<Issue> => {
    const response = await api.get<Issue>(`/issues/${id}/`);
    return response.data;
  },

  createIssue: async (data: CreateIssuePayload): Promise<{ success: boolean; issue: Issue }> => {
    const response = await api.post('/issues/', data);
    return response.data;
  },

  updateIssue: async (id: string, data: UpdateIssuePayload): Promise<{ success: boolean; issue: Issue }> => {
    const response = await api.patch(`/issues/${id}/`, data);
    return response.data;
  },

  deleteIssue: async (id: string) => {
    return api.delete(`/issues/${id}/`);
  },

  getComments: async (issueId: string): Promise<IssueComment[]> => {
    const response = await api.get<IssueComment[]>(`/issues/${issueId}/comments/`);
    return response.data;
  },

  addComment: async (issueId: string, content: string): Promise<{ success: boolean; comment: IssueComment }> => {
    const response = await api.post(`/issues/${issueId}/comments/`, { content });
    return response.data;
  },

  updateComment: async (
    issueId: string,
    commentId: string,
    content: string
  ): Promise<{ success: boolean; comment: IssueComment }> => {
    const response = await api.patch(`/issues/${issueId}/comments/${commentId}/`, { content });
    return response.data;
  },

  deleteComment: async (issueId: string, commentId: string) => {
    return api.delete(`/issues/${issueId}/comments/${commentId}/`);
  },

  getWorklogs: async (issueId: string): Promise<IssueWorklog[]> => {
    const response = await api.get<IssueWorklog[]>(`/issues/${issueId}/worklogs/`);
    return response.data;
  },

  logWork: async (
    issueId: string,
    data: { time_spent_minutes: number; description?: string }
  ): Promise<{ success: boolean; worklog: IssueWorklog }> => {
    const response = await api.post(`/issues/${issueId}/worklogs/`, data);
    return response.data;
  },

  getHistory: async (issueId: string): Promise<IssueHistory[]> => {
    const response = await api.get<IssueHistory[]>(`/issues/${issueId}/history/`);
    return response.data;
  },

  getLinks: async (issueId: string): Promise<IssueLink[]> => {
    const response = await api.get<IssueLink[]>(`/issues/${issueId}/links/`);
    return response.data;
  },

  createLink: async (
    issueId: string,
    data: { target_issue_id: string; link_type: string }
  ): Promise<{ success: boolean; link: IssueLink }> => {
    const response = await api.post(`/issues/${issueId}/links/`, data);
    return response.data;
  },

  uploadAttachment: async (issueId: string, file: File): Promise<{ success: boolean; attachment: IssueAttachment }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/issues/${issueId}/attachments/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  reorderIssue: async (
    issueId: string,
    data: { status_id?: string | null; sprint_id?: string | null; order_index?: number }
  ): Promise<{ success: boolean; issue: Issue }> => {
    const response = await api.patch(`/issues/${issueId}/reorder/`, data);
    return response.data;
  },

  bulkReorder: async (
    items: Array<{ id: string; order_index: number; status_id?: string | null; sprint_id?: string | null }>
  ): Promise<{ success: boolean; count: number }> => {
    const response = await api.post('/issues/bulk-reorder/', { items });
    return response.data;
  },

  getEpics: async (projectId: string): Promise<Epic[]> => {
    const response = await api.get<Epic[]>('/issues/epics/', {
      params: { project_id: projectId },
    });
    return response.data;
  },

  getTimelineIssues: async (projectId: string): Promise<TimelineIssue[]> => {
    const response = await api.get<TimelineIssue[]>('/issues/timeline/', {
      params: { project_id: projectId },
    });
    return response.data;
  },

  getCalendarIssues: async (params: {
    project_id: string;
    start_date?: string;
    end_date?: string;
  }): Promise<Issue[]> => {
    const response = await api.get<Issue[]>('/issues/calendar/', { params });
    return response.data;
  },

  assignEpic: async (
    issueId: string,
    epicId: string | null
  ): Promise<{ success: boolean; issue: Issue }> => {
    const response = await api.post(`/issues/${issueId}/assign-epic/`, { epic_id: epicId });
    return response.data;
  },

  getActivityStream: async (projectId?: string): Promise<any[]> => {
    const params: Record<string, any> = {};
    if (projectId) {
      params.project_id = projectId;
    }
    const response = await api.get('/issues/activity/', { params });
    return response.data.results || response.data;
  },
};
