import { getPool, sql } from "../../config/database";
import { offsetOf } from "../../shared/utils/pagination";
import { recordsetAt } from "../../shared/utils/recordsets";
import { AuditEntry, AuditListFilters, AuditLogRecord } from "./audit.types";

const SENSITIVE_KEYS = [
  "password",
  "currentpassword",
  "newpassword",
  "initialpassword",
  "passwordhash",
  "password_hash",
  "accesstoken",
  "refreshtoken",
  "token",
  "tokenhash",
  "token_hash",
  "secret",
  "jwt",
];

/**
 * Audit details içine hassas alanların sızmasını engeller (derin temizlik).
 */
function sanitizeDetails(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeDetails);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.includes(k.toLowerCase().replace(/[^a-z_]/g, ""))) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeDetails(v);
      }
    }
    return out;
  }
  return value;
}

export async function insertAuditLog(entry: AuditEntry): Promise<void> {
  const pool = await getPool();
  const details =
    entry.details != null ? JSON.stringify(sanitizeDetails(entry.details)) : null;

  await pool
    .request()
    .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId ?? null)
    .input("action", sql.NVarChar(150), entry.action)
    .input("entityType", sql.NVarChar(100), entry.entityType)
    .input("entityId", sql.NVarChar(150), entry.entityId ?? null)
    .input("outcome", sql.NVarChar(30), entry.outcome)
    .input("ipAddress", sql.NVarChar(100), entry.ipAddress ?? null)
    .input("userAgent", sql.NVarChar(1000), entry.userAgent ?? null)
    .input("correlationId", sql.NVarChar(150), entry.correlationId ?? null)
    .input("detailsJson", sql.NVarChar(sql.MAX), details)
    .query(`
      INSERT INTO dbo.audit_logs
        (actor_user_id, action, entity_type, entity_id, outcome, ip_address, user_agent, correlation_id, details_json, created_at)
      VALUES
        (@actorUserId, @action, @entityType, @entityId, @outcome, @ipAddress, @userAgent, @correlationId, @detailsJson, SYSUTCDATETIME())
    `);
}

interface AuditRow {
  audit_log_id: string;
  actor_user_id: string | null;
  actor_username: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  outcome: string;
  ip_address: string | null;
  user_agent: string | null;
  correlation_id: string | null;
  details_json: string | null;
  created_at: Date;
}

function mapRow(row: AuditRow): AuditLogRecord {
  return {
    auditLogId: row.audit_log_id,
    actorUserId: row.actor_user_id,
    actorUsername: row.actor_username,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    outcome: row.outcome,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    correlationId: row.correlation_id,
    detailsJson: row.details_json,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listAuditLogs(
  filters: AuditListFilters
): Promise<{ items: AuditLogRecord[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (filters.actorUserId) {
    conditions.push("a.actor_user_id = @actorUserId");
    request.input("actorUserId", sql.UniqueIdentifier, filters.actorUserId);
  }
  if (filters.action) {
    conditions.push("a.action LIKE @action");
    request.input("action", sql.NVarChar(160), `%${filters.action}%`);
  }
  if (filters.entityType) {
    conditions.push("a.entity_type = @entityType");
    request.input("entityType", sql.NVarChar(100), filters.entityType);
  }
  if (filters.outcome) {
    conditions.push("a.outcome = @outcome");
    request.input("outcome", sql.NVarChar(30), filters.outcome);
  }
  if (filters.correlationId) {
    conditions.push("a.correlation_id = @correlationId");
    request.input("correlationId", sql.NVarChar(150), filters.correlationId);
  }
  if (filters.from) {
    conditions.push("a.created_at >= @from");
    request.input("from", sql.DateTime2, new Date(filters.from));
  }
  if (filters.to) {
    conditions.push("a.created_at <= @to");
    request.input("to", sql.DateTime2, new Date(filters.to));
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, offsetOf(filters.page, filters.pageSize));
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total FROM dbo.audit_logs a ${where};

    SELECT a.audit_log_id, a.actor_user_id, u.username AS actor_username,
           a.action, a.entity_type, a.entity_id, a.outcome,
           a.ip_address, a.user_agent, a.correlation_id, a.details_json, a.created_at
    FROM dbo.audit_logs a
    LEFT JOIN dbo.users u ON u.user_id = a.actor_user_id
    ${where}
    ORDER BY a.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<AuditRow>(result, 1);
  return {
    items: rows.map(mapRow),
    total: totalRow[0]?.total ?? 0,
  };
}

export async function getAuditLogById(id: string): Promise<AuditLogRecord | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query(`
      SELECT a.audit_log_id, a.actor_user_id, u.username AS actor_username,
             a.action, a.entity_type, a.entity_id, a.outcome,
             a.ip_address, a.user_agent, a.correlation_id, a.details_json, a.created_at
      FROM dbo.audit_logs a
      LEFT JOIN dbo.users u ON u.user_id = a.actor_user_id
      WHERE a.audit_log_id = @id
    `);
  const row = result.recordset[0] as AuditRow | undefined;
  return row ? mapRow(row) : null;
}
