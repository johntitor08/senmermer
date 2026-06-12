import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { PERMISSION_ALIASES } from "../rbac/permission.aliases";
import * as permissionService from "./permission.service";

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const grouped = await permissionService.listGroupedByResource();
    sendSuccess(res, { groups: grouped, aliases: PERMISSION_ALIASES });
  } catch (err) {
    next(err);
  }
}
