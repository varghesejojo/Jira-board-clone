export interface User {
  id: string;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  avatar_url?: string;
  job_title?: string;
  department?: string;
  phone_number?: string;
  timezone?: string;
  is_verified: boolean;
  created_at: string;
}

export type OrgRole = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'MEMBER' | 'GUEST';

export interface UserOrganization {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
  logo_url?: string;
  user_role?: OrgRole;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url?: string;
  website?: string;
  billing_email?: string;
  subscription_tier: 'FREE' | 'STANDARD' | 'PREMIUM' | 'ENTERPRISE';
  is_active: boolean;
  member_count: number;
  user_role?: OrgRole;
  role?: OrgRole;
  created_at: string;
}

export interface OrganizationMember {
  id: string;
  organization: string;
  user: User;
  role: OrgRole;
  is_active: boolean;
  created_at: string;
}

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: OrgRole;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
  invited_by_name: string;
  token: string;
  created_at: string;
  expires_at: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  user: User;
  organizations?: UserOrganization[];
  organization?: UserOrganization;
  tokens: AuthTokens;
}
