import React, { useState, useEffect } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { projectService } from '../../services/projectService';
import { orgService } from '../../services/orgService';
import { useTenantStore } from '../../stores/tenantStore';
import { useProjectStore } from '../../stores/projectStore';
import { ProjectType, ProjectPriority, Project } from '../../types/project';
import { OrganizationMember } from '../../types/auth';
import { X, FolderKanban, AlertCircle } from 'lucide-react';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (project: Project) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ isOpen, onClose, onCreated }) => {
  const { activeOrganization, organizations, setActiveOrganization } = useTenantStore();
  const { setCurrentProject } = useProjectStore();

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [isKeyManuallyEdited, setIsKeyManuallyEdited] = useState(false);
  const [projectType, setProjectType] = useState<ProjectType>('SCRUM');
  const [priority, setPriority] = useState<ProjectPriority>('MEDIUM');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [leadId, setLeadId] = useState('');
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!activeOrganization && organizations.length > 0) {
      setActiveOrganization(organizations[0]);
    }
  }, [activeOrganization, organizations, setActiveOrganization]);

  useEffect(() => {
    if (activeOrganization?.id && isOpen) {
      orgService.getMembers(activeOrganization.id).then(setOrgMembers).catch(console.error);
    }
  }, [activeOrganization?.id, isOpen]);

  // Auto-suggest project key from name
  useEffect(() => {
    if (!isKeyManuallyEdited && name) {
      const words = name.trim().split(/\s+/).filter(Boolean);
      let suggested = '';
      if (words.length === 1) {
        suggested = words[0].slice(0, 4).toUpperCase();
      } else {
        suggested = words.slice(0, 4).map((w) => w[0]).join('').toUpperCase();
      }
      setKey(suggested.replace(/[^A-Z0-9]/g, ''));
    }
  }, [name, isKeyManuallyEdited]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await projectService.createProject({
        name,
        key: key.toUpperCase(),
        project_type: projectType,
        description,
        priority,
        start_date: startDate || null,
        end_date: endDate || null,
        lead_id: leadId || null,
        organization_id: activeOrganization?.id,
      } as any);

      setCurrentProject(res.project);
      if (onCreated) onCreated(res.project);
      onClose();
    } catch (err: any) {
      const data = err.response?.data;
      let msg = 'Failed to create project.';

      if (typeof data === 'string') {
        msg = data;
      } else if (data?.detail) {
        msg = data.detail;
      } else if (data?.message) {
        msg = data.message;
      } else if (data?.key) {
        msg = Array.isArray(data.key) ? data.key.join(' ') : String(data.key);
      } else if (data?.name) {
        msg = Array.isArray(data.name) ? data.name.join(' ') : String(data.name);
      } else if (data?.errors) {
        const firstVal = Object.values(data.errors)[0];
        msg = Array.isArray(firstVal) ? firstVal.join(' ') : String(firstVal);
      } else if (err.message) {
        msg = err.message;
      }

      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-lg">
            <FolderKanban className="w-5 h-5 text-blue-600" />
            Create New Project
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="proj-name">Project Name</Label>
              <Input
                id="proj-name"
                placeholder="e.g. Web Platform"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="proj-key" className="flex items-center justify-between">
                <span>Key</span>
                <span className="text-[10px] text-slate-400 font-normal">e.g. WEB</span>
              </Label>
              <Input
                id="proj-key"
                placeholder="WEB"
                value={key}
                maxLength={10}
                onChange={(e) => {
                  setIsKeyManuallyEdited(true);
                  setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                }}
                required
                className="font-mono uppercase font-bold"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Project Methodology & Type</Label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { type: 'SCRUM', label: 'Scrum', desc: 'Sprint cycles & burndown' },
                { type: 'KANBAN', label: 'Kanban', desc: 'Continuous flow & WIP limits' },
                { type: 'GENERAL', label: 'General', desc: 'Basic task management' },
              ].map((t) => (
                <button
                  type="button"
                  key={t.type}
                  onClick={() => setProjectType(t.type as ProjectType)}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    projectType === t.type
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-1 ring-blue-600'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="font-bold text-xs block">{t.label}</span>
                  <span className="text-[10px] text-slate-500 leading-tight block mt-0.5">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="proj-lead">Project Lead / Manager</Label>
              <select
                id="proj-lead"
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-slate-900 dark:text-white"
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
              <Label htmlFor="proj-priority">Default Priority</Label>
              <select
                id="proj-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-slate-900 dark:text-white"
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
              <Label htmlFor="start-date">Start Date</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="end-date">Target End Date</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="proj-desc">Project Description</Label>
            <textarea
              id="proj-desc"
              rows={2}
              placeholder="Outline project objectives and team milestones..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              Create Project
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
