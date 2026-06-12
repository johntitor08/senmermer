import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";
import * as departmentController from "./department.controller";

export const departmentRouter = Router();

departmentRouter.use(authenticate);

departmentRouter.get("/", requirePermission("departments.read"), departmentController.list);
departmentRouter.get("/:id", requirePermission("departments.read"), departmentController.getById);
departmentRouter.post("/", requirePermission("departments.create"), departmentController.create);
departmentRouter.put("/:id", requirePermission("departments.update"), departmentController.update);
departmentRouter.delete("/:id", requirePermission("departments.delete"), departmentController.remove);
