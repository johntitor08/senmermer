import { getPool } from "../../config/database";
import { PermissionItem } from "./permission.types";

interface PermissionRow {
  permission_id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
}

export async function listPermissions(): Promise<PermissionItem[]> {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT permission_id, code, resource, action, description
    FROM dbo.permissions
    ORDER BY resource, code
  `);
  return (result.recordset as PermissionRow[]).map((row) => ({
    id: row.permission_id,
    code: row.code,
    resource: row.resource,
    action: row.action,
    description: row.description,
  }));
}
