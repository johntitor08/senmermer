export interface AuditLogRecord {
  auditLogId: string;
  actorUserId: string | null;
  actorUsername: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  outcome: string;
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  detailsJson: string | null;
  createdAt: string;
}

export interface AuditEntry {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  outcome: "success" | "failure" | "denied";
  ipAddress?: string | null;
  userAgent?: string | null;
  correlationId?: string | null;
  details?: Record<string, unknown> | null;
}

export interface AuditListFilters {
  page: number;
  pageSize: number;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  outcome?: string;
  correlationId?: string;
  from?: string;
  to?: string;
}
