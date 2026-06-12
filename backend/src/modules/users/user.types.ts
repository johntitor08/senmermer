export interface UserListItem {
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

export interface UserListFilters {
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  departmentId?: string;
  roleCode?: string;
}
