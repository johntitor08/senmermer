import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta } from "../../shared/utils/pagination";
import {
  createRoleSchema,
  roleListQuerySchema,
  updateRolePermissionsSchema,
  updateRoleSchema,
} from "./role.schemas";
import * as roleService from "./role.service";

const idParam = z.string().uuid();

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = roleListQuerySchema.parse(req.query);
    const { items, total } = await roleService.list(query);
    sendSuccess(res, items, {
      pagination: buildPaginationMeta(query.page, query.pageSize, total),
    });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    sendSuccess(res, await roleService.getById(id));
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createRoleSchema.parse(req.body);
    sendSuccess(res, await roleService.create(input, req), { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateRoleSchema.parse(req.body);
    sendSuccess(res, await roleService.update(id, input, req));
  } catch (err) {
    next(err);
  }
}

export async function updatePermissions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateRolePermissionsSchema.parse(req.body);
    sendSuccess(res, await roleService.updatePermissions(id, input, req));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await roleService.remove(id, req);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
