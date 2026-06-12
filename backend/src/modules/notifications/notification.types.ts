export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  severity: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  isDirect: boolean;
}
