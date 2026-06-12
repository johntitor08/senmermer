import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta } from "../../shared/utils/pagination";
import {
  createNotificationSchema,
  notificationListQuerySchema,
} from "./notification.schemas";
import * as notificationService from "./notification.service";

const idParam = z.string().uuid();

function actorOf(req: Request) {
  if (!req.currentUser) {
    throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
  }
  return req.currentUser;
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = notificationListQuerySchema.parse(req.query);
    const { items, total, unreadCount } = await notificationService.listForUser(
      actorOf(req),
      query.page,
      query.pageSize,
      query.unreadOnly
    );
    sendSuccess(
      res,
      { notifications: items, unreadCount },
      { pagination: buildPaginationMeta(query.page, query.pageSize, total) }
    );
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createNotificationSchema.parse(req.body);
    sendSuccess(res, await notificationService.create(input, req), { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function toggleRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    sendSuccess(res, await notificationService.toggleRead(id, actorOf(req)));
  } catch (err) {
    next(err);
  }
}

export async function readAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await notificationService.markAllRead(actorOf(req));
    sendSuccess(res, { allRead: true });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await notificationService.remove(id, req);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
