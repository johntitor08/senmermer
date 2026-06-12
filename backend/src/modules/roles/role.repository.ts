import { getPool, sql } from "../../config/database";
import { recordsetAt } from "../../shared/utils/recordsets";
import { RoleItem } from "./role.types";

interface RoleRow {
  role_id: string;
  application_id: string | null;
  name: string;
  code: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  user_count: number;
  permission_codes: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: RoleRow): RoleItem {
  return {
    id: row.role_id,
    applicationId: row.application_id,
    name: row.name,
    code: row.code,
    description: row.description,
    isSystem: row.is_system,
    isActive: row.is_active,
    userCount: row.user_count,
    permissions: row.permission_codes ? row.permission_codes.split(",").filter(Boolean) : [],
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const BASE_SELECT = `
  SELECT r.role_id, r.application_id, r.name, r.code, r.description, r.is_system, r.is_active,
         (SELECT COUNT(*) FROM dbo.user_roles ur WHERE ur.role_id = r.role_id) AS user_count,
         (
           SELECT STRING_AGG(p.code, ',')
           FROM dbo.role_permissions rp
           INNER JOIN dbo.permissions p ON p.permission_id = rp.permission_id
           WHERE rp.role_id = r.role_id
         ) AS permission_codes,
         r.created_at, r.updated_at
  FROM dbo.roles r
`;

export async function listRoles(filters: {
  page: number;
  pageSize: number;
  search?: string;
  includeInactive: boolean;
}): Promise<{ items: RoleItem[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (!filters.includeInactive) {
    conditions.push("r.is_active = 1");
  }
  if (filters.search) {
    conditions.push("(r.name LIKE @search OR r.code LIKE @search)");
    request.input("search", sql.NVarChar(160), `%${filters.search}%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, (filters.page - 1) * filters.pageSize);
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total FROM dbo.roles r ${where};

    ${BASE_SELECT}
    ${where}
    ORDER BY r.is_system DESC, r.name ASC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<RoleRow>(result, 1);
  return { items: rows.map(mapRow), total: totalRow[0]?.total ?? 0 };
}

export async function getRoleById(id: string): Promise<RoleItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query(`${BASE_SELECT} WHERE r.role_id = @id`);
  const row = result.recordset[0] as RoleRow | undefined;
  return row ? mapRow(row) : null;
}

export async function codeExists(code: string, excludeId?: string): Promise<boolean> {
  const pool = await getPool();
  const request = pool.request().input("code", sql.NVarChar(100), code);
  let query = "SELECT COUNT(*) AS cnt FROM dbo.roles WHERE code = @code";
  if (excludeId) {
    query += " AND role_id <> @excludeId";
    request.input("excludeId", sql.UniqueIdentifier, excludeId);
  }
  const result = await request.query(query);
  return (result.recordset[0] as { cnt: number }).cnt > 0;
}

export async function getPermissionIdsByCodes(
  codes: string[],
  transaction?: sql.Transaction
): Promise<Array<{ permission_id: string; code: string }>> {
  if (codes.length === 0) return [];
  const request = transaction ? transaction.request() : (await getPool()).request();
  const params = codes.map((_, i) => `@code${i}`).join(", ");
  codes.forEach((code, i) => request.input(`code${i}`, sql.NVarChar(150), code));
  const result = await request.query(
    `SELECT permission_id, code FROM dbo.permissions WHERE code IN (${params})`
  );
  return result.recordset as Array<{ permission_id: string; code: string }>;
}

export async function createRole(entry: {
  code: string;
  name: string;
  description: string | null;
  permissionIds: string[];
}): Promise<string> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const insertResult = await transaction
      .request()
      .input("code", sql.NVarChar(100), entry.code)
      .input("name", sql.NVarChar(150), entry.name)
      .input("description", sql.NVarChar(1000), entry.description)
      .query(`
        INSERT INTO dbo.roles (code, name, description, is_system, is_active, created_at, updated_at)
        OUTPUT INSERTED.role_id
        VALUES (@code, @name, @description, 0, 1, SYSUTCDATETIME(), SYSUTCDATETIME())
      `);
    const roleId = (insertResult.recordset[0] as { role_id: string }).role_id;

    for (const permissionId of entry.permissionIds) {
      await transaction
        .request()
        .input("roleId", sql.UniqueIdentifier, roleId)
        .input("permissionId", sql.UniqueIdentifier, permissionId)
        .query(`
          INSERT INTO dbo.role_permissions (role_id, permission_id, created_at)
          VALUES (@roleId, @permissionId, SYSUTCDATETIME())
        `);
    }

    await transaction.commit();
    return roleId;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function updateRole(entry: {
  id: string;
  name?: string;
  description?: string | null;
  isActive?: boolean;
}): Promise<void> {
  const pool = await getPool();
  const sets: string[] = ["updated_at = SYSUTCDATETIME()"];
  const request = pool.request().input("id", sql.UniqueIdentifier, entry.id);

  if (entry.name !== undefined) {
    sets.push("name = @name");
    request.input("name", sql.NVarChar(150), entry.name);
  }
  if (entry.description !== undefined) {
    sets.push("description = @description");
    request.input("description", sql.NVarChar(1000), entry.description);
  }
  if (entry.isActive !== undefined) {
    sets.push("is_active = @isActive");
    request.input("isActive", sql.Bit, entry.isActive);
  }

  await request.query(`UPDATE dbo.roles SET ${sets.join(", ")} WHERE role_id = @id`);
}

export async function replaceRolePermissions(entry: {
  roleId: string;
  permissionIds: string[];
}): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await transaction
      .request()
      .input("roleId", sql.UniqueIdentifier, entry.roleId)
      .query("DELETE FROM dbo.role_permissions WHERE role_id = @roleId");

    for (const permissionId of entry.permissionIds) {
      await transaction
        .request()
        .input("roleId", sql.UniqueIdentifier, entry.roleId)
        .input("permissionId", sql.UniqueIdentifier, permissionId)
        .query(`
          INSERT INTO dbo.role_permissions (role_id, permission_id, created_at)
          VALUES (@roleId, @permissionId, SYSUTCDATETIME())
        `);
    }

    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function deactivateRole(id: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query(`
      UPDATE dbo.roles
      SET is_active = 0, updated_at = SYSUTCDATETIME()
      WHERE role_id = @id
    `);
}
