import { api } from './api';
import { Notification } from '../types/notification';

export const notificationService = {
  getNotifications: async (isRead?: boolean): Promise<Notification[]> => {
    const params: Record<string, any> = {};
    if (isRead !== undefined) {
      params.is_read = isRead;
    }
    const response = await api.get('/notifications/', { params });
    return response.data.results || response.data;
  },

  getUnreadCount: async (): Promise<number> => {
    const response = await api.get('/notifications/unread-count/');
    return response.data.unread_count ?? 0;
  },

  markAsRead: async (id: string): Promise<Notification> => {
    const response = await api.post(`/notifications/${id}/mark-read/`);
    return response.data;
  },

  markAllAsRead: async (): Promise<{ count: number }> => {
    const response = await api.post('/notifications/mark-all-read/');
    return response.data;
  },
};
