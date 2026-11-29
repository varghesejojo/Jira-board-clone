import { create } from 'zustand';
import { User, AuthTokens, UserOrganization } from '../types/auth';
import { useTenantStore } from './tenantStore';

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (user: User, tokens: AuthTokens, organizations?: UserOrganization[]) => void;
  setUser: (user: User) => void;
  logout: () => void;
  initAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  tokens: null,
  isAuthenticated: false,
  isLoading: true,

  setAuth: (user, tokens) => {
    localStorage.setItem('jira_user', JSON.stringify(user));
    localStorage.setItem('jira_auth_tokens', JSON.stringify(tokens));
    set({ user, tokens, isAuthenticated: true, isLoading: false });
  },

  setUser: (user) => {
    localStorage.setItem('jira_user', JSON.stringify(user));
    set({ user });
  },

  logout: () => {
    localStorage.removeItem('jira_user');
    localStorage.removeItem('jira_auth_tokens');
    localStorage.removeItem('jira_active_org_id');
    localStorage.removeItem('jira_organizations');
    localStorage.removeItem('jira_current_project_id');
    useTenantStore.setState({ activeOrganization: null, organizations: [] });
    set({ user: null, tokens: null, isAuthenticated: false, isLoading: false });
  },

  initAuth: () => {
    try {
      const userStr = localStorage.getItem('jira_user');
      const tokensStr = localStorage.getItem('jira_auth_tokens');
      if (userStr && tokensStr) {
        const user = JSON.parse(userStr);
        const tokens = JSON.parse(tokensStr);
        set({ user, tokens, isAuthenticated: true, isLoading: false });
        return;
      }
    } catch (e) {
      localStorage.removeItem('jira_user');
      localStorage.removeItem('jira_auth_tokens');
    }
    set({ user: null, tokens: null, isAuthenticated: false, isLoading: false });
  },
}));
