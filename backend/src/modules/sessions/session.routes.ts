import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as sessionController from "./session.controller";

export const sessionRouter = Router();

sessionRouter.use(authenticate);

sessionRouter.get("/me", sessionController.listMine);
sessionRouter.get("/", requirePermission("sessions.read"), sessionController.list);
sessionRouter.delete("/revoke-others", sessionController.revokeOthers);
sessionRouter.delete("/:id", sessionController.revoke);
