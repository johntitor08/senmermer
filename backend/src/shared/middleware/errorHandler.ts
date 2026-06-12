import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/AppError";
import { ErrorCodes } from "../errors/errorCodes";
import { sendError } from "../responses/sendError";
import { logger } from "../logger/logger";
import { env } from "../../config/env";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_";
      const list = fieldErrors[key] ?? [];
      list.push(issue.message);
      fieldErrors[key] = list;
    }
    sendError(res, 400, ErrorCodes.VALIDATION_ERROR, "İstek doğrulaması başarısız.", {
      fields: fieldErrors,
    });
    return;
  }

  const message = err instanceof Error ? err.message : "unknown error";
  logger.error(
    {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      err: { message, stack: env.NODE_ENV === "production" ? undefined : (err as Error).stack },
    },
    "Unhandled error"
  );

  // Production ortamında iç hata detayı dışarı sızdırılmaz.
  sendError(res, 500, ErrorCodes.INTERNAL_ERROR, "Beklenmeyen bir hata oluştu.");
}
