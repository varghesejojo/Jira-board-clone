import { create } from 'zustand';
import { Project } from '../types/project';

interface ProjectState {
  currentProject: Project | null;
  setCurrentProject: (project: Project | null) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  currentProject: null,
  setCurrentProject: (project) => {
    if (project) {
      localStorage.setItem('jira_current_project_id', project.id);
    } else {
      localStorage.removeItem('jira_current_project_id');
    }
    set({ currentProject: project });
  },
}));
