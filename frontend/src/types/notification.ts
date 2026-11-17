export type NotificationType =
  | 'issue_assigned'
  | 'status_changed'
  | 'comment_added'
  | 'mention'
  | 'sprint_started'
  | 'system';

export interface Notification {
  id: string;
  recipient_id: string;
  actor?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    avatar_url?: string;
  } | null;
  notification_type: NotificationType;
  title: string;
  message: string;
  entity_type: string;
  entity_id?: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
  data?: Record<string, any>;
}

export interface ActivityHistoryItem {
  id: string;
  issue_id: string;
  issue_key?: string;
  issue_title?: string;
  user: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
  } | null;
  field_name: string;
  old_value: string;
  new_value: string;
  created_at: string;
}
