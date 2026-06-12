import { Response } from "express";
import { ErrorCode } from "../errors/errorCodes";

export function sendError(
  res: Response,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>
): void {
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details: details ?? {},
    },
    meta: {
      requestId: res.req.requestId,
      timestamp: new Date().toISOString(),
    },
  });
}
