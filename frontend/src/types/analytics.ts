export interface DashboardSummary {
  total_projects: number;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  todo_tasks: number;
  overdue_tasks: number;
  assigned_to_me: number;
  completion_rate: number;
  total_story_points: number;
  completed_story_points: number;
}

export interface PriorityDistribution {
  priority: string;
  count: number;
}

export interface TypeDistribution {
  type: string;
  count: number;
}

export interface StatusDistribution {
  status: string;
  category: string;
  count: number;
}

export interface UpcomingDeadline {
  id: string;
  key: string;
  title: string;
  due_date: string;
  priority: string;
  project_name: string;
  project_key: string;
  status_name: string;
  assignee_name: string;
}

export interface ProjectProgressItem {
  id: string;
  name: string;
  key: string;
  project_type: string;
  lead_name: string;
  total_issues: number;
  completed_issues: number;
  in_progress_issues: number;
  progress_percentage: number;
}

export interface RecentActivityItem {
  id: string;
  issue_id: string;
  issue_key: string;
  actor_name: string;
  field_name: string;
  old_value: string;
  new_value: string;
  created_at: string;
}

export interface DashboardAnalyticsResponse {
  summary: DashboardSummary;
  priority_distribution: PriorityDistribution[];
  type_distribution: TypeDistribution[];
  status_distribution: StatusDistribution[];
  upcoming_deadlines: UpcomingDeadline[];
  project_progress: ProjectProgressItem[];
  recent_activities: RecentActivityItem[];
}

export interface BurndownPoint {
  day: string;
  date: string;
  ideal: number;
  actual: number | null;
}

export interface VelocityPoint {
  sprint_id: string;
  sprint_name: string;
  status: string;
  committed: number;
  completed: number;
}

export interface WorkloadItem {
  user_id: string;
  name: string;
  role: string;
  total_issues: number;
  completed_issues: number;
  in_progress_issues: number;
  todo_issues: number;
  story_points: number;
}

export interface ProjectReportsResponse {
  project: {
    id: string;
    name: string;
    key: string;
  } | null;
  sprint: {
    id: string | null;
    name: string;
    status: string | null;
  } | null;
  burndown: BurndownPoint[];
  velocity: VelocityPoint[];
  workload: WorkloadItem[];
  resolution_metrics: {
    avg_lead_time_days: number;
    completed_issues_sample: number;
  };
}
