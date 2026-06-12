import { AppScope } from "../rbac/permission.types";

export interface ApplicationDashboardItem {
  id: string;
  appKey: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  launchUrl: string;
  scopes: AppScope[];
}

export interface ScopeAssignment {
  roleCodes: string[];
  userIds: string[];
}

export interface ApplicationAdminItem {
  id: string;
  appKey: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  launchUrl: string;
  isActive: boolean;
  accessRoleCodes: string[];
  accessUserIds: string[];
  permissions: Record<AppScope, ScopeAssignment>;
  overrides: Array<{
    userId: string;
    username: string | null;
    accessType: "allow" | "deny";
    reason: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationListFilters {
  page: number;
  pageSize: number;
  search?: string;
  status?: "active" | "inactive";
}
