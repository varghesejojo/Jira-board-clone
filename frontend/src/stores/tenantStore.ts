import { create } from 'zustand';
import { Organization, UserOrganization } from '../types/auth';
import { orgService } from '../services/orgService';

interface TenantState {
  activeOrganization: Organization | UserOrganization | null;
  organizations: (Organization | UserOrganization)[];
  setActiveOrganization: (org: Organization | UserOrganization) => void;
  setOrganizations: (orgs: (Organization | UserOrganization)[]) => void;
  initTenant: () => Promise<void>;
}

export const useTenantStore = create<TenantState>((set, get) => ({
  activeOrganization: null,
  organizations: [],

  setActiveOrganization: (org) => {
    localStorage.setItem('jira_active_org_id', org.id);
    set({ activeOrganization: org });
  },

  setOrganizations: (orgs) => {
    try {
      localStorage.setItem('jira_organizations', JSON.stringify(orgs));
    } catch (e) {
      console.error(e);
    }

    const savedOrgId = localStorage.getItem('jira_active_org_id') || get().activeOrganization?.id;
    const nextActive = orgs.find((o) => o.id === savedOrgId) || orgs[0] || null;
    if (nextActive) {
      localStorage.setItem('jira_active_org_id', nextActive.id);
    } else {
      localStorage.removeItem('jira_active_org_id');
    }

    set({ organizations: orgs, activeOrganization: nextActive });
  },

  initTenant: async () => {
    // 1. Restore cached organizations & active organization from localStorage
    try {
      const savedOrgsStr = localStorage.getItem('jira_organizations');
      let localOrgs: (Organization | UserOrganization)[] = [];
      if (savedOrgsStr) {
        localOrgs = JSON.parse(savedOrgsStr);
        set({ organizations: localOrgs });
      }

      const savedOrgId = localStorage.getItem('jira_active_org_id');
      if (localOrgs.length > 0) {
        const found = localOrgs.find((o) => o.id === savedOrgId) || localOrgs[0];
        set({ activeOrganization: found });
        localStorage.setItem('jira_active_org_id', found.id);
      }
    } catch (e) {
      console.error(e);
    }

    // 2. Fetch fresh list from API if authenticated
    const tokens = localStorage.getItem('jira_auth_tokens');
    if (tokens) {
      try {
        const freshOrgs = await orgService.getOrganizations();
        if (Array.isArray(freshOrgs) && freshOrgs.length > 0) {
          get().setOrganizations(freshOrgs);
        }
      } catch (err) {
        // Silently ignore if not authorized or network failure
      }
    }
  },
}));
