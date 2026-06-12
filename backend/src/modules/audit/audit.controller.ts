import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta, paginationQuerySchema } from "../../shared/utils/pagination";
import * as auditService from "./audit.service";

const listQuerySchema = paginationQuerySchema.extend({
  actorUserId: z.string().uuid().optional(),
  action: z.string().max(150).optional(),
  entityType: z.string().max(100).optional(),
  outcome: z.enum(["success", "failure", "denied"]).optional(),
  correlationId: z.string().max(150).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = listQuerySchema.parse(req.query);
    const { items, total } = await auditService.list(query);
    sendSuccess(res, items, {
      pagination: buildPaginationMeta(query.page, query.pageSize, total),
    });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const item = await auditService.getById(id);
    if (!item) {
      throw AppError.notFound(ErrorCodes.AUDIT_LOG_NOT_FOUND, "Audit kaydı bulunamadı.");
    }
    sendSuccess(res, item);
  } catch (err) {
    next(err);
  }
}
