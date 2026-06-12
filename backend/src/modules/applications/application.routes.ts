import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as applicationController from "./application.controller";

export const applicationRouter = Router();

applicationRouter.use(authenticate);

// Liste: normal kullanıcı kendi uygulamalarını, yönetici tüm uygulamaları görür.
applicationRouter.get("/", applicationController.list);
applicationRouter.post("/:id/launch", applicationController.launch);

applicationRouter.get("/:id", requirePermission("applications.read"), applicationController.getById);
applicationRouter.post("/", requirePermission("applications.create"), applicationController.create);
applicationRouter.put("/:id", requirePermission("applications.update"), applicationController.update);
applicationRouter.delete("/:id", requirePermission("applications.delete"), applicationController.remove);

applicationRouter.put("/:id/access/roles", requirePermission("applications.roles.assign"), applicationController.setRoleAccess);
applicationRouter.put("/:id/access/users", requirePermission("applications.users.assign"), applicationController.setUserAccess);
applicationRouter.put("/:id/permissions", requirePermission("applications.permissions.assign"), applicationController.setScopeGrants);
applicationRouter.put("/:id/overrides", requirePermission("applications.users.assign"), applicationController.setOverrides);
