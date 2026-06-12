import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "../shared/auth/RequireAuth";
import { RequirePermission } from "../shared/auth/RequirePermission";
import { AppShellLayout } from "../shared/layout/AppShellLayout";
import { LoginPage } from "../features/auth/LoginPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { UsersPage } from "../features/users/UsersPage";
import { DepartmentsPage } from "../features/departments/DepartmentsPage";
import { RolesPage } from "../features/roles/RolesPage";
import { ApplicationsPage } from "../features/applications/ApplicationsPage";
import { NotificationsPage } from "../features/notifications/NotificationsPage";
import { SessionsPage } from "../features/sessions/SessionsPage";
import { AuditLogsPage } from "../features/audit/AuditLogsPage";

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppShellLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route
          path="/users"
          element={
            <RequirePermission permission="users.read">
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/departments"
          element={
            <RequirePermission permission="departments.read">
              <DepartmentsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/roles"
          element={
            <RequirePermission permission="roles.read">
              <RolesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/applications"
          element={
            <RequirePermission permission="applications.read">
              <ApplicationsPage />
            </RequirePermission>
          }
        />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/sessions" element={<SessionsPage />} />
        <Route
          path="/audit-logs"
          element={
            <RequirePermission permission="audit.read">
              <AuditLogsPage />
            </RequirePermission>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
