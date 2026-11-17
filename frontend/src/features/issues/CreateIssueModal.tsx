import React, { useState, useEffect } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useTenantStore } from '../../stores/tenantStore';
import { projectService } from '../../services/projectService';
import { issueService } from '../../services/issueService';
import { workflowService } from '../../services/workflowService';
import { Issue, IssueType, IssuePriority, WorkflowStatus } from '../../types/issue';
import { Project, ProjectMembership } from '../../types/project';
import { renderIssueTypeIcon, renderPriorityIcon } from '../../utils/issueIcons';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { X, Plus, AlertCircle } from 'lucide-react';

interface CreateIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (issue: Issue) => void;
  defaultStatusId?: string;
}

export const CreateIssueModal: React.FC<CreateIssueModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  defaultStatusId,
}) => {
  const { currentProject } = useProjectStore();
  const { activeOrganization } = useTenantStore();

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [statuses, setStatuses] = useState<WorkflowStatus[]>([]);
  const [members, setMembers] = useState<ProjectMembership[]>([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [issueType, setIssueType] = useState<IssueType>('TASK');
  const [priority, setPriority] = useState<IssuePriority>('MEDIUM');
  const [statusId, setStatusId] = useState<string>('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [storyPoints, setStoryPoints] = useState<string>('');
  const [estimatedHours, setEstimatedHours] = useState<string>('');
  const [dueDate, setDueDate] = useState('');
  const [labels, setLabels] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (activeOrganization?.id && isOpen) {
      projectService.getProjects({ status: 'ACTIVE' }).then((data) => {
        setProjects(data);
        if (currentProject) {
          setSelectedProjectId(currentProject.id);
        } else if (data.length > 0) {
          setSelectedProjectId(data[0].id);
        }
      });
    }
  }, [activeOrganization?.id, isOpen, currentProject]);

  useEffect(() => {
    if (selectedProjectId) {
      Promise.all([
        workflowService.getWorkflowStatuses(selectedProjectId),
        projectService.getMembers(selectedProjectId),
      ]).then(([st, mems]) => {
        setStatuses(st);
        setMembers(mems);
        if (defaultStatusId) {
          setStatusId(defaultStatusId);
        } else if (st.length > 0) {
          const def = st.find((s) => s.is_default) || st[0];
          setStatusId(def.id);
        }
      });
    }
  }, [selectedProjectId, defaultStatusId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) {
      setError('Please select a project.');
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      const parsedPoints = storyPoints ? parseFloat(storyPoints) : null;
      const parsedMinutes = estimatedHours ? Math.round(parseFloat(estimatedHours) * 60) : null;
      const labelsArray = labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);

      const res = await issueService.createIssue({
        project_id: selectedProjectId,
        title,
        description,
        issue_type: issueType,
        status_id: statusId || null,
        priority,
        assignee_id: assigneeId || null,
        story_points: parsedPoints,
        estimated_minutes: parsedMinutes,
        due_date: dueDate || null,
        labels: labelsArray,
      });

      // Reset
      setTitle('');
      setDescription('');
      setStoryPoints('');
      setEstimatedHours('');
      setDueDate('');
      setLabels('');

      if (onCreated) onCreated(res.issue);
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.title || 'Failed to create issue.';
      setError(typeof msg === 'string' ? msg : 'Error creating issue');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 font-bold text-lg text-slate-900 dark:text-white">
            <Plus className="w-5 h-5 text-blue-600" />
            Create Issue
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

          {/* Project & Issue Type Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="issue-project">Project</Label>
              <select
                id="issue-project"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                required
                className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white font-medium"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="issue-type">Issue Type</Label>
              <div className="flex items-center gap-2">
                <select
                  id="issue-type"
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value as IssueType)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white font-medium"
                >
                  <option value="TASK">Task (Independent action item)</option>
                  <option value="STORY">Story (User value feature)</option>
                  <option value="BUG">Bug (Problem or defect)</option>
                  <option value="EPIC">Epic (Large initiative)</option>
                  <option value="SUBTASK">Sub-task (Decomposed item)</option>
                </select>
                <div className="shrink-0">{renderIssueTypeIcon(issueType, 'w-5 h-5')}</div>
              </div>
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1">
            <Label htmlFor="issue-title">Summary / Title</Label>
            <Input
              id="issue-title"
              placeholder="e.g. Implement user authentication middleware"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          {/* Description */}
          <div className="space-y-1">
            <Label htmlFor="issue-desc">Description</Label>
            <textarea
              id="issue-desc"
              rows={3}
              placeholder="Detailed description, steps to reproduce, or acceptance criteria..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          {/* Status & Priority Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="issue-status">Status</Label>
              <select
                id="issue-status"
                value={statusId}
                onChange={(e) => setStatusId(e.target.value)}
                className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
              >
                {statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="issue-priority">Priority</Label>
              <div className="flex items-center gap-2">
                <select
                  id="issue-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IssuePriority)}
                  className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
                >
                  <option value="HIGHEST">Highest</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                  <option value="LOWEST">Lowest</option>
                </select>
                <div className="shrink-0">{renderPriorityIcon(priority, 'w-5 h-5')}</div>
              </div>
            </div>
          </div>

          {/* Assignee & Due Date Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="issue-assignee">Assignee</Label>
              <select
                id="issue-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full text-xs rounded-md border border-input bg-transparent px-3 py-2 shadow-sm text-slate-900 dark:text-white"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.full_name || m.user.username} ({m.user.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="issue-due">Due Date</Label>
              <Input
                id="issue-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {/* Estimation & Story Points Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="issue-points">Story Points</Label>
              <Input
                id="issue-points"
                type="number"
                step="0.5"
                min="0"
                placeholder="e.g. 5"
                value={storyPoints}
                onChange={(e) => setStoryPoints(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="issue-estimate">Original Estimate (Hours)</Label>
              <Input
                id="issue-estimate"
                type="number"
                step="0.5"
                min="0"
                placeholder="e.g. 4.5"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
              />
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-1">
            <Label htmlFor="issue-labels">Labels (comma separated)</Label>
            <Input
              id="issue-labels"
              placeholder="frontend, auth, high-priority"
              value={labels}
              onChange={(e) => setLabels(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              Create Issue
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
