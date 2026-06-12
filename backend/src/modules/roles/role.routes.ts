import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as roleController from "./role.controller";

export const roleRouter = Router();

roleRouter.use(authenticate);

roleRouter.get("/", requirePermission("roles.read"), roleController.list);
roleRouter.get("/:id", requirePermission("roles.read"), roleController.getById);
roleRouter.post("/", requirePermission("roles.create"), roleController.create);
roleRouter.put("/:id", requirePermission("roles.update"), roleController.update);
roleRouter.put("/:id/permissions", requirePermission("roles.permissions.assign"), roleController.updatePermissions);
roleRouter.delete("/:id", requirePermission("roles.delete"), roleController.remove);
