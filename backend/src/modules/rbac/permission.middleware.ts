import { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";

function getPermissions(req: Request): string[] {
  if (!req.currentUser) {
    throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
  }
  return req.currentUser.permissions;
}

export function requirePermission(permissionCode: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const permissions = getPermissions(req);
      if (!permissions.includes(permissionCode)) {
        throw AppError.forbidden(
          ErrorCodes.PERMISSION_DENIED,
          "Bu işlem için yetkiniz bulunmuyor.",
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAnyPermission(permissionCodes: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const permissions = getPermissions(req);
      const allowed = permissionCodes.some((code) => permissions.includes(code));
      if (!allowed) {
        throw AppError.forbidden(
          ErrorCodes.PERMISSION_DENIED,
          "Bu işlem için yetkiniz bulunmuyor.",
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAllPermissions(permissionCodes: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const permissions = getPermissions(req);
      const allowed = permissionCodes.every((code) => permissions.includes(code));
      if (!allowed) {
        throw AppError.forbidden(
          ErrorCodes.PERMISSION_DENIED,
          "Bu işlem için yetkiniz bulunmuyor.",
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
