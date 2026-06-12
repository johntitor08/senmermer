import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes";
import { userRouter } from "./modules/users/user.routes";
import { departmentRouter } from "./modules/departments/department.routes";
import { roleRouter } from "./modules/roles/role.routes";
import { permissionRouter } from "./modules/permissions/permission.routes";
import { applicationRouter } from "./modules/applications/application.routes";
import { sessionRouter } from "./modules/sessions/session.routes";
import { notificationRouter } from "./modules/notifications/notification.routes";
import { auditRouter } from "./modules/audit/audit.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/users", userRouter);
apiRouter.use("/departments", departmentRouter);
apiRouter.use("/roles", roleRouter);
apiRouter.use("/permissions", permissionRouter);
apiRouter.use("/applications", applicationRouter);
apiRouter.use("/sessions", sessionRouter);
apiRouter.use("/notifications", notificationRouter);
apiRouter.use("/audit-logs", auditRouter);
apiRouter.use("/dashboard", dashboardRouter);
