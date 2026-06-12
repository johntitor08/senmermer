import { getPool, sql } from "../../config/database";
import { offsetOf } from "../../shared/utils/pagination";
import { recordsetAt } from "../../shared/utils/recordsets";
import { withTransaction } from "../../shared/utils/transactions";
import { UserListFilters, UserListItem } from "./user.types";

interface UserRow {
  user_id: string;
  username: string;
  display_name: string;
  email: string | null;
  status: string;
  department_id: string | null;
  department_name: string | null;
  failed_login_attempts: number;
  locked_until_at: Date | null;
  last_login_at: Date | null;
  last_application_id: string | null;
  last_application_name: string | null;
  created_at: Date;
  updated_at: Date;
  role_codes: string | null;
}

function mapRow(row: UserRow): UserListItem {
  return {
    id: row.user_id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    status: row.status,
    departmentId: row.department_id,
    departmentName: row.department_name,
    roles: row.role_codes ? row.role_codes.split(",").filter(Boolean) : [],
    failedLoginAttempts: row.failed_login_attempts,
    lockedUntilAt: row.locked_until_at ? row.locked_until_at.toISOString() : null,
    lastLoginAt: row.last_login_at ? row.last_login_at.toISOString() : null,
    lastApplicationId: row.last_application_id,
    lastApplicationName: row.last_application_name,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const BASE_SELECT = `
  SELECT u.user_id, u.username, u.display_name, u.email, u.status,
         u.department_id, d.name AS department_name,
         u.failed_login_attempts, u.locked_until_at, u.last_login_at,
         u.last_application_id, a.name AS last_application_name,
         u.created_at, u.updated_at,
         (
           SELECT STRING_AGG(r.code, ',')
           FROM dbo.user_roles ur
           INNER JOIN dbo.roles r ON r.role_id = ur.role_id
           WHERE ur.user_id = u.user_id
         ) AS role_codes
  FROM dbo.users u
  LEFT JOIN dbo.departments d ON d.department_id = u.department_id
  LEFT JOIN dbo.applications a ON a.application_id = u.last_application_id
`;

export async function listUsers(
  filters: UserListFilters
): Promise<{ items: UserListItem[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (filters.search) {
    conditions.push(
      "(u.username LIKE @search OR u.display_name LIKE @search OR u.email LIKE @search)"
    );
    request.input("search", sql.NVarChar(160), `%${filters.search}%`);
  }
  if (filters.status) {
    if (filters.status === "locked") {
      conditions.push("(u.locked_until_at IS NOT NULL AND u.locked_until_at > SYSUTCDATETIME())");
    } else {
      conditions.push("u.status = @status");
      request.input("status", sql.NVarChar(20), filters.status);
    }
  }
  if (filters.departmentId) {
    conditions.push("u.department_id = @departmentId");
    request.input("departmentId", sql.UniqueIdentifier, filters.departmentId);
  }
  if (filters.roleCode) {
    conditions.push(`EXISTS (
      SELECT 1 FROM dbo.user_roles ur2
      INNER JOIN dbo.roles r2 ON r2.role_id = ur2.role_id
      WHERE ur2.user_id = u.user_id AND r2.code = @roleCode
    )`);
    request.input("roleCode", sql.NVarChar(100), filters.roleCode);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, offsetOf(filters.page, filters.pageSize));
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total
    FROM dbo.users u
    ${where};

    ${BASE_SELECT}
    ${where}
    ORDER BY u.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<UserRow>(result, 1);
  return { items: rows.map(mapRow), total: totalRow[0]?.total ?? 0 };
}

export async function getUserById(userId: string): Promise<UserListItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`${BASE_SELECT} WHERE u.user_id = @userId`);
  const row = result.recordset[0] as UserRow | undefined;
  return row ? mapRow(row) : null;
}

export async function usernameExists(
  username: string,
  excludeUserId?: string
): Promise<boolean> {
  const pool = await getPool();
  const request = pool.request().input("username", sql.NVarChar(60), username);
  let query = "SELECT COUNT(*) AS cnt FROM dbo.users WHERE username = @username";
  if (excludeUserId) {
    query += " AND user_id <> @excludeUserId";
    request.input("excludeUserId", sql.UniqueIdentifier, excludeUserId);
  }
  const result = await request.query(query);
  return (result.recordset[0] as { cnt: number }).cnt > 0;
}

export async function emailExists(email: string, excludeUserId?: string): Promise<boolean> {
  const pool = await getPool();
  const request = pool.request().input("email", sql.NVarChar(255), email);
  let query = "SELECT COUNT(*) AS cnt FROM dbo.users WHERE email = @email";
  if (excludeUserId) {
    query += " AND user_id <> @excludeUserId";
    request.input("excludeUserId", sql.UniqueIdentifier, excludeUserId);
  }
  const result = await request.query(query);
  return (result.recordset[0] as { cnt: number }).cnt > 0;
}

export async function getRoleIdsByCodes(
  codes: string[],
  transaction?: sql.Transaction
): Promise<Array<{ role_id: string; code: string; is_system: boolean }>> {
  if (codes.length === 0) return [];
  const request = transaction ? transaction.request() : (await getPool()).request();
  const params = codes.map((_, i) => `@code${i}`).join(", ");
  codes.forEach((code, i) => request.input(`code${i}`, sql.NVarChar(100), code));
  const result = await request.query(
    `SELECT role_id, code, is_system FROM dbo.roles WHERE code IN (${params})`
  );
  return result.recordset as Array<{ role_id: string; code: string; is_system: boolean }>;
}

export async function createUser(entry: {
  username: string;
  displayName: string;
  email: string | null;
  departmentId: string | null;
  status: string;
  passwordHash: string;
  roleIds: string[];
  actorUserId: string;
}): Promise<string> {
  return withTransaction(async (transaction) => {
    const insertResult = await transaction
      .request()
      .input("username", sql.NVarChar(60), entry.username)
      .input("displayName", sql.NVarChar(150), entry.displayName)
      .input("email", sql.NVarChar(255), entry.email)
      .input("departmentId", sql.UniqueIdentifier, entry.departmentId)
      .input("status", sql.NVarChar(20), entry.status)
      .input("passwordHash", sql.NVarChar(255), entry.passwordHash)
      .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId)
      .query(`
        INSERT INTO dbo.users
          (username, display_name, email, department_id, status, password_hash, updated_by_user_id, created_at, updated_at)
        OUTPUT INSERTED.user_id
        VALUES (@username, @displayName, @email, @departmentId, @status, @passwordHash, @actorUserId, SYSUTCDATETIME(), SYSUTCDATETIME())
      `);
    const userId = (insertResult.recordset[0] as { user_id: string }).user_id;

    await insertUserRoles(transaction, userId, entry.roleIds, entry.actorUserId);
    return userId;
  });
}

async function insertUserRoles(
  transaction: sql.Transaction,
  userId: string,
  roleIds: string[],
  assignedBy: string
): Promise<void> {
  if (roleIds.length === 0) return;
  const request = transaction
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("assignedBy", sql.UniqueIdentifier, assignedBy);
  const values = roleIds
    .map((roleId, i) => {
      request.input(`role${i}`, sql.UniqueIdentifier, roleId);
      return `(@userId, @role${i}, @assignedBy, SYSUTCDATETIME())`;
    })
    .join(", ");
  await request.query(`
    INSERT INTO dbo.user_roles (user_id, role_id, assigned_by, assigned_at)
    VALUES ${values}
  `);
}

export async function updateUser(entry: {
  userId: string;
  username?: string;
  displayName?: string;
  email?: string | null;
  departmentId?: string | null;
  actorUserId: string;
}): Promise<void> {
  const pool = await getPool();
  const sets: string[] = ["updated_at = SYSUTCDATETIME()", "updated_by_user_id = @actorUserId"];
  const request = pool
    .request()
    .input("userId", sql.UniqueIdentifier, entry.userId)
    .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId);

  if (entry.username !== undefined) {
    sets.push("username = @username");
    request.input("username", sql.NVarChar(60), entry.username);
  }
  if (entry.displayName !== undefined) {
    sets.push("display_name = @displayName");
    request.input("displayName", sql.NVarChar(150), entry.displayName);
  }
  if (entry.email !== undefined) {
    sets.push("email = @email");
    request.input("email", sql.NVarChar(255), entry.email);
  }
  if (entry.departmentId !== undefined) {
    sets.push("department_id = @departmentId");
    request.input("departmentId", sql.UniqueIdentifier, entry.departmentId);
  }

  await request.query(`UPDATE dbo.users SET ${sets.join(", ")} WHERE user_id = @userId`);
}

export async function updateUserStatus(entry: {
  userId: string;
  status: string;
  unlock: boolean;
  actorUserId: string;
}): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, entry.userId)
    .input("status", sql.NVarChar(20), entry.status)
    .input("unlock", sql.Bit, entry.unlock)
    .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId)
    .query(`
      UPDATE dbo.users
      SET status = @status,
          locked_until_at = CASE WHEN @unlock = 1 THEN NULL ELSE locked_until_at END,
          failed_login_attempts = CASE WHEN @unlock = 1 THEN 0 ELSE failed_login_attempts END,
          updated_by_user_id = @actorUserId,
          updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}

export async function revokeAllUserSessions(userId: string, reason: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("reason", sql.NVarChar(500), reason)
    .query(`
      UPDATE dbo.user_sessions
      SET revoked_at = SYSUTCDATETIME(), revoke_reason = @reason
      WHERE user_id = @userId AND revoked_at IS NULL;

      UPDATE rt
      SET rt.revoked_at = SYSUTCDATETIME()
      FROM dbo.refresh_tokens rt
      INNER JOIN dbo.user_sessions s ON s.session_id = rt.session_id
      WHERE s.user_id = @userId AND rt.revoked_at IS NULL;
    `);
}

export async function replaceUserRoles(entry: {
  userId: string;
  roleIds: string[];
  actorUserId: string;
}): Promise<void> {
  await withTransaction(async (transaction) => {
    await transaction
      .request()
      .input("userId", sql.UniqueIdentifier, entry.userId)
      .query("DELETE FROM dbo.user_roles WHERE user_id = @userId");

    await insertUserRoles(transaction, entry.userId, entry.roleIds, entry.actorUserId);
  });
}

export async function setUserPassword(entry: {
  userId: string;
  passwordHash: string;
  actorUserId: string;
}): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, entry.userId)
    .input("passwordHash", sql.NVarChar(255), entry.passwordHash)
    .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId)
    .query(`
      UPDATE dbo.users
      SET password_hash = @passwordHash,
          password_changed_at = SYSUTCDATETIME(),
          updated_by_user_id = @actorUserId,
          updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}

export async function deleteUser(userId: string): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await transaction
      .request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        UPDATE dbo.users SET updated_by_user_id = NULL WHERE updated_by_user_id = @userId;
        UPDATE dbo.applications SET created_by = NULL WHERE created_by = @userId;
        UPDATE dbo.applications SET updated_by = NULL WHERE updated_by = @userId;
        UPDATE dbo.user_roles SET assigned_by = NULL WHERE assigned_by = @userId;
        UPDATE dbo.application_role_access SET created_by = NULL WHERE created_by = @userId;
        UPDATE dbo.application_user_access SET created_by = NULL WHERE created_by = @userId;
        UPDATE dbo.application_permission_grants SET created_by = NULL WHERE created_by = @userId;
        DELETE FROM dbo.application_permission_grants WHERE user_id = @userId;
        UPDATE dbo.user_application_overrides SET created_by = NULL WHERE created_by = @userId;
        UPDATE dbo.audit_logs SET actor_user_id = NULL WHERE actor_user_id = @userId;
        UPDATE dbo.notifications SET recipient_user_id = NULL WHERE recipient_user_id = @userId;
        UPDATE dbo.login_history SET user_id = NULL WHERE user_id = @userId;
        DELETE FROM dbo.users WHERE user_id = @userId;
      `);
    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}
