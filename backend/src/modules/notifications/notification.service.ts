import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import * as auditService from "../audit/audit.service";
import { CurrentUser } from "../auth/auth.types";
import * as userRepository from "../users/user.repository";
import * as notificationRepository from "./notification.repository";
import { CreateNotificationInput } from "./notification.schemas";
import { NotificationItem } from "./notification.types";

export async function listForUser(
  actor: CurrentUser,
  page: number,
  pageSize: number,
  unreadOnly: boolean
): Promise<{ items: NotificationItem[]; total: number; unreadCount: number }> {
  return notificationRepository.listForUser({
    userId: actor.userId,
    page,
    pageSize,
    unreadOnly,
  });
}

export async function create(
  input: CreateNotificationInput,
  req: Request
): Promise<{ id: string }> {
  let targetRoleIds: string[] = [];
  if (input.targetRoleCodes.length > 0) {
    const roles = await userRepository.getRoleIdsByCodes(input.targetRoleCodes);
    const found = new Set(roles.map((r) => r.code));
    const missing = input.targetRoleCodes.filter((c) => !found.has(c));
    if (missing.length > 0) {
      throw AppError.validation("Geçersiz rol kodları.", { missing });
    }
    targetRoleIds = roles.map((r) => r.role_id);
  }

  const id = await notificationRepository.createNotification({
    title: input.title,
    body: input.body,
    category: input.category,
    severity: input.severity,
    recipientUserId: input.recipientUserId ?? null,
    targetRoleIds,
    relatedEntityType: input.relatedEntityType ?? null,
    relatedEntityId: input.relatedEntityId ?? null,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "notifications.create",
      entityType: "notification",
      entityId: id,
      outcome: "success",
      details: {
        title: input.title,
        category: input.category,
        severity: input.severity,
        targetRoleCodes: input.targetRoleCodes,
        hasDirectRecipient: input.recipientUserId != null,
      },
    })
  );

  return { id };
}

export async function toggleRead(
  notificationId: string,
  actor: CurrentUser
): Promise<NotificationItem> {
  const notification = await notificationRepository.findVisibleNotification(
    notificationId,
    actor.userId
  );
  if (!notification) {
    throw AppError.notFound(ErrorCodes.NOTIFICATION_NOT_FOUND, "Bildirim bulunamadı.");
  }

  await notificationRepository.setReadState(
    notificationId,
    actor.userId,
    notification.isDirect,
    !notification.isRead
  );

  const updated = await notificationRepository.findVisibleNotification(
    notificationId,
    actor.userId
  );
  if (!updated) {
    throw AppError.notFound(ErrorCodes.NOTIFICATION_NOT_FOUND, "Bildirim bulunamadı.");
  }
  return updated;
}

export async function markAllRead(actor: CurrentUser): Promise<void> {
  await notificationRepository.markAllRead(actor.userId);
}

export async function remove(notificationId: string, req: Request): Promise<void> {
  const deleted = await notificationRepository.deleteNotification(notificationId);
  if (!deleted) {
    throw AppError.notFound(ErrorCodes.NOTIFICATION_NOT_FOUND, "Bildirim bulunamadı.");
  }

  await auditService.record(
    auditService.fromRequest(req, {
      action: "notifications.delete",
      entityType: "notification",
      entityId: notificationId,
      outcome: "success",
      details: null,
    })
  );
}
