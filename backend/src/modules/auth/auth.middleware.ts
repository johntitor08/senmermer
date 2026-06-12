import { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { logger } from "../../shared/logger/logger";
import { verifyAccessToken } from "../../shared/security/token";
import { expandPermissions } from "../rbac/permission.aliases";
import * as authRepository from "./auth.repository";

/**
 * Her protected requestte kullanıcı, session, rol ve permission bilgileri
 * güncel DB verisinden doğrulanır. Token claimlerine körü körüne güvenilmez.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.header("authorization");
    if (!header || !header.toLowerCase().startsWith("bearer ")) {
      throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
    }
    const token = header.slice(7).trim();
    if (!token) {
      throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
    }

    const claims = verifyAccessToken(token);

    const user = await authRepository.findUserById(claims.sub);
    if (!user) {
      throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_TOKEN, "Geçersiz token.");
    }
    if (user.status !== "active") {
      throw AppError.forbidden(ErrorCodes.AUTH_USER_NOT_ACTIVE, "Hesabınız aktif değil.");
    }

    const session = await authRepository.findSessionById(claims.sid);
    if (!session || session.user_id !== user.user_id) {
      throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_TOKEN, "Geçersiz oturum.");
    }
    if (session.revoked_at) {
      throw AppError.unauthorized(ErrorCodes.AUTH_SESSION_REVOKED, "Oturum sonlandırılmış.");
    }
    if (session.expires_at.getTime() <= Date.now()) {
      throw AppError.unauthorized(ErrorCodes.AUTH_SESSION_EXPIRED, "Oturum süresi doldu.");
    }

    const [roles, rawPermissions] = await Promise.all([
      authRepository.getUserRoleCodes(user.user_id),
      authRepository.getUserPermissionCodes(user.user_id),
    ]);

    req.currentUser = {
      userId: user.user_id,
      sessionId: session.session_id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      status: user.status,
      departmentId: user.department_id,
      roles,
      permissions: expandPermissions(rawPermissions),
    };

    // last_seen_at kontrollü güncellenir; hatası isteği bozmaz ama loglanır.
    authRepository.touchSession(session.session_id).catch((err: unknown) => {
      logger.warn(
        { err, sessionId: session.session_id },
        "touchSession başarısız; last_seen_at güncellenemedi"
      );
    });

    next();
  } catch (err) {
    next(err);
  }
}
