export interface DepartmentItem {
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
