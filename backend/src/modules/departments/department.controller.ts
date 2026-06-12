import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta } from "../../shared/utils/pagination";
import {
  createDepartmentSchema,
  departmentListQuerySchema,
  updateDepartmentSchema,
} from "./department.schemas";
import * as departmentService from "./department.service";

const idParam = z.string().uuid();

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = departmentListQuerySchema.parse(req.query);
    const { items, total } = await departmentService.list(query);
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
    sendSuccess(res, await departmentService.getById(id));
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createDepartmentSchema.parse(req.body);
    sendSuccess(res, await departmentService.create(input, req), { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateDepartmentSchema.parse(req.body);
    sendSuccess(res, await departmentService.update(id, input, req));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await departmentService.remove(id, req);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
