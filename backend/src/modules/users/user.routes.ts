import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as userController from "./user.controller";

export const userRouter = Router();

userRouter.use(authenticate);

userRouter.get("/", requirePermission("users.read"), userController.list);
userRouter.get("/:id", requirePermission("users.read"), userController.getById);
userRouter.post("/", requirePermission("users.create"), userController.create);
userRouter.put("/:id", requirePermission("users.update"), userController.update);
userRouter.put("/:id/password", requirePermission("users.password.update"), userController.updatePassword);
userRouter.put("/:id/status", requirePermission("users.status.update"), userController.updateStatus);
userRouter.put("/:id/roles", requirePermission("users.roles.assign"), userController.updateRoles);
userRouter.delete("/:id", requirePermission("users.delete"), userController.remove);
