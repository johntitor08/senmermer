import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as auditController from "./audit.controller";

export const auditRouter = Router();

auditRouter.get("/", authenticate, requirePermission("audit.read"), auditController.list);
auditRouter.get("/:id", authenticate, requirePermission("audit.read"), auditController.getById);
