import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta } from "../../shared/utils/pagination";
import {
  createUserSchema,
  updateUserPasswordSchema,
  updateUserRolesSchema,
  updateUserSchema,
  updateUserStatusSchema,
  userListQuerySchema,
} from "./user.schemas";
import * as userService from "./user.service";

function actorOf(req: Request) {
  if (!req.currentUser) {
    throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
  }
  return req.currentUser;
}

const idParam = z.string().uuid();

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = userListQuerySchema.parse(req.query);
    const { items, total } = await userService.list(query);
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
    sendSuccess(res, await userService.getById(id));
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createUserSchema.parse(req.body);
    const user = await userService.create(input, actorOf(req), req);
    sendSuccess(res, user, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateUserSchema.parse(req.body);
    sendSuccess(res, await userService.update(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function updatePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateUserPasswordSchema.parse(req.body);
    await userService.updatePassword(id, input, actorOf(req), req);
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateUserStatusSchema.parse(req.body);
    sendSuccess(res, await userService.updateStatus(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function updateRoles(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateUserRolesSchema.parse(req.body);
    sendSuccess(res, await userService.updateRoles(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await userService.remove(id, actorOf(req), req);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
