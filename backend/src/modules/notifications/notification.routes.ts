import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requireAnyPermission, requirePermission } from "../rbac/permission.middleware";
import * as notificationController from "./notification.controller";

export const notificationRouter = Router();

notificationRouter.use(authenticate);

// Kullanıcı kendi bildirimlerini görür; ekstra permission gerekmez.
notificationRouter.get("/", notificationController.list);
notificationRouter.put("/read-all", notificationController.readAll);
notificationRouter.put("/:id/read-toggle", notificationController.toggleRead);

notificationRouter.post("/", requirePermission("notifications.create"), notificationController.create);
notificationRouter.delete(
  "/:id",
  requireAnyPermission(["notifications.manage"]),
  notificationController.remove
);
