import React, { useState, useEffect } from 'react';
import { useTenantStore } from '../../stores/tenantStore';
import { useAuthStore } from '../../stores/authStore';
import { orgService } from '../../services/orgService';
import { OrganizationMember, OrganizationInvitation, OrgRole } from '../../types/auth';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Badge } from '../../components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import {
  Building2,
  Users,
  UserPlus,
  Mail,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Crown,
  Copy,
  Check,
  UserCheck
} from 'lucide-react';

export const OrgSettingsPage: React.FC = () => {
  const { activeOrganization } = useTenantStore();
  const { user } = useAuthStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    activeOrganization?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN' ||
    (user as any)?.is_superuser;

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('MEMBER');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchOrgData = async () => {
    if (!activeOrganization) return;
    setIsLoading(true);
    try {
      const [membersData, invitesData] = await Promise.all([
        orgService.getMembers(activeOrganization.id),
        orgService.getInvitations(activeOrganization.id),
      ]);
      setMembers(membersData);
      setInvitations(invitesData);
    } catch (e) {
      console.error('Failed to fetch org details', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrgData();
  }, [activeOrganization?.id]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganization) return;
    setInviteLoading(true);
    setMessage(null);

    try {
      await orgService.inviteMember(activeOrganization.id, inviteEmail, inviteRole);
      setMessage({ text: `Invitation sent to ${inviteEmail}`, type: 'success' });
      setInviteEmail('');
      setIsInviteOpen(false);
      fetchOrgData();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.email || 'Failed to send invite.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error sending invite', type: 'error' });
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: OrgRole) => {
    if (!activeOrganization) return;
    try {
      await orgService.updateMemberRole(activeOrganization.id, memberId, newRole);
      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m))
      );
      setMessage({ text: 'Member role updated successfully.', type: 'success' });
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.detail || 'Failed to update role.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error updating role', type: 'error' });
    }
  };

  const handleRemoveMember = async (memberId: string, memberName: string) => {
    if (!activeOrganization) return;
    if (!confirm(`Are you sure you want to remove ${memberName} from this organization?`)) return;

    try {
      await orgService.removeMember(activeOrganization.id, memberId);
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      setMessage({ text: 'Member removed from organization.', type: 'success' });
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.detail || 'Failed to remove member.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error removing member', type: 'error' });
    }
  };

  const handleApproveInvite = async (invitationId: string, email: string) => {
    if (!activeOrganization) return;
    setApprovingId(invitationId);
    setMessage(null);
    try {
      const res = await orgService.approveInvitation(activeOrganization.id, invitationId);
      setMessage({ text: res.message || `Approved ${email}! They are now an active member.`, type: 'success' });
      fetchOrgData();
    } catch (err: any) {
      const errs = err.response?.data?.errors;
      let msg = err.response?.data?.message || err.response?.data?.detail || 'Failed to approve invitation.';
      if (errs) {
        if (typeof errs === 'string') msg = errs;
        else if (Array.isArray(errs)) msg = errs[0];
        else if (typeof errs === 'object') {
          const firstVal = Object.values(errs)[0];
          msg = Array.isArray(firstVal) ? (firstVal as string[])[0] : String(firstVal);
        }
      }
      setMessage({ text: typeof msg === 'string' ? msg : 'Error approving invitation', type: 'error' });
    } finally {
      setApprovingId(null);
    }
  };

  const handleCopyInviteLink = (token: string) => {
    const url = `${window.location.origin}/invite/accept?token=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setMessage({ text: 'Invite link copied to clipboard! Share it with the invitee to join directly.', type: 'success' });
    setTimeout(() => setCopiedToken(null), 3000);
  };

  const handleCancelInvite = async (invitationId: string, email: string) => {
    if (!activeOrganization) return;
    if (!confirm(`Are you sure you want to cancel the invitation for ${email}?`)) return;
    try {
      await orgService.cancelInvitation(activeOrganization.id, invitationId);
      setMessage({ text: `Invitation for ${email} cancelled.`, type: 'success' });
      fetchOrgData();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.detail || 'Failed to cancel invitation.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error cancelling invitation', type: 'error' });
    }
  };

  if (!activeOrganization) {
    return (
      <div className="p-8 text-center text-slate-500">
        No organization selected. Please create or choose an organization.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-6 h-6 text-blue-600" />
            {activeOrganization.name} {isOrgAdmin ? 'Settings' : 'Team Directory'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isOrgAdmin
              ? 'Manage organization members, role-based access, and workspace security.'
              : 'View organization members, departments, and active team collaborators.'}
          </p>
        </div>

        {isOrgAdmin && (
          <Button onClick={() => setIsInviteOpen(true)} className="sm:self-center">
            <UserPlus className="w-4 h-4 mr-2" />
            Invite Member
          </Button>
        )}
      </div>

      {/* Notifications banner */}
      {message && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/50 dark:border-red-800 dark:text-red-300'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {message.text}
          </span>
          <button onClick={() => setMessage(null)} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Organization Profile Overview Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-500" />
            Tenant Configuration
          </CardTitle>
          <CardDescription>Organization identifier and subscription plan.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Slug / Tenant Key</span>
              <span className="font-mono font-medium text-slate-900 dark:text-white">
                {activeOrganization.slug}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Your Role</span>
              <Badge variant="default" className="font-semibold">
                {(activeOrganization as any).role || (activeOrganization as any).user_role || 'ORG_ADMIN'}
              </Badge>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Active Collaborators</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {members.length} Member{members.length !== 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Members List Table Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              Organization Members ({members.length})
            </CardTitle>
            <CardDescription>Assign roles and manage access for all members.</CardDescription>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Member</th>
                  <th className="py-3 px-6">Email</th>
                  <th className="py-3 px-6">Role</th>
                  <th className="py-3 px-6">Joined Date</th>
                  {isOrgAdmin && <th className="py-3 px-6 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((member) => {
                  const isSelf = member.user.id === user?.id;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300 font-semibold flex items-center justify-center text-xs">
                            {member.user.first_name?.[0]?.toUpperCase() || member.user.email[0].toUpperCase()}
                          </div>
                          <div>
                            <span className="font-medium text-slate-900 dark:text-white block">
                              {member.user.full_name || member.user.username}
                              {isSelf && (
                                <span className="ml-1.5 text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">
                                  You
                                </span>
                              )}
                            </span>
                            <span className="text-xs text-slate-400">{member.user.job_title || 'Team Member'}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-6 text-slate-600 dark:text-slate-300">
                        {member.user.email}
                      </td>

                      <td className="py-3.5 px-6">
                        {isOrgAdmin ? (
                          <select
                            value={member.role}
                            onChange={(e) => handleRoleChange(member.id, e.target.value as OrgRole)}
                            disabled={isSelf}
                            className="text-xs font-medium bg-slate-100 dark:bg-slate-800 border-none rounded-md px-2.5 py-1 text-slate-900 dark:text-white cursor-pointer focus:ring-1 focus:ring-blue-500 disabled:opacity-75 disabled:cursor-not-allowed"
                          >
                            <option value="ORG_ADMIN">Organization Admin</option>
                            <option value="MEMBER">Member (Full Access)</option>
                            <option value="GUEST">Guest (Restricted)</option>
                          </select>
                        ) : (
                          <Badge variant={member.role === 'ORG_ADMIN' ? 'default' : 'secondary'}>
                            {member.role === 'ORG_ADMIN' ? 'Organization Admin' : member.role === 'MEMBER' ? 'Member (Full Access)' : 'Guest (Restricted)'}
                          </Badge>
                        )}
                      </td>

                      <td className="py-3.5 px-6 text-xs text-slate-400">
                        {new Date(member.created_at).toLocaleDateString()}
                      </td>

                      {isOrgAdmin && (
                        <td className="py-3.5 px-6 text-right">
                          {!isSelf && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveMember(member.id, member.user.full_name || member.user.email)}
                              className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 h-8 px-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}

                {members.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={isOrgAdmin ? 5 : 4} className="py-8 text-center text-slate-400 text-xs">
                      No members found in this organization.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pending Invitations Card */}
      {isOrgAdmin && invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-500" />
              Pending Invitations ({invitations.length})
            </CardTitle>
            <CardDescription>Invitations sent to prospective members awaiting acceptance.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-6">Email</th>
                    <th className="py-2.5 px-6">Assigned Role</th>
                    <th className="py-2.5 px-6">Invited By</th>
                    <th className="py-2.5 px-6">Expires</th>
                    <th className="py-2.5 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {invitations.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-6 font-medium text-slate-900 dark:text-white">{inv.email}</td>
                      <td className="py-3 px-6"><Badge variant="secondary">{inv.role}</Badge></td>
                      <td className="py-3 px-6 text-slate-500">{inv.invited_by_name || 'Admin'}</td>
                      <td className="py-3 px-6 text-slate-400">{new Date(inv.expires_at).toLocaleDateString()}</td>
                      <td className="py-3 px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleApproveInvite(inv.id, inv.email)}
                            disabled={approvingId === inv.id}
                            className="h-7 px-2.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800"
                            title="Directly approve and add this member now"
                          >
                            <UserCheck className="w-3.5 h-3.5 mr-1" />
                            {approvingId === inv.id ? 'Approving...' : 'Direct Approve'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyInviteLink(inv.token)}
                            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                            title="Copy Direct Invite Link"
                          >
                            {copiedToken === inv.token ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCancelInvite(inv.id, inv.email)}
                            className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                            title="Revoke / Cancel Invitation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Invite Member Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-lg">
                <UserPlus className="w-5 h-5 text-blue-600" />
                Invite Team Member
              </div>
              <button
                onClick={() => setIsInviteOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="mt-4 space-y-4">
              <div className="space-y-1">
                <Label htmlFor="invite-email">Member's Email Address</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="colleague@company.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="invite-role">Assigned Role</Label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                  className="w-full text-sm rounded-md border border-input bg-transparent px-3 py-2 shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-slate-900 dark:text-white"
                >
                  <option value="MEMBER">Member (Create and manage assigned issues)</option>
                  <option value="ORG_ADMIN">Organization Admin (Full settings access)</option>
                  <option value="GUEST">Guest (View only)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setIsInviteOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={inviteLoading}>
                  Send Invitation
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
