import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectService } from '../../services/projectService';
import { useTenantStore } from '../../stores/tenantStore';
import { useProjectStore } from '../../stores/projectStore';
import { Project } from '../../types/project';
import { CreateProjectModal } from './CreateProjectModal';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  FolderKanban,
  Plus,
  Search,
  Star,
  Users,
  ArrowRight
} from 'lucide-react';

export const ProjectsListPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeOrganization } = useTenantStore();
  const { setCurrentProject } = useProjectStore();

  const isOrgAdmin =
    activeOrganization?.role === 'ORG_ADMIN' ||
    (activeOrganization as any)?.user_role === 'ORG_ADMIN' ||
    activeOrganization?.role === 'SUPER_ADMIN';

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ACTIVE');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const fetchProjects = async () => {
    if (!activeOrganization) return;
    setIsLoading(true);
    try {
      const data = await projectService.getProjects({
        search: search || undefined,
        project_type: typeFilter !== 'ALL' ? typeFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
      });
      setProjects(data);
    } catch (e) {
      console.error('Failed to load projects', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [activeOrganization?.id, search, typeFilter, statusFilter]);

  const handleToggleStar = async (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    try {
      const res = await projectService.toggleStar(projectId);
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, is_starred: res.is_starred } : p))
      );
    } catch (err) {
      console.error('Failed to star project', err);
    }
  };

  const handleSelectProject = (project: Project) => {
    setCurrentProject(project);
    navigate(`/projects/${project.id}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <FolderKanban className="w-6 h-6 text-blue-600" />
            Projects
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your organization's delivery boards, roadmaps, and cross-functional teams.
          </p>
        </div>

        {isOrgAdmin && (
          <Button onClick={() => setIsCreateOpen(true)} className="sm:self-center shadow-sm">
            <Plus className="w-4 h-4 mr-2" />
            Create Project
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <Input
            placeholder="Search projects by name, key..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 shadow-sm text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Types</option>
            <option value="SCRUM">Scrum</option>
            <option value="KANBAN">Kanban</option>
            <option value="GENERAL">General</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 text-xs rounded-md border border-input bg-transparent px-3 py-1 shadow-sm text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {projects.map((project) => (
          <div
            key={project.id}
            onClick={() => handleSelectProject(project)}
            className="group cursor-pointer rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:shadow-md hover:border-blue-500 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold font-mono flex items-center justify-center text-xs shadow-sm border border-blue-200 dark:border-blue-800">
                    {project.key}
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white text-base group-hover:text-blue-600 transition-colors">
                      {project.name}
                    </h3>
                    <span className="text-[11px] text-slate-400 font-mono">Key: {project.key}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleToggleStar(e, project.id)}
                  className="p-1 rounded-md text-slate-400 hover:text-amber-500 transition-colors"
                >
                  <Star
                    className={`w-4 h-4 ${
                      project.is_starred ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                </button>
              </div>

              <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                {project.description || 'No project description provided.'}
              </p>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-[10px] uppercase font-bold tracking-wider">
                  {project.project_type}
                </Badge>
                <span className="flex items-center gap-1 text-[11px]">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {project.member_count}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-blue-600 font-medium group-hover:translate-x-0.5 transition-transform">
                <span>View</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        ))}

        {projects.length === 0 && !isLoading && (
          <div className="col-span-full p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40">
            <FolderKanban className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="font-semibold text-slate-800 dark:text-slate-200 text-base">No projects found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Get started by creating your first Scrum, Kanban, or General project in this organization.
            </p>
            <Button onClick={() => setIsCreateOpen(true)} className="mt-4">
              <Plus className="w-4 h-4 mr-2" />
              Create Project
            </Button>
          </div>
        )}
      </div>

      <CreateProjectModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => fetchProjects()}
      />
    </div>
  );
};
