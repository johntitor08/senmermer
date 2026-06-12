import { getPool, sql } from "../../config/database";
import { DbRefreshTokenRow, DbSessionRow, DbUserRow } from "./auth.types";

export async function findUserByUsername(username: string): Promise<DbUserRow | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("username", sql.NVarChar(60), username)
    .query("SELECT * FROM dbo.users WHERE username = @username");
  return (result.recordset[0] as DbUserRow | undefined) ?? null;
}

export async function findUserById(userId: string): Promise<DbUserRow | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query("SELECT * FROM dbo.users WHERE user_id = @userId");
  return (result.recordset[0] as DbUserRow | undefined) ?? null;
}

export async function getUserDepartment(
  userId: string
): Promise<{ id: string; code: string; name: string } | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      SELECT d.department_id AS id, d.code, d.name
      FROM dbo.users u
      INNER JOIN dbo.departments d ON d.department_id = u.department_id
      WHERE u.user_id = @userId
    `);
  const row = result.recordset[0] as { id: string; code: string; name: string } | undefined;
  return row ?? null;
}

export async function getUserRoleCodes(userId: string): Promise<string[]> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      SELECT r.code
      FROM dbo.user_roles ur
      INNER JOIN dbo.roles r ON r.role_id = ur.role_id
      WHERE ur.user_id = @userId AND r.is_active = 1
      ORDER BY r.code
    `);
  return (result.recordset as Array<{ code: string }>).map((r) => r.code);
}

export async function getUserPermissionCodes(userId: string): Promise<string[]> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      SELECT DISTINCT p.code
      FROM dbo.user_roles ur
      INNER JOIN dbo.roles r ON r.role_id = ur.role_id AND r.is_active = 1
      INNER JOIN dbo.role_permissions rp ON rp.role_id = ur.role_id
      INNER JOIN dbo.permissions p ON p.permission_id = rp.permission_id
      WHERE ur.user_id = @userId
      ORDER BY p.code
    `);
  return (result.recordset as Array<{ code: string }>).map((r) => r.code);
}

export async function recordFailedLogin(
  userId: string,
  lockUntil: Date | null
): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("lockUntil", sql.DateTime2, lockUntil)
    .query(`
      UPDATE dbo.users
      SET failed_login_attempts = failed_login_attempts + 1,
          locked_until_at = COALESCE(@lockUntil, locked_until_at),
          updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}

export async function recordSuccessfulLogin(userId: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      UPDATE dbo.users
      SET failed_login_attempts = 0,
          locked_until_at = NULL,
          last_login_at = SYSUTCDATETIME(),
          updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}

export async function insertLoginHistory(entry: {
  userId: string | null;
  username: string;
  outcome: "success" | "failure";
  failureReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, entry.userId)
    .input("username", sql.NVarChar(60), entry.username)
    .input("outcome", sql.NVarChar(30), entry.outcome)
    .input("failureReason", sql.NVarChar(250), entry.failureReason)
    .input("ipAddress", sql.NVarChar(100), entry.ipAddress)
    .input("userAgent", sql.NVarChar(1000), entry.userAgent)
    .query(`
      INSERT INTO dbo.login_history (user_id, username, outcome, failure_reason, ip_address, user_agent, created_at)
      VALUES (@userId, @username, @outcome, @failureReason, @ipAddress, @userAgent, SYSUTCDATETIME())
    `);
}

export async function createSession(entry: {
  userId: string;
  deviceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
}): Promise<string> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, entry.userId)
    .input("deviceId", sql.NVarChar(255), entry.deviceId)
    .input("ipAddress", sql.NVarChar(100), entry.ipAddress)
    .input("userAgent", sql.NVarChar(1000), entry.userAgent)
    .input("expiresAt", sql.DateTime2, entry.expiresAt)
    .query(`
      INSERT INTO dbo.user_sessions (user_id, device_id, ip_address, user_agent, created_at, last_seen_at, expires_at)
      OUTPUT INSERTED.session_id
      VALUES (@userId, @deviceId, @ipAddress, @userAgent, SYSUTCDATETIME(), SYSUTCDATETIME(), @expiresAt)
    `);
  return (result.recordset[0] as { session_id: string }).session_id;
}

export async function findReusableSession(
  userId: string,
  deviceId: string | null
): Promise<DbSessionRow | null> {
  if (!deviceId) return null;

  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("deviceId", sql.NVarChar(255), deviceId)
    .query(`
      SELECT TOP (1) *
      FROM dbo.user_sessions
      WHERE user_id = @userId
        AND device_id = @deviceId
        AND revoked_at IS NULL
        AND expires_at > SYSUTCDATETIME()
      ORDER BY last_seen_at DESC
    `);
  return (result.recordset[0] as DbSessionRow | undefined) ?? null;
}

export async function extendSession(entry: {
  sessionId: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
}): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("sessionId", sql.UniqueIdentifier, entry.sessionId)
    .input("ipAddress", sql.NVarChar(100), entry.ipAddress)
    .input("userAgent", sql.NVarChar(1000), entry.userAgent)
    .input("expiresAt", sql.DateTime2, entry.expiresAt)
    .query(`
      UPDATE dbo.user_sessions
      SET ip_address = @ipAddress,
          user_agent = @userAgent,
          last_seen_at = SYSUTCDATETIME(),
          expires_at = @expiresAt
      WHERE session_id = @sessionId
        AND revoked_at IS NULL
    `);
}

export async function findSessionById(sessionId: string): Promise<DbSessionRow | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("sessionId", sql.UniqueIdentifier, sessionId)
    .query("SELECT * FROM dbo.user_sessions WHERE session_id = @sessionId");
  return (result.recordset[0] as DbSessionRow | undefined) ?? null;
}

/**
 * last_seen_at güncellemesi kontrollü yapılır: en az 30 saniyede bir.
 */
export async function touchSession(sessionId: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("sessionId", sql.UniqueIdentifier, sessionId)
    .query(`
      UPDATE dbo.user_sessions
      SET last_seen_at = SYSUTCDATETIME()
      WHERE session_id = @sessionId
        AND DATEDIFF(SECOND, last_seen_at, SYSUTCDATETIME()) >= 30
    `);
}

export async function revokeSession(
  sessionId: string,
  reason: string,
  transaction?: sql.Transaction
): Promise<void> {
  const request = transaction ? transaction.request() : (await getPool()).request();
  await request
    .input("sessionId", sql.UniqueIdentifier, sessionId)
    .input("reason", sql.NVarChar(500), reason)
    .query(`
      UPDATE dbo.user_sessions
      SET revoked_at = SYSUTCDATETIME(), revoke_reason = @reason
      WHERE session_id = @sessionId AND revoked_at IS NULL;

      UPDATE dbo.refresh_tokens
      SET revoked_at = SYSUTCDATETIME()
      WHERE session_id = @sessionId AND revoked_at IS NULL;
    `);
}

export async function insertRefreshToken(entry: {
  sessionId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  transaction?: sql.Transaction;
}): Promise<string> {
  const request = entry.transaction
    ? entry.transaction.request()
    : (await getPool()).request();
  const result = await request
    .input("sessionId", sql.UniqueIdentifier, entry.sessionId)
    .input("tokenHash", sql.NVarChar(255), entry.tokenHash)
    .input("familyId", sql.UniqueIdentifier, entry.familyId)
    .input("expiresAt", sql.DateTime2, entry.expiresAt)
    .query(`
      INSERT INTO dbo.refresh_tokens (session_id, token_hash, family_id, created_at, expires_at)
      OUTPUT INSERTED.refresh_token_id
      VALUES (@sessionId, @tokenHash, @familyId, SYSUTCDATETIME(), @expiresAt)
    `);
  return (result.recordset[0] as { refresh_token_id: string }).refresh_token_id;
}

export async function findRefreshTokenByHash(
  tokenHash: string,
  transaction?: sql.Transaction
): Promise<DbRefreshTokenRow | null> {
  const request = transaction ? transaction.request() : (await getPool()).request();
  const result = await request
    .input("tokenHash", sql.NVarChar(255), tokenHash)
    .query("SELECT * FROM dbo.refresh_tokens WHERE token_hash = @tokenHash");
  return (result.recordset[0] as DbRefreshTokenRow | undefined) ?? null;
}

export async function revokeRefreshTokenFamily(
  familyId: string,
  transaction?: sql.Transaction
): Promise<void> {
  const request = transaction ? transaction.request() : (await getPool()).request();
  await request
    .input("familyId", sql.UniqueIdentifier, familyId)
    .query(`
      UPDATE dbo.refresh_tokens
      SET revoked_at = SYSUTCDATETIME()
      WHERE family_id = @familyId AND revoked_at IS NULL
    `);
}

export async function revokeRefreshTokensForSession(sessionId: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("sessionId", sql.UniqueIdentifier, sessionId)
    .query(`
      UPDATE dbo.refresh_tokens
      SET revoked_at = SYSUTCDATETIME()
      WHERE session_id = @sessionId AND revoked_at IS NULL
    `);
}

export async function rotateRefreshToken(entry: {
  oldTokenId: string;
  sessionId: string;
  familyId: string;
  newTokenHash: string;
  newExpiresAt: Date;
  transaction: sql.Transaction;
}): Promise<string> {
  const insertResult = await entry.transaction
    .request()
    .input("sessionId", sql.UniqueIdentifier, entry.sessionId)
    .input("tokenHash", sql.NVarChar(255), entry.newTokenHash)
    .input("familyId", sql.UniqueIdentifier, entry.familyId)
    .input("expiresAt", sql.DateTime2, entry.newExpiresAt)
    .query(`
      INSERT INTO dbo.refresh_tokens (session_id, token_hash, family_id, created_at, expires_at)
      OUTPUT INSERTED.refresh_token_id
      VALUES (@sessionId, @tokenHash, @familyId, SYSUTCDATETIME(), @expiresAt)
    `);
  const newTokenId = (insertResult.recordset[0] as { refresh_token_id: string })
    .refresh_token_id;

  await entry.transaction
    .request()
    .input("oldTokenId", sql.UniqueIdentifier, entry.oldTokenId)
    .input("newTokenId", sql.UniqueIdentifier, newTokenId)
    .query(`
      UPDATE dbo.refresh_tokens
      SET revoked_at = SYSUTCDATETIME(), replaced_by_token_id = @newTokenId
      WHERE refresh_token_id = @oldTokenId
    `);

  return newTokenId;
}

export async function updatePassword(
  userId: string,
  passwordHash: string
): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("passwordHash", sql.NVarChar(255), passwordHash)
    .query(`
      UPDATE dbo.users
      SET password_hash = @passwordHash,
          password_changed_at = SYSUTCDATETIME(),
          updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}

export async function revokeOtherSessions(
  userId: string,
  keepSessionId: string,
  reason: string
): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("keepSessionId", sql.UniqueIdentifier, keepSessionId)
    .input("reason", sql.NVarChar(500), reason)
    .query(`
      UPDATE dbo.user_sessions
      SET revoked_at = SYSUTCDATETIME(), revoke_reason = @reason
      WHERE user_id = @userId AND session_id <> @keepSessionId AND revoked_at IS NULL;

      UPDATE rt
      SET rt.revoked_at = SYSUTCDATETIME()
      FROM dbo.refresh_tokens rt
      INNER JOIN dbo.user_sessions s ON s.session_id = rt.session_id
      WHERE s.user_id = @userId AND rt.session_id <> @keepSessionId AND rt.revoked_at IS NULL;
    `);
}
