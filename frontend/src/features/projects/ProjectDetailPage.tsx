import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { projectService } from '../../services/projectService';
import { orgService } from '../../services/orgService';
import { useTenantStore } from '../../stores/tenantStore';
import { useAuthStore } from '../../stores/authStore';
import { Project, ProjectMembership, ProjectRole, ProjectPriority, ProjectStatus } from '../../types/project';
import { OrganizationMember } from '../../types/auth';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Badge } from '../../components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../../components/ui/card';
import {
  Users,
  UserPlus,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Archive,
  ArrowLeft,
  History
} from 'lucide-react';
import { ActivityFeed } from '../issues/ActivityFeed';

export const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeOrganization } = useTenantStore();
  const { user } = useAuthStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    (activeOrganization as any)?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';

  const [project, setProject] = useState<Project | null>(null);
  const isProjectLead =
    project?.lead?.id === user?.id ||
    (project as any)?.user_role === 'PROJECT_LEAD' ||
    (project as any)?.user_role === 'PROJECT_MANAGER';
  const canManageProject = isOrgAdmin || isProjectLead;
  const [members, setMembers] = useState<ProjectMembership[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Edit project state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<ProjectPriority>('MEDIUM');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Add member modal
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<ProjectRole>('DEVELOPER');
  const [isAddingMember, setIsAddingMember] = useState(false);

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchProjectData = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const [projData, membersData] = await Promise.all([
        projectService.getProject(id),
        projectService.getMembers(id),
      ]);
      setProject(projData);
      setMembers(membersData);
      setName(projData.name);
      setDescription(projData.description || '');
      setPriority(projData.priority);
      setStatus(projData.status);
      setStartDate(projData.start_date || '');
      setEndDate(projData.end_date || '');

      if (activeOrganization?.id) {
        const orgMems = await orgService.getMembers(activeOrganization.id);
        setOrgMembers(orgMems);
      }
    } catch (err) {
      console.error('Failed to load project details', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectData();
  }, [id, activeOrganization?.id]);

  const handleUpdateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setIsSaving(true);
    setMessage(null);

    try {
      const updated = await projectService.updateProject(id, {
        name,
        description,
        priority,
        status,
        start_date: startDate || null,
        end_date: endDate || null,
      });
      setProject(updated);
      setMessage({ text: 'Project configuration updated.', type: 'success' });
    } catch (err: any) {
      setMessage({ text: 'Failed to update project settings.', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !selectedUserId) return;
    setIsAddingMember(true);
    setMessage(null);

    try {
      await projectService.addMember(id, {
        user_id: selectedUserId,
        role: selectedRole,
      });
      setMessage({ text: 'Project member added successfully.', type: 'success' });
      setIsAddMemberOpen(false);
      setSelectedUserId('');
      const updatedMembers = await projectService.getMembers(id);
      setMembers(updatedMembers);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors || 'Failed to add project member.';
      setMessage({ text: typeof msg === 'string' ? msg : 'Error adding member', type: 'error' });
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: ProjectRole) => {
    if (!id) return;
    try {
      await projectService.updateMemberRole(id, memberId, role);
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
      setMessage({ text: 'Project role updated.', type: 'success' });
    } catch (err) {
      setMessage({ text: 'Failed to update role.', type: 'error' });
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    if (!id) return;
    if (!confirm(`Remove ${name} from this project?`)) return;

    try {
      await projectService.removeMember(id, memberId);
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      setMessage({ text: 'Member removed from project.', type: 'success' });
    } catch (err) {
      setMessage({ text: 'Failed to remove member.', type: 'error' });
    }
  };

  const handleToggleArchive = async () => {
    if (!id) return;
    try {
      const res = await projectService.toggleArchive(id);
      setStatus(res.status as ProjectStatus);
      if (project) setProject({ ...project, status: res.status as ProjectStatus });
      setMessage({ text: res.message || 'Status updated', type: 'success' });
    } catch (err) {
      setMessage({ text: 'Failed to toggle archive status.', type: 'error' });
    }
  };

  if (!project && !isLoading) {
    return (
      <div className="p-8 text-center text-slate-500">
        Project not found or you do not have permission to view it.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/projects')}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                {project?.key}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {project?.name}
              </h1>
              <Badge variant={project?.status === 'ACTIVE' ? 'success' : 'secondary'}>
                {project?.status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Type: {project?.project_type} • Lead: {project?.lead?.full_name || 'Unassigned'}
            </p>
          </div>
        </div>

        {canManageProject && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleToggleArchive}>
              <Archive className="w-4 h-4 mr-2" />
              {project?.status === 'ARCHIVED' ? 'Restore Project' : 'Archive Project'}
            </Button>
            <Button size="sm" onClick={() => setIsAddMemberOpen(true)}>
              <UserPlus className="w-4 h-4 mr-2" />
              Add Member
            </Button>
          </div>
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

      {/* Project Settings Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Project General Settings</CardTitle>
          <CardDescription>
            {canManageProject
              ? 'Update project name, priorities, and delivery timeline.'
              : 'View project name, priorities, and delivery timeline.'}
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleUpdateProject}>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label htmlFor="detail-name">Project Name</Label>
                <Input
                  id="detail-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!canManageProject}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="detail-priority">Priority</Label>
                <select
                  id="detail-priority"
                  value={priority}
                  disabled={!canManageProject}
                  onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-800 dark:text-slate-200 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value="HIGHEST">Highest</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                  <option value="LOWEST">Lowest</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="detail-start">Start Date</Label>
                <Input
                  id="detail-start"
                  type="date"
                  value={startDate}
                  disabled={!canManageProject}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="detail-end">Target End Date</Label>
                <Input
                  id="detail-end"
                  type="date"
                  value={endDate}
                  disabled={!canManageProject}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="detail-desc">Description</Label>
              <textarea
                id="detail-desc"
                rows={2}
                value={description}
                disabled={!canManageProject}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </CardContent>
          {canManageProject && (
            <CardFooter>
              <Button type="submit" isLoading={isSaving}>
                Save Settings
              </Button>
            </CardFooter>
          )}
        </form>
      </Card>

      {/* Project Members List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            Project Members ({members.length})
          </CardTitle>
          <CardDescription>
            Team members with access to this project and their functional roles.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Member</th>
                  <th className="py-3 px-6">Email</th>
                  <th className="py-3 px-6">Project Role</th>
                  <th className="py-3 px-6">Assigned Date</th>
                  {canManageProject && <th className="py-3 px-6 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {members.map((mem) => (
                  <tr key={mem.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-6 font-medium text-slate-900 dark:text-white flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300 font-bold flex items-center justify-center text-[11px]">
                        {mem.user.first_name?.[0]?.toUpperCase() || mem.user.email[0].toUpperCase()}
                      </div>
                      <span>{mem.user.full_name || mem.user.username}</span>
                    </td>
                    <td className="py-3 px-6 text-slate-500">{mem.user.email}</td>
                    <td className="py-3 px-6">
                      {canManageProject ? (
                        <select
                          value={mem.role}
                          onChange={(e) => handleRoleChange(mem.id, e.target.value as ProjectRole)}
                          className="text-xs bg-slate-100 dark:bg-slate-800 border-none rounded-md px-2 py-1 text-slate-800 dark:text-slate-200"
                        >
                          <option value="PROJECT_MANAGER">Project Manager</option>
                          <option value="DEVELOPER">Developer</option>
                          <option value="TESTER">Tester</option>
                          <option value="VIEWER">Viewer</option>
                        </select>
                      ) : (
                        <Badge variant="secondary">{mem.role}</Badge>
                      )}
                    </td>
                    <td className="py-3 px-6 text-slate-400">{new Date(mem.created_at).toLocaleDateString()}</td>
                    {canManageProject && (
                      <td className="py-3 px-6 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMember(mem.id, mem.user.full_name || mem.user.email)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 h-7 px-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Real-time Project Activity Stream */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <History className="w-4 h-4 text-purple-600" />
            Live Project Activity
          </CardTitle>
          <CardDescription>
            Real-time audit log of issue status updates, comments, and sprint assignments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityFeed projectId={project?.id} />
        </CardContent>
      </Card>

      {/* Add Member Modal */}
      {isAddMemberOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-base">
                <UserPlus className="w-5 h-5 text-blue-600" />
                Add Member to {project?.key}
              </div>
              <button
                onClick={() => setIsAddMemberOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="mt-4 space-y-4">
              <div className="space-y-1">
                <Label htmlFor="select-member">Select Organization Member</Label>
                <select
                  id="select-member"
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  required
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-slate-900 dark:text-white"
                >
                  <option value="">-- Choose Member --</option>
                  {orgMembers
                    .filter((om) => !members.some((pm) => pm.user.id === om.user.id))
                    .map((m) => (
                      <option key={m.user.id} value={m.user.id}>
                        {m.user.full_name || m.user.username} ({m.user.email})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="select-role">Project Role</Label>
                <select
                  id="select-role"
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as ProjectRole)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-slate-900 dark:text-white"
                >
                  <option value="DEVELOPER">Developer (Create & move issues)</option>
                  <option value="PROJECT_MANAGER">Project Manager (Sprints, settings)</option>
                  <option value="TESTER">Tester (QA & verification)</option>
                  <option value="VIEWER">Viewer (Read-only)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setIsAddMemberOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={isAddingMember}>
                  Add Member
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
