import { Request } from "express";
import { logger } from "../../shared/logger/logger";
import * as auditRepository from "./audit.repository";
import { AuditEntry, AuditListFilters, AuditLogRecord } from "./audit.types";

/**
 * Audit log yazar. Audit yazımı asıl işlemi bozmamalıdır;
 * hata durumunda yalnız loglanır.
 */
export async function record(entry: AuditEntry): Promise<void> {
  try {
    await auditRepository.insertAuditLog(entry);
  } catch (err) {
    logger.error(
      { err: { message: (err as Error).message }, action: entry.action },
      "Audit log yazılamadı"
    );
  }
}

export function fromRequest(
  req: Request,
  entry: Omit<AuditEntry, "ipAddress" | "userAgent" | "correlationId" | "actorUserId"> & {
    actorUserId?: string | null;
  }
): AuditEntry {
  return {
    ...entry,
    actorUserId: entry.actorUserId !== undefined ? entry.actorUserId : req.currentUser?.userId ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.header("user-agent") ?? null,
    correlationId: req.requestId,
  };
}

export async function list(
  filters: AuditListFilters
): Promise<{ items: AuditLogRecord[]; total: number }> {
  return auditRepository.listAuditLogs(filters);
}

export async function getById(id: string): Promise<AuditLogRecord | null> {
  return auditRepository.getAuditLogById(id);
}
