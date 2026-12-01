import { api } from './api';
import { AuthResponse, User } from '../types/auth';

export const authService = {
  login: async (credentials: { email: string; password: string }): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/login/', credentials);
    return response.data;
  },

  register: async (data: {
    first_name: string;
    last_name: string;
    email: string;
    password: string;
    organization_name?: string;
  }): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/register/', data);
    return response.data;
  },

  logout: async (refresh?: string) => {
    return api.post('/auth/logout/', { refresh });
  },

  getMe: async (): Promise<{ user: User; organizations: any[] }> => {
    const response = await api.get('/auth/me/');
    return response.data;
  },

  updateProfile: async (data: Partial<User>): Promise<{ success: boolean; user: User }> => {
    const response = await api.patch('/auth/me/', data);
    return response.data;
  },

  changePassword: async (data: { old_password: string; new_password: string }) => {
    const response = await api.post('/auth/change-password/', data);
    return response.data;
  },

  forgotPassword: async (email: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.post('/auth/forgot-password/', { email });
    return response.data;
  },

  resetPassword: async (data: {
    token: string;
    new_password: string;
  }): Promise<{ success: boolean; message: string }> => {
    const response = await api.post('/auth/reset-password/', data);
    return response.data;
  },
};
