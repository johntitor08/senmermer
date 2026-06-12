import { getPool, sql } from "../../config/database";
import { offsetOf } from "../../shared/utils/pagination";
import { recordsetAt } from "../../shared/utils/recordsets";

export interface SessionItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  deviceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  isActive: boolean;
}

interface SessionRow {
  session_id: string;
  user_id: string;
  username: string;
  display_name: string;
  device_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  revoke_reason: string | null;
}

function mapRow(row: SessionRow): SessionItem {
  return {
    id: row.session_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    deviceId: row.device_id,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    createdAt: row.created_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
    revokedAt: row.revoked_at ? row.revoked_at.toISOString() : null,
    revokeReason: row.revoke_reason,
    isActive: !row.revoked_at && row.expires_at.getTime() > Date.now(),
  };
}

const BASE_SELECT = `
  SELECT s.session_id, s.user_id, u.username, u.display_name,
         s.device_id, s.ip_address, s.user_agent,
         s.created_at, s.last_seen_at, s.expires_at, s.revoked_at, s.revoke_reason
  FROM dbo.user_sessions s
  INNER JOIN dbo.users u ON u.user_id = s.user_id
`;

export async function listSessions(filters: {
  page: number;
  pageSize: number;
  userId?: string;
  activeOnly: boolean;
  search?: string;
}): Promise<{ items: SessionItem[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (filters.userId) {
    conditions.push("s.user_id = @userId");
    request.input("userId", sql.UniqueIdentifier, filters.userId);
  }
  if (filters.activeOnly) {
    conditions.push("s.revoked_at IS NULL AND s.expires_at > SYSUTCDATETIME()");
  }
  if (filters.search) {
    conditions.push("(u.username LIKE @search OR u.display_name LIKE @search)");
    request.input("search", sql.NVarChar(160), `%${filters.search}%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, offsetOf(filters.page, filters.pageSize));
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total
    FROM dbo.user_sessions s
    INNER JOIN dbo.users u ON u.user_id = s.user_id
    ${where};

    ${BASE_SELECT}
    ${where}
    ORDER BY s.last_seen_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<SessionRow>(result, 1);
  return { items: rows.map(mapRow), total: totalRow[0]?.total ?? 0 };
}

export async function deleteEndedSessions(userId?: string): Promise<void> {
  const pool = await getPool();
  const request = pool.request();
  const userFilter = userId ? "AND user_id = @userId" : "";
  if (userId) {
    request.input("userId", sql.UniqueIdentifier, userId);
  }

  await request.query(`
    DELETE FROM dbo.user_sessions
    WHERE (revoked_at IS NOT NULL OR expires_at <= SYSUTCDATETIME())
      ${userFilter}
  `);
}

export async function getSessionWithUser(sessionId: string): Promise<SessionItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("sessionId", sql.UniqueIdentifier, sessionId)
    .query(`${BASE_SELECT} WHERE s.session_id = @sessionId`);
  const row = result.recordset[0] as SessionRow | undefined;
  return row ? mapRow(row) : null;
}
