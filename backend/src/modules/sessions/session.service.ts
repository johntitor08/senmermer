import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import * as auditService from "../audit/audit.service";
import * as authRepository from "../auth/auth.repository";
import { CurrentUser } from "../auth/auth.types";
import * as sessionRepository from "./session.repository";
import { SessionItem } from "./session.repository";

export async function listAll(filters: {
  page: number;
  pageSize: number;
  userId?: string;
  activeOnly: boolean;
  search?: string;
}): Promise<{ items: SessionItem[]; total: number }> {
  await sessionRepository.deleteEndedSessions(filters.userId);
  return sessionRepository.listSessions(filters);
}

export async function listMine(
  actor: CurrentUser,
  page: number,
  pageSize: number
): Promise<{ items: SessionItem[]; total: number }> {
  await sessionRepository.deleteEndedSessions(actor.userId);
  return sessionRepository.listSessions({
    page,
    pageSize,
    userId: actor.userId,
    activeOnly: true,
  });
}

/**
 * Session revoke. Kullanıcı kendi sessionını her zaman revoke edebilir;
 * başka kullanıcının sessionı için sessions.revoke permissionı gerekir.
 */
export async function revoke(
  sessionId: string,
  actor: CurrentUser,
  req: Request
): Promise<void> {
  const session = await sessionRepository.getSessionWithUser(sessionId);
  if (!session) {
    throw AppError.notFound(ErrorCodes.SESSION_NOT_FOUND, "Session bulunamadı.");
  }

  if (session.userId !== actor.userId && !actor.permissions.includes("sessions.revoke")) {
    throw AppError.forbidden(
      ErrorCodes.PERMISSION_DENIED,
      "Bu sessionı sonlandırma yetkiniz yok."
    );
  }

  await authRepository.revokeSession(sessionId, `revoked_by:${actor.username}`);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "sessions.revoke",
      entityType: "session",
      entityId: sessionId,
      outcome: "success",
      details: { targetUserId: session.userId, targetUsername: session.username },
    })
  );
}

export async function revokeOthers(actor: CurrentUser, req: Request): Promise<void> {
  await authRepository.revokeOtherSessions(
    actor.userId,
    actor.sessionId,
    "revoked_other_sessions"
  );

  await auditService.record(
    auditService.fromRequest(req, {
      action: "sessions.revoke_others",
      entityType: "session",
      entityId: actor.sessionId,
      outcome: "success",
      details: null,
    })
  );
}
