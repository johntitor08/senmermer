import { getPool, sql } from "../../config/database";
import { offsetOf } from "../../shared/utils/pagination";
import { recordsetAt } from "../../shared/utils/recordsets";
import { DepartmentItem } from "./department.types";

interface DepartmentRow {
  department_id: string;
  name: string;
  code: string;
  parent_department_id: string | null;
  parent_department_name: string | null;
  is_active: boolean;
  user_count: number;
  child_count: number;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: DepartmentRow): DepartmentItem {
  return {
    id: row.department_id,
    name: row.name,
    code: row.code,
    parentDepartmentId: row.parent_department_id,
    parentDepartmentName: row.parent_department_name,
    isActive: row.is_active,
    userCount: row.user_count,
    childCount: row.child_count,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const BASE_SELECT = `
  SELECT d.department_id, d.name, d.code, d.parent_department_id,
         p.name AS parent_department_name, d.is_active,
         (SELECT COUNT(*) FROM dbo.users u WHERE u.department_id = d.department_id) AS user_count,
         (SELECT COUNT(*) FROM dbo.departments c WHERE c.parent_department_id = d.department_id) AS child_count,
         d.created_at, d.updated_at
  FROM dbo.departments d
  LEFT JOIN dbo.departments p ON p.department_id = d.parent_department_id
`;

export async function listDepartments(filters: {
  page: number;
  pageSize: number;
  search?: string;
  includeInactive: boolean;
}): Promise<{ items: DepartmentItem[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (!filters.includeInactive) {
    conditions.push("d.is_active = 1");
  }
  if (filters.search) {
    conditions.push("(d.name LIKE @search OR d.code LIKE @search)");
    request.input("search", sql.NVarChar(160), `%${filters.search}%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, offsetOf(filters.page, filters.pageSize));
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total FROM dbo.departments d ${where};

    ${BASE_SELECT}
    ${where}
    ORDER BY d.name ASC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<DepartmentRow>(result, 1);
  return { items: rows.map(mapRow), total: totalRow[0]?.total ?? 0 };
}

export async function getDepartmentById(id: string): Promise<DepartmentItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query(`${BASE_SELECT} WHERE d.department_id = @id`);
  const row = result.recordset[0] as DepartmentRow | undefined;
  return row ? mapRow(row) : null;
}

export async function codeExists(code: string, excludeId?: string): Promise<boolean> {
  const pool = await getPool();
  const request = pool.request().input("code", sql.NVarChar(60), code);
  let query = "SELECT COUNT(*) AS cnt FROM dbo.departments WHERE code = @code";
  if (excludeId) {
    query += " AND department_id <> @excludeId";
    request.input("excludeId", sql.UniqueIdentifier, excludeId);
  }
  const result = await request.query(query);
  return (result.recordset[0] as { cnt: number }).cnt > 0;
}

export async function createDepartment(entry: {
  name: string;
  code: string;
  parentDepartmentId: string | null;
}): Promise<string> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("name", sql.NVarChar(150), entry.name)
    .input("code", sql.NVarChar(60), entry.code)
    .input("parentDepartmentId", sql.UniqueIdentifier, entry.parentDepartmentId)
    .query(`
      INSERT INTO dbo.departments (name, code, parent_department_id, created_at, updated_at)
      OUTPUT INSERTED.department_id
      VALUES (@name, @code, @parentDepartmentId, SYSUTCDATETIME(), SYSUTCDATETIME())
    `);
  return (result.recordset[0] as { department_id: string }).department_id;
}

export async function updateDepartment(entry: {
  id: string;
  name?: string;
  code?: string;
  parentDepartmentId?: string | null;
  isActive?: boolean;
}): Promise<void> {
  const pool = await getPool();
  const sets: string[] = ["updated_at = SYSUTCDATETIME()"];
  const request = pool.request().input("id", sql.UniqueIdentifier, entry.id);

  if (entry.name !== undefined) {
    sets.push("name = @name");
    request.input("name", sql.NVarChar(150), entry.name);
  }
  if (entry.code !== undefined) {
    sets.push("code = @code");
    request.input("code", sql.NVarChar(60), entry.code);
  }
  if (entry.parentDepartmentId !== undefined) {
    sets.push("parent_department_id = @parentDepartmentId");
    request.input("parentDepartmentId", sql.UniqueIdentifier, entry.parentDepartmentId);
  }
  if (entry.isActive !== undefined) {
    sets.push("is_active = @isActive");
    request.input("isActive", sql.Bit, entry.isActive);
  }

  await request.query(
    `UPDATE dbo.departments SET ${sets.join(", ")} WHERE department_id = @id`
  );
}

export async function deactivateDepartment(id: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query(`
      UPDATE dbo.departments
      SET is_active = 0, updated_at = SYSUTCDATETIME()
      WHERE department_id = @id
    `);
}
