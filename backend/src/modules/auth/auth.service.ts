import crypto from "node:crypto";
import { getPool, sql } from "../../config/database";
import { env } from "../../config/env";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { generateOpaqueToken, sha256 } from "../../shared/security/hash";
import { hashPassword, verifyPassword } from "../../shared/security/password";
import { signAccessToken } from "../../shared/security/token";
import { expandPermissions } from "../rbac/permission.aliases";
import * as auditService from "../audit/audit.service";
import * as authRepository from "./auth.repository";
import {
  CurrentUser,
  DbRefreshTokenRow,
  DbSessionRow,
  LoginResult,
  MeResponse,
  RequestContextInfo,
} from "./auth.types";
import { ChangePasswordInput, LoginInput } from "./auth.schemas";

const INVALID_CREDENTIALS_MESSAGE = "Kullanıcı adı veya parola hatalı.";
const REFRESH_TOKEN_RETRY_GRACE_MS = 60 * 1000;

function refreshTokenExpiry(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function canReuseLoginSession(
  deviceId: string | null,
  session: DbSessionRow | null,
  now = new Date()
): session is DbSessionRow {
  return Boolean(
    deviceId &&
      session &&
      session.device_id === deviceId &&
      !session.revoked_at &&
      session.expires_at.getTime() > now.getTime()
  );
}

export function shouldRevokeRefreshTokenReuse(
  token: DbRefreshTokenRow,
  now = new Date()
): boolean {
  if (!token.revoked_at) return false;

  const isRecentRotationRetry =
    token.replaced_by_token_id &&
    now.getTime() - token.revoked_at.getTime() <= REFRESH_TOKEN_RETRY_GRACE_MS;

  return !isRecentRotationRetry;
}

async function buildMeResponse(userId: string): Promise<MeResponse> {
  const user = await authRepository.findUserById(userId);
  if (!user) {
    throw AppError.notFound(ErrorCodes.USER_NOT_FOUND, "Kullanıcı bulunamadı.");
  }
  const [department, roles, rawPermissions] = await Promise.all([
    authRepository.getUserDepartment(userId),
    authRepository.getUserRoleCodes(userId),
    authRepository.getUserPermissionCodes(userId),
  ]);
  return {
    id: user.user_id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    status: user.status,
    department,
    roles,
    permissions: expandPermissions(rawPermissions),
  };
}

export async function login(
  input: LoginInput,
  context: RequestContextInfo
): Promise<LoginResult> {
  const user = await authRepository.findUserByUsername(input.username);

  const writeHistory = async (
    outcome: "success" | "failure",
    failureReason: string | null
  ) => {
    await authRepository.insertLoginHistory({
      userId: user?.user_id ?? null,
      username: input.username,
      outcome,
      failureReason,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  };

  if (!user) {
    await writeHistory("failure", "user_not_found");
    // User enumeration önleme: aynı genel mesaj döner.
    throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
  }

  if (user.status === "inactive") {
    await writeHistory("failure", "user_not_active");
    await auditService.record({
      actorUserId: user.user_id,
      action: "auth.login",
      entityType: "user",
      entityId: user.user_id,
      outcome: "denied",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      correlationId: context.correlationId,
      details: { reason: "user_not_active" },
    });
    throw AppError.forbidden(ErrorCodes.AUTH_USER_NOT_ACTIVE, "Hesabınız aktif değil.");
  }

  if (user.locked_until_at && user.locked_until_at.getTime() > Date.now()) {
    await writeHistory("failure", "account_locked");
    throw AppError.forbidden(
      ErrorCodes.AUTH_ACCOUNT_LOCKED,
      "Hesabınız geçici olarak kilitlendi. Lütfen daha sonra tekrar deneyin."
    );
  }

  const passwordValid = await verifyPassword(input.password, user.password_hash);
  if (!passwordValid) {
    const newAttemptCount = user.failed_login_attempts + 1;
    const shouldLock = newAttemptCount >= env.ACCOUNT_LOCK_MAX_ATTEMPTS;
    const lockUntil = shouldLock
      ? new Date(Date.now() + env.ACCOUNT_LOCK_MINUTES * 60 * 1000)
      : null;
    await authRepository.recordFailedLogin(user.user_id, lockUntil);
    await writeHistory("failure", shouldLock ? "account_locked_now" : "invalid_password");
    await auditService.record({
      actorUserId: user.user_id,
      action: "auth.login",
      entityType: "user",
      entityId: user.user_id,
      outcome: "failure",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      correlationId: context.correlationId,
      details: { reason: "invalid_password", locked: shouldLock },
    });
    throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
  }

  await authRepository.recordSuccessfulLogin(user.user_id);

  const expiresAt = refreshTokenExpiry();
  const reusableSession = await authRepository.findReusableSession(
    user.user_id,
    context.deviceId
  );
  const shouldReuseSession = canReuseLoginSession(context.deviceId, reusableSession);
  const sessionId = shouldReuseSession
    ? reusableSession.session_id
    : await authRepository.createSession({
        userId: user.user_id,
        deviceId: context.deviceId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        expiresAt,
      });

  if (shouldReuseSession) {
    await authRepository.extendSession({
      sessionId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      expiresAt,
    });
    await authRepository.revokeRefreshTokensForSession(sessionId);
  }

  const me = await buildMeResponse(user.user_id);

  const accessToken = signAccessToken({
    sub: user.user_id,
    sid: sessionId,
    username: user.username,
    email: user.email,
    roles: me.roles,
    permissions: me.permissions,
  });

  const refreshToken = generateOpaqueToken();
  await authRepository.insertRefreshToken({
    sessionId,
    tokenHash: sha256(refreshToken),
    familyId: crypto.randomUUID(),
    expiresAt,
  });

  await writeHistory("success", null);
  await auditService.record({
    actorUserId: user.user_id,
    action: "auth.login",
    entityType: "user",
    entityId: user.user_id,
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    correlationId: context.correlationId,
    details: { sessionId },
  });

  return {
    user: me,
    accessToken,
    refreshToken,
    accessTokenExpiresInSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  };
}

export async function refresh(
  refreshTokenValue: string,
  context: RequestContextInfo
): Promise<LoginResult> {
  const tokenHash = sha256(refreshTokenValue);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const existing = await authRepository.findRefreshTokenByHash(tokenHash, transaction);
    if (!existing) {
      throw AppError.unauthorized(
        ErrorCodes.AUTH_REFRESH_TOKEN_INVALID,
        "Refresh token geçersiz."
      );
    }

    if (existing.revoked_at && shouldRevokeRefreshTokenReuse(existing)) {
      // Token reuse: aile revoke edilir (token hırsızlığı varsayımı).
      await authRepository.revokeRefreshTokenFamily(existing.family_id, transaction);
      await authRepository.revokeSession(existing.session_id, "refresh_token_reuse", transaction);
      await transaction.commit();
      await auditService.record({
        actorUserId: null,
        action: "auth.refresh",
        entityType: "session",
        entityId: existing.session_id,
        outcome: "denied",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        correlationId: context.correlationId,
        details: { reason: "refresh_token_reused", familyId: existing.family_id },
      });
      throw AppError.unauthorized(
        ErrorCodes.AUTH_REFRESH_TOKEN_REUSED,
        "Refresh token tekrar kullanıldı. Güvenlik nedeniyle oturum sonlandırıldı."
      );
    }

    if (existing.expires_at.getTime() <= Date.now()) {
      throw AppError.unauthorized(
        ErrorCodes.AUTH_REFRESH_TOKEN_INVALID,
        "Refresh token süresi doldu."
      );
    }

    const session = await authRepository.findSessionById(existing.session_id);
    if (!session || session.revoked_at) {
      throw AppError.unauthorized(
        ErrorCodes.AUTH_SESSION_REVOKED,
        "Oturum sonlandırılmış."
      );
    }
    if (session.expires_at.getTime() <= Date.now()) {
      throw AppError.unauthorized(ErrorCodes.AUTH_SESSION_EXPIRED, "Oturum süresi doldu.");
    }

    const user = await authRepository.findUserById(session.user_id);
    if (!user || user.status !== "active") {
      throw AppError.forbidden(ErrorCodes.AUTH_USER_NOT_ACTIVE, "Hesabınız aktif değil.");
    }

    const newRefreshToken = generateOpaqueToken();
    await authRepository.rotateRefreshToken({
      oldTokenId: existing.refresh_token_id,
      sessionId: session.session_id,
      familyId: existing.family_id,
      newTokenHash: sha256(newRefreshToken),
      newExpiresAt: refreshTokenExpiry(),
      transaction,
    });

    await transaction.commit();

    const me = await buildMeResponse(user.user_id);
    const accessToken = signAccessToken({
      sub: user.user_id,
      sid: session.session_id,
      username: user.username,
      email: user.email,
      roles: me.roles,
      permissions: me.permissions,
    });

    await auditService.record({
      actorUserId: user.user_id,
      action: "auth.refresh",
      entityType: "session",
      entityId: session.session_id,
      outcome: "success",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      correlationId: context.correlationId,
      details: null,
    });

    return {
      user: me,
      accessToken,
      refreshToken: newRefreshToken,
      accessTokenExpiresInSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    };
  } catch (err) {
    if ((transaction as unknown as { _aborted?: boolean })._aborted !== true) {
      try {
        await transaction.rollback();
      } catch {
        // transaction zaten commit/rollback edilmiş olabilir
      }
    }
    throw err;
  }
}

export async function logout(
  currentUser: CurrentUser,
  context: RequestContextInfo
): Promise<void> {
  await authRepository.revokeSession(currentUser.sessionId, "logout");
  await auditService.record({
    actorUserId: currentUser.userId,
    action: "auth.logout",
    entityType: "session",
    entityId: currentUser.sessionId,
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    correlationId: context.correlationId,
    details: null,
  });
}

export async function me(userId: string): Promise<MeResponse> {
  return buildMeResponse(userId);
}

export async function changePassword(
  currentUser: CurrentUser,
  input: ChangePasswordInput,
  context: RequestContextInfo
): Promise<void> {
  const user = await authRepository.findUserById(currentUser.userId);
  if (!user) {
    throw AppError.notFound(ErrorCodes.USER_NOT_FOUND, "Kullanıcı bulunamadı.");
  }

  const valid = await verifyPassword(input.currentPassword, user.password_hash);
  if (!valid) {
    throw AppError.unauthorized(
      ErrorCodes.AUTH_INVALID_CREDENTIALS,
      "Mevcut parola hatalı."
    );
  }

  const newHash = await hashPassword(input.newPassword);
  await authRepository.updatePassword(currentUser.userId, newHash);

  if (input.revokeOtherSessions) {
    await authRepository.revokeOtherSessions(
      currentUser.userId,
      currentUser.sessionId,
      "password_changed"
    );
  }

  await auditService.record({
    actorUserId: currentUser.userId,
    action: "auth.change_password",
    entityType: "user",
    entityId: currentUser.userId,
    outcome: "success",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    correlationId: context.correlationId,
    details: { revokedOtherSessions: input.revokeOtherSessions },
  });
}
