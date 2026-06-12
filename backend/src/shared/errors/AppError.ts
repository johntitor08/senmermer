import { ErrorCode, ErrorCodes } from "./errorCodes";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown> | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static validation(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ErrorCodes.VALIDATION_ERROR, message, 400, details);
  }

  static notFound(code: ErrorCode, message: string): AppError {
    return new AppError(code, message, 404);
  }

  static conflict(code: ErrorCode, message: string): AppError {
    return new AppError(code, message, 409);
  }

  static unauthorized(code: ErrorCode, message: string): AppError {
    return new AppError(code, message, 401);
  }

  static forbidden(code: ErrorCode, message: string): AppError {
    return new AppError(code, message, 403);
  }

  static internal(message = "Beklenmeyen bir hata oluştu."): AppError {
    return new AppError(ErrorCodes.INTERNAL_ERROR, message, 500);
  }
}
