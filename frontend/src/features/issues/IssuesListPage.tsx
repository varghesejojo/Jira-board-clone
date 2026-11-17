import React, { useState, useEffect } from 'react';
import { issueService } from '../../services/issueService';
import { projectService } from '../../services/projectService';
import { workflowService } from '../../services/workflowService';
import { useTenantStore } from '../../stores/tenantStore';
import { useProjectStore } from '../../stores/projectStore';
import { Issue, WorkflowStatus } from '../../types/issue';
import { Project } from '../../types/project';
import { renderIssueTypeIcon, renderPriorityIcon } from '../../utils/issueIcons';
import { CreateIssueModal } from './CreateIssueModal';
import { IssueDetailModal } from './IssueDetailModal';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  ListTodo,
  Plus,
  Search
} from 'lucide-react';

export const IssuesListPage: React.FC = () => {
  const { activeOrganization } = useTenantStore();
  const { currentProject } = useProjectStore();

  const [issues, setIssues] = useState<Issue[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [statuses, setStatuses] = useState<WorkflowStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatusId, setSelectedStatusId] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);

  const fetchFilters = async () => {
    if (!activeOrganization) return;
    try {
      const projs = await projectService.getProjects({ status: 'ACTIVE' });
      setProjects(projs);
      if (currentProject) {
        setSelectedProjectId(currentProject.id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchFilters();
  }, [activeOrganization?.id]);

  useEffect(() => {
    if (selectedProjectId) {
      workflowService.getWorkflowStatuses(selectedProjectId).then(setStatuses).catch(console.error);
    } else {
      workflowService.getWorkflowStatuses().then(setStatuses).catch(console.error);
    }
  }, [selectedProjectId]);

  const fetchIssues = async () => {
    if (!activeOrganization) return;
    setIsLoading(true);
    try {
      const data = await issueService.getIssues({
        search: search || undefined,
        project: selectedProjectId || undefined,
        issue_type: selectedType !== 'ALL' ? selectedType : undefined,
        status: selectedStatusId !== 'ALL' ? selectedStatusId : undefined,
        priority: selectedPriority !== 'ALL' ? selectedPriority : undefined,
      });
      setIssues(data);
    } catch (e) {
      console.error('Failed to load issues', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, [activeOrganization?.id, search, selectedProjectId, selectedType, selectedStatusId, selectedPriority]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ListTodo className="w-6 h-6 text-blue-600" />
            Issues & Tasks
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Global issue tracker across all active projects and workflows.
          </p>
        </div>

        <Button onClick={() => setIsCreateOpen(true)} className="sm:self-center">
          <Plus className="w-4 h-4 mr-2" />
          Create Issue
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <Input
              placeholder="Search by summary, key (WEB-1), or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {/* Project filter */}
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 text-slate-800 dark:text-slate-200"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>

            {/* Type filter */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Types</option>
              <option value="TASK">Tasks</option>
              <option value="STORY">Stories</option>
              <option value="BUG">Bugs</option>
              <option value="EPIC">Epics</option>
              <option value="SUBTASK">Subtasks</option>
            </select>

            {/* Status filter */}
            <select
              value={selectedStatusId}
              onChange={(e) => setSelectedStatusId(e.target.value)}
              className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Statuses</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {/* Priority filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Priorities</option>
              <option value="HIGHEST">Highest</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
              <option value="LOWEST">Lowest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Issues Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4 w-12 text-center">Type</th>
                <th className="py-3 px-4 w-28">Key</th>
                <th className="py-3 px-4">Summary</th>
                <th className="py-3 px-4 w-32">Status</th>
                <th className="py-3 px-4 w-28">Priority</th>
                <th className="py-3 px-4 w-36">Assignee</th>
                <th className="py-3 px-4 w-28">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {issues.map((issue) => (
                <tr
                  key={issue.id}
                  onClick={() => setActiveIssueId(issue.id)}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center">
                      {renderIssueTypeIcon(issue.issue_type, 'w-4 h-4')}
                    </div>
                  </td>

                  <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                    {issue.key}
                  </td>

                  <td className="py-3 px-4">
                    <span className="font-medium text-slate-900 dark:text-white line-clamp-1">
                      {issue.title}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: issue.status?.color || '#0052CC' }}
                    >
                      {issue.status?.name || 'To Do'}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 font-medium">
                      {renderPriorityIcon(issue.priority, 'w-3.5 h-3.5')}
                      <span className="capitalize text-slate-700 dark:text-slate-300">
                        {issue.priority.toLowerCase()}
                      </span>
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    {issue.assignee ? (
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300 font-bold flex items-center justify-center text-[9px]">
                          {issue.assignee.first_name?.[0]?.toUpperCase() || issue.assignee.email[0].toUpperCase()}
                        </div>
                        <span className="truncate max-w-[100px] text-slate-800 dark:text-slate-200">
                          {issue.assignee.full_name || issue.assignee.username}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Unassigned</span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                    {issue.due_date ? new Date(issue.due_date).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}

              {issues.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                    <ListTodo className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                    No issues match the current filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => fetchIssues()}
      />

      {/* Issue Detail Modal */}
      <IssueDetailModal
        issueId={activeIssueId}
        onClose={() => setActiveIssueId(null)}
        onUpdated={() => fetchIssues()}
        onDeleted={() => fetchIssues()}
      />
    </div>
  );
};
