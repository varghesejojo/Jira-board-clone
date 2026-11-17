import { api } from './api';
import { DashboardAnalyticsResponse, ProjectReportsResponse } from '../types/analytics';

export const analyticsService = {
  getDashboardAnalytics: async (params?: {
    project_id?: string;
    team_id?: string;
    date_range?: string;
  }): Promise<DashboardAnalyticsResponse> => {
    const response = await api.get<DashboardAnalyticsResponse>('/analytics/dashboard/', {
      params,
    });
    return response.data;
  },

  getProjectReports: async (params?: {
    project_id?: string;
    sprint_id?: string;
  }): Promise<ProjectReportsResponse> => {
    const response = await api.get<ProjectReportsResponse>('/analytics/reports/', {
      params,
    });
    return response.data;
  },
};
