import { api } from './api';
import { Organization, OrganizationMember, OrganizationInvitation, OrgRole } from '../types/auth';

export const orgService = {
  getOrganizations: async (): Promise<Organization[]> => {
    const response = await api.get<{ results?: Organization[] } | Organization[]>('/organizations/');
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.results || [];
  },

  getOrganization: async (id: string): Promise<Organization> => {
    const response = await api.get<Organization>(`/organizations/${id}/`);
    return response.data;
  },

  createOrganization: async (data: {
    name: string;
    description?: string;
    website?: string;
    billing_email?: string;
  }): Promise<{ success: boolean; organization: Organization }> => {
    const response = await api.post('/organizations/', data);
    return response.data;
  },

  getMembers: async (orgId: string): Promise<OrganizationMember[]> => {
    const response = await api.get<OrganizationMember[]>(`/organizations/${orgId}/members/`);
    return response.data;
  },

  inviteMember: async (orgId: string, email: string, role: OrgRole): Promise<{ success: boolean; invitation: OrganizationInvitation }> => {
    const response = await api.post(`/organizations/${orgId}/members/`, { email, role });
    return response.data;
  },

  updateMemberRole: async (orgId: string, memberId: string, role: OrgRole) => {
    const response = await api.patch(`/organizations/${orgId}/members/${memberId}/`, { role });
    return response.data;
  },

  removeMember: async (orgId: string, memberId: string) => {
    const response = await api.delete(`/organizations/${orgId}/members/${memberId}/`);
    return response.data;
  },

  getInvitations: async (orgId: string): Promise<OrganizationInvitation[]> => {
    const response = await api.get<OrganizationInvitation[]>(`/organizations/${orgId}/invitations/`);
    return response.data;
  },

  approveInvitation: async (orgId: string, invitationId: string): Promise<{ success: boolean; message: string; member: OrganizationMember }> => {
    const response = await api.post(`/organizations/${orgId}/invitations/${invitationId}/approve/`);
    return response.data;
  },

  cancelInvitation: async (orgId: string, invitationId: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/organizations/${orgId}/invitations/${invitationId}/`);
    return response.data;
  },

  getInvitationInfo: async (token: string): Promise<OrganizationInvitation & { organization_name: string; organization_slug: string }> => {
    const response = await api.get(`/organizations/invitations/info/?token=${token}`);
    return response.data;
  },

  acceptInvitation: async (token: string) => {
    const response = await api.post('/organizations/invitations/accept/', { token });
    return response.data;
  },
};
