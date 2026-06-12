import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta, paginationQuerySchema } from "../../shared/utils/pagination";
import * as sessionService from "./session.service";

const idParam = z.string().uuid();

const listQuerySchema = paginationQuerySchema.extend({
  userId: z.string().uuid().optional(),
  activeOnly: z.coerce.boolean().optional().default(false),
  search: z.string().max(150).optional(),
});

function actorOf(req: Request) {
  if (!req.currentUser) {
    throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
  }
  return req.currentUser;
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = listQuerySchema.parse(req.query);
    const { items, total } = await sessionService.listAll(query);
    sendSuccess(res, items, {
      pagination: buildPaginationMeta(query.page, query.pageSize, total),
    });
  } catch (err) {
    next(err);
  }
}

export async function listMine(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = paginationQuerySchema.parse(req.query);
    const { items, total } = await sessionService.listMine(
      actorOf(req),
      query.page,
      query.pageSize
    );
    sendSuccess(res, items, {
      pagination: buildPaginationMeta(query.page, query.pageSize, total),
    });
  } catch (err) {
    next(err);
  }
}

export async function revoke(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await sessionService.revoke(id, actorOf(req), req);
    sendSuccess(res, { revoked: true });
  } catch (err) {
    next(err);
  }
}

export async function revokeOthers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await sessionService.revokeOthers(actorOf(req), req);
    sendSuccess(res, { revoked: true });
  } catch (err) {
    next(err);
  }
}
