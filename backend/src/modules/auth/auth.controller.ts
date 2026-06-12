import { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { changePasswordSchema, loginSchema, refreshSchema } from "./auth.schemas";
import * as authService from "./auth.service";
import { RequestContextInfo } from "./auth.types";

function contextOf(req: Request): RequestContextInfo {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header("user-agent") ?? null,
    correlationId: req.requestId,
    deviceId: req.header("x-device-id") ?? null,
  };
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = loginSchema.parse(req.body);
    const result = await authService.login(input, contextOf(req));
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = refreshSchema.parse(req.body);
    const result = await authService.refresh(input.refreshToken, contextOf(req));
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.currentUser) {
      throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
    }
    await authService.logout(req.currentUser, contextOf(req));
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.currentUser) {
      throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
    }
    const user = await authService.me(req.currentUser.userId);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.currentUser) {
      throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
    }
    const input = changePasswordSchema.parse(req.body);
    await authService.changePassword(req.currentUser, input, contextOf(req));
    sendSuccess(res, { changed: true });
  } catch (err) {
    next(err);
  }
}
