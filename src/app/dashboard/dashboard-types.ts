export type UserProfile = { user_id: string; full_name: string; email: string; role: string };

export type ProjectStatus = 'active' | 'completed' | 'on_hold';

export type Project = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
};

export type DashboardProject = Omit<Project, 'owner_id'>;

export type DashboardProjectProgress = DashboardProject & {
  total_requirements: number;
  approved_requirements: number;
  under_review_requirements: number;
  draft_requirements: number;
  approval_progress: number;
};

export type DashboardRequirement = {
  id: string;
  project_id: string;
  project_name: string;
  requirement_code: string;
  title: string;
  requirement_type: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
};

export type DashboardNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
  project_id: string | null;
  project_name: string | null;
};

export type DashboardSummary = {
  total_projects: number;
  projects_by_status: Record<string, number>;
  total_requirements: number;
  requirements_by_type: Record<string, number>;
  requirements_by_status: Record<string, number>;
  requirements_by_priority: Record<string, number>;
  unread_notifications: number;
  recent_projects: DashboardProject[];
  project_progress: DashboardProjectProgress[];
  recent_requirements: DashboardRequirement[];
  recent_notifications: DashboardNotification[];
};
