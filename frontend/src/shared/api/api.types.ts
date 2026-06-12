export interface ApiMeta {
  requestId: string;
  timestamp: string;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
  parentDepartmentId: string | null;
  parentDepartmentName: string | null;
  isActive: boolean;
  userCount: number;
  childCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserDto {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  status: string;
  departmentId: string | null;
  departmentName: string | null;
  roles: string[];
  failedLoginAttempts: number;
  lockedUntilAt: string | null;
  lastLoginAt: string | null;
  lastApplicationId: string | null;
  lastApplicationName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoleDto {
  id: string;
  applicationId: string | null;
  name: string;
  code: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PermissionDto {
  id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
}

export interface PermissionCatalogDto {
  groups: Array<{ resource: string; permissions: PermissionDto[] }>;
  aliases: Record<string, string[]>;
}

export type AppScope = "view" | "edit" | "delete" | "admin";

export interface ScopeAssignmentDto {
  roleCodes: string[];
  userIds: string[];
}

export interface ApplicationAdminDto {
  id: string;
  appKey: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  launchUrl: string;
  isActive: boolean;
  accessRoleCodes: string[];
  accessUserIds: string[];
  permissions: Record<AppScope, ScopeAssignmentDto>;
  overrides: Array<{
    userId: string;
    username: string | null;
    accessType: "allow" | "deny";
    reason: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationDashboardDto {
  id: string;
  appKey: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  launchUrl: string;
  scopes: AppScope[];
}

export interface NotificationDto {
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

export interface SessionDto {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  deviceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  isActive: boolean;
}

export interface AuditLogDto {
  auditLogId: string;
  actorUserId: string | null;
  actorUsername: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  outcome: string;
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  detailsJson: string | null;
  createdAt: string;
}

export interface DashboardMetricsDto {
  activeUsers: number;
  activeApplications: number;
  activeSessions: number;
  lockedUsers: number;
  criticalNotifications: number;
  recentLogins: Array<{
    username: string;
    outcome: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
}
