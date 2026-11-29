import React, { useState, useEffect } from 'react';
import { teamService } from '../../services/teamService';
import { orgService } from '../../services/orgService';
import { useTenantStore } from '../../stores/tenantStore';
import { useAuthStore } from '../../stores/authStore';
import { Team, TeamRole } from '../../types/team';
import { OrganizationMember } from '../../types/auth';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card';
import {
  Users2,
  Plus,
  Trash2,
  X,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Crown
} from 'lucide-react';

export const TeamsPage: React.FC = () => {
  const { activeOrganization } = useTenantStore();
  const { user } = useAuthStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    (activeOrganization as any)?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';

  const [teams, setTeams] = useState<Team[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Create Team modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [leadId, setLeadId] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Add Member to team modal
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<TeamRole>('MEMBER');
  const [addMemLoading, setAddMemLoading] = useState(false);

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchTeamsData = async () => {
    if (!activeOrganization) return;
    setIsLoading(true);
    try {
      const [teamsData, membersData] = await Promise.all([
        teamService.getTeams(),
        orgService.getMembers(activeOrganization.id),
      ]);
      setTeams(teamsData);
      setOrgMembers(membersData);
    } catch (e) {
      console.error('Failed to load teams', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTeamsData();
  }, [activeOrganization?.id]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);
    setMessage(null);

    try {
      await teamService.createTeam({
        name: teamName,
        description: teamDesc,
        lead_id: leadId || null,
      });
      setMessage({ text: `Team '${teamName}' created successfully.`, type: 'success' });
      setTeamName('');
      setTeamDesc('');
      setLeadId('');
      setIsCreateOpen(false);
      fetchTeamsData();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.name || 'Failed to create team.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error creating team', type: 'error' });
    } finally {
      setCreateLoading(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeamId || !selectedUserId) return;
    setAddMemLoading(true);
    setMessage(null);

    try {
      await teamService.addMember(activeTeamId, {
        user_id: selectedUserId,
        role: selectedRole,
      });
      setMessage({ text: 'Team member added.', type: 'success' });
      setActiveTeamId(null);
      setSelectedUserId('');
      fetchTeamsData();
    } catch (err: any) {
      setMessage({ text: 'Failed to add member to team.', type: 'error' });
    } finally {
      setAddMemLoading(false);
    }
  };

  const handleRemoveMember = async (teamId: string, memberId: string) => {
    if (!confirm('Remove member from this team?')) return;
    try {
      await teamService.removeMember(teamId, memberId);
      setMessage({ text: 'Member removed from team.', type: 'success' });
      fetchTeamsData();
    } catch (err) {
      setMessage({ text: 'Failed to remove team member.', type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Users2 className="w-6 h-6 text-blue-600" />
            Teams & Departments
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Group organization members into cross-functional teams to streamline task assignment.
          </p>
        </div>

        {isOrgAdmin && (
          <Button onClick={() => setIsCreateOpen(true)} className="sm:self-center">
            <Plus className="w-4 h-4 mr-2" />
            Create Team
          </Button>
        )}
      </div>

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

      {/* Teams Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {teams.map((team) => {
          const canManageTeam = isOrgAdmin || (team.lead && team.lead.id === user?.id);

          return (
            <Card key={team.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg font-bold">{team.name}</CardTitle>
                    <CardDescription className="mt-1 line-clamp-2">
                      {team.description || 'No team description provided.'}
                    </CardDescription>
                  </div>
                  {canManageTeam && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveTeamId(team.id)}
                      className="h-8 text-xs shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                      Add
                    </Button>
                  )}
                </div>

                {team.lead && (
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    <span>Team Lead:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {team.lead.full_name || team.lead.username}
                    </span>
                  </div>
                )}
              </CardHeader>

              <CardContent>
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-500 block">
                    Members ({team.members?.length || team.member_count})
                  </span>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                    {team.members?.map((mem) => (
                      <div key={mem.id} className="py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 font-bold flex items-center justify-center text-[10px] text-slate-600 dark:text-slate-300">
                            {mem.user.first_name?.[0]?.toUpperCase() || mem.user.email[0].toUpperCase()}
                          </div>
                          <div>
                            <span className="font-medium text-slate-800 dark:text-slate-200 block">
                              {mem.user.full_name || mem.user.username}
                            </span>
                            <span className="text-[10px] text-slate-400">{mem.role}</span>
                          </div>
                        </div>

                        {canManageTeam && (
                          <button
                            onClick={() => handleRemoveMember(team.id, mem.id)}
                            className="text-slate-400 hover:text-red-500 p-1"
                            title="Remove member from team"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {(!team.members || team.members.length === 0) && (
                    <div className="py-3 text-center text-xs text-slate-400">
                      No members assigned to this team yet.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}

        {teams.length === 0 && !isLoading && (
          <div className="col-span-full p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40">
            <Users2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-800 dark:text-slate-200 text-base">No teams created</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Organize your collaborators into Frontend, Backend, QA, and DevOps squads.
            </p>
            {isOrgAdmin && (
              <Button onClick={() => setIsCreateOpen(true)} className="mt-4">
                <Plus className="w-4 h-4 mr-2" />
                Create First Team
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Create Team Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-base">
                <Users2 className="w-5 h-5 text-blue-600" />
                Create New Team
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="mt-4 space-y-4">
              <div className="space-y-1">
                <Label htmlFor="team-name">Team Name</Label>
                <Input
                  id="team-name"
                  placeholder="e.g. Core Engineering"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="team-lead">Team Lead</Label>
                <select
                  id="team-lead"
                  value={leadId}
                  onChange={(e) => setLeadId(e.target.value)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
                >
                  <option value="">Default (You)</option>
                  {orgMembers.map((m) => (
                    <option key={m.user.id} value={m.user.id}>
                      {m.user.full_name || m.user.username} ({m.user.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="team-desc">Description (Optional)</Label>
                <textarea
                  id="team-desc"
                  rows={2}
                  placeholder="Team responsibilities and project assignments..."
                  value={teamDesc}
                  onChange={(e) => setTeamDesc(e.target.value)}
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={createLoading}>
                  Create Team
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {activeTeamId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-base">
                <UserPlus className="w-5 h-5 text-blue-600" />
                Add Member to Team
              </div>
              <button
                onClick={() => setActiveTeamId(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="mt-4 space-y-4">
              <div className="space-y-1">
                <Label htmlFor="select-team-user">Select Member</Label>
                <select
                  id="select-team-user"
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  required
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Choose Member --</option>
                  {orgMembers.map((m) => (
                    <option key={m.user.id} value={m.user.id}>
                      {m.user.full_name || m.user.username} ({m.user.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="select-team-role">Role in Team</Label>
                <select
                  id="select-team-role"
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as TeamRole)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
                >
                  <option value="MEMBER">Member</option>
                  <option value="LEAD">Team Lead</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setActiveTeamId(null)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={addMemLoading}>
                  Add to Team
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
