import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requireAnyPermission } from "../rbac/permission.middleware";
import * as permissionController from "./permission.controller";

export const permissionRouter = Router();

permissionRouter.get(
  "/",
  authenticate,
  requireAnyPermission(["roles.read", "roles.permissions.assign", "applications.permissions.assign"]),
  permissionController.list
);
