import { getPool, sql } from "../../config/database";
import { recordsetAt } from "../../shared/utils/recordsets";
import { APP_SCOPES, AppScope } from "../rbac/permission.types";
import {
  ApplicationAdminItem,
  ApplicationDashboardItem,
  ApplicationListFilters,
  ScopeAssignment,
} from "./application.types";

interface AppRow {
  application_id: string;
  app_key: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  launch_url: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function emptyScopes(): Record<AppScope, ScopeAssignment> {
  return {
    view: { roleCodes: [], userIds: [] },
    edit: { roleCodes: [], userIds: [] },
    delete: { roleCodes: [], userIds: [] },
    admin: { roleCodes: [], userIds: [] },
  };
}

async function loadAdminDetails(appIds: string[]): Promise<Map<string, ApplicationAdminItem>> {
  const map = new Map<string, ApplicationAdminItem>();
  if (appIds.length === 0) return map;
  const pool = await getPool();

  const request = pool.request();
  const params = appIds.map((_, i) => `@app${i}`).join(", ");
  appIds.forEach((id, i) => request.input(`app${i}`, sql.UniqueIdentifier, id));

  const result = await request.query(`
    SELECT ara.application_id, r.code AS role_code
    FROM dbo.application_role_access ara
    INNER JOIN dbo.roles r ON r.role_id = ara.role_id
    WHERE ara.application_id IN (${params});

    SELECT aua.application_id, aua.user_id
    FROM dbo.application_user_access aua
    WHERE aua.application_id IN (${params});

    SELECT g.application_id, g.permission_scope, r.code AS role_code, g.user_id
    FROM dbo.application_permission_grants g
    LEFT JOIN dbo.roles r ON r.role_id = g.role_id
    WHERE g.application_id IN (${params});

    SELECT o.application_id, o.user_id, u.username, o.access_type, o.reason
    FROM dbo.user_application_overrides o
    LEFT JOIN dbo.users u ON u.user_id = o.user_id
    WHERE o.application_id IN (${params});
  `);

  const roleAccess = recordsetAt<{
    application_id: string;
    role_code: string;
  }>(result, 0);
  const userAccess = recordsetAt<{
    application_id: string;
    user_id: string;
  }>(result, 1);
  const grants = recordsetAt<{
    application_id: string;
    permission_scope: AppScope;
    role_code: string | null;
    user_id: string | null;
  }>(result, 2);
  const overrides = recordsetAt<{
    application_id: string;
    user_id: string;
    username: string | null;
    access_type: "allow" | "deny";
    reason: string | null;
  }>(result, 3);

  const ensure = (appId: string): ApplicationAdminItem => {
    let item = map.get(appId);
    if (!item) {
      item = {
        id: appId,
        appKey: "",
        name: "",
        description: null,
        iconUrl: null,
        launchUrl: "",
        isActive: true,
        accessRoleCodes: [],
        accessUserIds: [],
        permissions: emptyScopes(),
        overrides: [],
        createdAt: "",
        updatedAt: "",
      };
      map.set(appId, item);
    }
    return item;
  };

  for (const row of roleAccess) {
    ensure(row.application_id).accessRoleCodes.push(row.role_code);
  }
  for (const row of userAccess) {
    ensure(row.application_id).accessUserIds.push(row.user_id);
  }
  for (const row of grants) {
    const item = ensure(row.application_id);
    if (row.role_code) {
      item.permissions[row.permission_scope].roleCodes.push(row.role_code);
    } else if (row.user_id) {
      item.permissions[row.permission_scope].userIds.push(row.user_id);
    }
  }
  for (const row of overrides) {
    ensure(row.application_id).overrides.push({
      userId: row.user_id,
      username: row.username,
      accessType: row.access_type,
      reason: row.reason,
    });
  }

  return map;
}

export async function listApplicationsAdmin(
  filters: ApplicationListFilters
): Promise<{ items: ApplicationAdminItem[]; total: number }> {
  const pool = await getPool();
  const conditions: string[] = [];
  const request = pool.request();

  if (filters.search) {
    conditions.push("(a.name LIKE @search OR a.app_key LIKE @search)");
    request.input("search", sql.NVarChar(160), `%${filters.search}%`);
  }
  if (filters.status) {
    conditions.push("a.is_active = @isActive");
    request.input("isActive", sql.Bit, filters.status === "active");
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  request.input("offset", sql.Int, (filters.page - 1) * filters.pageSize);
  request.input("pageSize", sql.Int, filters.pageSize);

  const result = await request.query(`
    SELECT COUNT(*) AS total FROM dbo.applications a ${where};

    SELECT a.* FROM dbo.applications a
    ${where}
    ORDER BY a.name ASC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const rows = recordsetAt<AppRow>(result, 1);
  const details = await loadAdminDetails(rows.map((r) => r.application_id));

  const items = rows.map((row) => {
    const detail = details.get(row.application_id);
    const base: ApplicationAdminItem = detail ?? {
      id: row.application_id,
      appKey: "",
      name: "",
      description: null,
      iconUrl: null,
      launchUrl: "",
      isActive: true,
      accessRoleCodes: [],
      accessUserIds: [],
      permissions: emptyScopes(),
      overrides: [],
      createdAt: "",
      updatedAt: "",
    };
    base.appKey = row.app_key;
    base.name = row.name;
    base.description = row.description;
    base.iconUrl = row.icon_url;
    base.launchUrl = row.launch_url;
    base.isActive = row.is_active;
    base.createdAt = row.created_at.toISOString();
    base.updatedAt = row.updated_at.toISOString();
    return base;
  });

  return { items, total: totalRow[0]?.total ?? 0 };
}

export async function getApplicationAdminById(
  id: string
): Promise<ApplicationAdminItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, id)
    .query("SELECT a.* FROM dbo.applications a WHERE a.application_id = @id");
  const row = result.recordset[0] as AppRow | undefined;
  if (!row) return null;

  const details = await loadAdminDetails([row.application_id]);
  const base = details.get(row.application_id) ?? {
    id: row.application_id,
    appKey: "",
    name: "",
    description: null,
    iconUrl: null,
    launchUrl: "",
    isActive: true,
    accessRoleCodes: [],
    accessUserIds: [],
    permissions: emptyScopes(),
    overrides: [],
    createdAt: "",
    updatedAt: "",
  };
  base.appKey = row.app_key;
  base.name = row.name;
  base.description = row.description;
  base.iconUrl = row.icon_url;
  base.launchUrl = row.launch_url;
  base.isActive = row.is_active;
  base.createdAt = row.created_at.toISOString();
  base.updatedAt = row.updated_at.toISOString();
  return base;
}

/**
 * Kullanıcının dashboard'da görebileceği uygulamalar.
 * Erişim önceliği: deny override > allow override > direkt erişim > rol erişimi > deny.
 * Scope yetkileri application_permission_grants tablosundan hesaplanır.
 */
export async function listApplicationsForUser(
  userId: string
): Promise<ApplicationDashboardItem[]> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      SELECT a.application_id, a.app_key, a.name, a.description, a.icon_url, a.launch_url
      FROM dbo.applications a
      WHERE a.is_active = 1
        AND NOT EXISTS (
          SELECT 1 FROM dbo.user_application_overrides o
          WHERE o.application_id = a.application_id AND o.user_id = @userId AND o.access_type = N'deny'
        )
        AND (
          EXISTS (
            SELECT 1 FROM dbo.user_application_overrides o
            WHERE o.application_id = a.application_id AND o.user_id = @userId AND o.access_type = N'allow'
          )
          OR EXISTS (
            SELECT 1 FROM dbo.application_user_access aua
            WHERE aua.application_id = a.application_id AND aua.user_id = @userId
          )
          OR EXISTS (
            SELECT 1 FROM dbo.application_role_access ara
            INNER JOIN dbo.user_roles ur ON ur.role_id = ara.role_id
            INNER JOIN dbo.roles r ON r.role_id = ara.role_id AND r.is_active = 1
            WHERE ara.application_id = a.application_id AND ur.user_id = @userId
          )
        )
      ORDER BY a.name ASC;

      SELECT DISTINCT g.application_id, g.permission_scope
      FROM dbo.application_permission_grants g
      WHERE g.user_id = @userId
         OR g.role_id IN (
           SELECT ur.role_id FROM dbo.user_roles ur
           INNER JOIN dbo.roles r ON r.role_id = ur.role_id AND r.is_active = 1
           WHERE ur.user_id = @userId
         );
    `);

  const apps = recordsetAt<{
    application_id: string;
    app_key: string;
    name: string;
    description: string | null;
    icon_url: string | null;
    launch_url: string;
  }>(result, 0);
  const scopeRows = recordsetAt<{
    application_id: string;
    permission_scope: AppScope;
  }>(result, 1);

  const scopesByApp = new Map<string, Set<AppScope>>();
  for (const row of scopeRows) {
    let set = scopesByApp.get(row.application_id);
    if (!set) {
      set = new Set();
      scopesByApp.set(row.application_id, set);
    }
    set.add(row.permission_scope);
  }

  return apps.map((app) => ({
    id: app.application_id,
    appKey: app.app_key,
    name: app.name,
    description: app.description,
    iconUrl: app.icon_url,
    launchUrl: app.launch_url,
    scopes: APP_SCOPES.filter((s) => scopesByApp.get(app.application_id)?.has(s)),
  }));
}

export async function userHasDashboardAccess(
  userId: string,
  applicationId: string
): Promise<boolean> {
  const apps = await listApplicationsForUser(userId);
  return apps.some((a) => a.id === applicationId);
}

export async function appKeyExists(appKey: string, excludeId?: string): Promise<boolean> {
  const pool = await getPool();
  const request = pool.request().input("appKey", sql.NVarChar(100), appKey);
  let query = "SELECT COUNT(*) AS cnt FROM dbo.applications WHERE app_key = @appKey";
  if (excludeId) {
    query += " AND application_id <> @excludeId";
    request.input("excludeId", sql.UniqueIdentifier, excludeId);
  }
  const result = await request.query(query);
  return (result.recordset[0] as { cnt: number }).cnt > 0;
}

async function resolveRoleIds(
  transaction: sql.Transaction,
  roleCodes: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (roleCodes.length === 0) return map;
  const request = transaction.request();
  const params = roleCodes.map((_, i) => `@code${i}`).join(", ");
  roleCodes.forEach((code, i) => request.input(`code${i}`, sql.NVarChar(100), code));
  const result = await request.query(
    `SELECT role_id, code FROM dbo.roles WHERE code IN (${params})`
  );
  for (const row of result.recordset as Array<{ role_id: string; code: string }>) {
    map.set(row.code, row.role_id);
  }
  return map;
}

async function replaceRoleAccess(
  transaction: sql.Transaction,
  applicationId: string,
  roleCodes: string[],
  actorUserId: string
): Promise<void> {
  await transaction
    .request()
    .input("applicationId", sql.UniqueIdentifier, applicationId)
    .query("DELETE FROM dbo.application_role_access WHERE application_id = @applicationId");

  const roleMap = await resolveRoleIds(transaction, roleCodes);
  for (const code of roleCodes) {
    const roleId = roleMap.get(code);
    if (!roleId) continue;
    await transaction
      .request()
      .input("applicationId", sql.UniqueIdentifier, applicationId)
      .input("roleId", sql.UniqueIdentifier, roleId)
      .input("createdBy", sql.UniqueIdentifier, actorUserId)
      .query(`
        INSERT INTO dbo.application_role_access (application_id, role_id, created_by, created_at)
        VALUES (@applicationId, @roleId, @createdBy, SYSUTCDATETIME())
      `);
  }
}

async function replaceUserAccess(
  transaction: sql.Transaction,
  applicationId: string,
  userIds: string[],
  actorUserId: string
): Promise<void> {
  await transaction
    .request()
    .input("applicationId", sql.UniqueIdentifier, applicationId)
    .query("DELETE FROM dbo.application_user_access WHERE application_id = @applicationId");

  for (const userId of userIds) {
    await transaction
      .request()
      .input("applicationId", sql.UniqueIdentifier, applicationId)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("createdBy", sql.UniqueIdentifier, actorUserId)
      .query(`
        INSERT INTO dbo.application_user_access (application_id, user_id, created_by, created_at)
        VALUES (@applicationId, @userId, @createdBy, SYSUTCDATETIME())
      `);
  }
}

async function replaceScopeGrants(
  transaction: sql.Transaction,
  applicationId: string,
  permissions: Record<AppScope, { roleCodes: string[]; userIds: string[] }>,
  actorUserId: string
): Promise<void> {
  await transaction
    .request()
    .input("applicationId", sql.UniqueIdentifier, applicationId)
    .query(
      "DELETE FROM dbo.application_permission_grants WHERE application_id = @applicationId"
    );

  const allRoleCodes = Array.from(
    new Set(APP_SCOPES.flatMap((scope) => permissions[scope].roleCodes))
  );
  const roleMap = await resolveRoleIds(transaction, allRoleCodes);

  for (const scope of APP_SCOPES) {
    const assignment = permissions[scope];
    for (const code of Array.from(new Set(assignment.roleCodes))) {
      const roleId = roleMap.get(code);
      if (!roleId) continue;
      await transaction
        .request()
        .input("applicationId", sql.UniqueIdentifier, applicationId)
        .input("scope", sql.NVarChar(20), scope)
        .input("roleId", sql.UniqueIdentifier, roleId)
        .input("createdBy", sql.UniqueIdentifier, actorUserId)
        .query(`
          INSERT INTO dbo.application_permission_grants
            (application_id, permission_scope, role_id, created_by, created_at)
          VALUES (@applicationId, @scope, @roleId, @createdBy, SYSUTCDATETIME())
        `);
    }
    for (const userId of Array.from(new Set(assignment.userIds))) {
      await transaction
        .request()
        .input("applicationId", sql.UniqueIdentifier, applicationId)
        .input("scope", sql.NVarChar(20), scope)
        .input("userId", sql.UniqueIdentifier, userId)
        .input("createdBy", sql.UniqueIdentifier, actorUserId)
        .query(`
          INSERT INTO dbo.application_permission_grants
            (application_id, permission_scope, user_id, created_by, created_at)
          VALUES (@applicationId, @scope, @userId, @createdBy, SYSUTCDATETIME())
        `);
    }
  }
}

export async function createApplication(entry: {
  appKey: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  launchUrl: string;
  isActive: boolean;
  accessRoleCodes: string[];
  accessUserIds: string[];
  permissions: Record<AppScope, { roleCodes: string[]; userIds: string[] }> | null;
  actorUserId: string;
}): Promise<string> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const insertResult = await transaction
      .request()
      .input("appKey", sql.NVarChar(100), entry.appKey)
      .input("name", sql.NVarChar(150), entry.name)
      .input("description", sql.NVarChar(1000), entry.description)
      .input("iconUrl", sql.NVarChar(1000), entry.iconUrl)
      .input("launchUrl", sql.NVarChar(1000), entry.launchUrl)
      .input("isActive", sql.Bit, entry.isActive)
      .input("createdBy", sql.UniqueIdentifier, entry.actorUserId)
      .query(`
        INSERT INTO dbo.applications
          (app_key, name, description, icon_url, launch_url, is_active, created_by, updated_by, created_at, updated_at)
        OUTPUT INSERTED.application_id
        VALUES (@appKey, @name, @description, @iconUrl, @launchUrl, @isActive, @createdBy, @createdBy, SYSUTCDATETIME(), SYSUTCDATETIME())
      `);
    const applicationId = (insertResult.recordset[0] as { application_id: string })
      .application_id;

    await replaceRoleAccess(transaction, applicationId, entry.accessRoleCodes, entry.actorUserId);
    await replaceUserAccess(transaction, applicationId, entry.accessUserIds, entry.actorUserId);
    if (entry.permissions) {
      await replaceScopeGrants(transaction, applicationId, entry.permissions, entry.actorUserId);
    }

    await transaction.commit();
    return applicationId;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function updateApplication(entry: {
  id: string;
  name?: string;
  description?: string | null;
  iconUrl?: string | null;
  launchUrl?: string;
  isActive?: boolean;
  actorUserId: string;
}): Promise<void> {
  const pool = await getPool();
  const sets: string[] = ["updated_at = SYSUTCDATETIME()", "updated_by = @actorUserId"];
  const request = pool
    .request()
    .input("id", sql.UniqueIdentifier, entry.id)
    .input("actorUserId", sql.UniqueIdentifier, entry.actorUserId);

  if (entry.name !== undefined) {
    sets.push("name = @name");
    request.input("name", sql.NVarChar(150), entry.name);
  }
  if (entry.description !== undefined) {
    sets.push("description = @description");
    request.input("description", sql.NVarChar(1000), entry.description);
  }
  if (entry.iconUrl !== undefined) {
    sets.push("icon_url = @iconUrl");
    request.input("iconUrl", sql.NVarChar(1000), entry.iconUrl);
  }
  if (entry.launchUrl !== undefined) {
    sets.push("launch_url = @launchUrl");
    request.input("launchUrl", sql.NVarChar(1000), entry.launchUrl);
  }
  if (entry.isActive !== undefined) {
    sets.push("is_active = @isActive");
    request.input("isActive", sql.Bit, entry.isActive);
  }

  await request.query(
    `UPDATE dbo.applications SET ${sets.join(", ")} WHERE application_id = @id`
  );
}

export async function setRoleAccess(
  applicationId: string,
  roleCodes: string[],
  actorUserId: string
): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await replaceRoleAccess(transaction, applicationId, roleCodes, actorUserId);
    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function setUserAccess(
  applicationId: string,
  userIds: string[],
  actorUserId: string
): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await replaceUserAccess(transaction, applicationId, userIds, actorUserId);
    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function setScopeGrants(
  applicationId: string,
  permissions: Record<AppScope, { roleCodes: string[]; userIds: string[] }>,
  actorUserId: string
): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await replaceScopeGrants(transaction, applicationId, permissions, actorUserId);
    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function setOverrides(
  applicationId: string,
  overrides: Array<{ userId: string; accessType: "allow" | "deny"; reason: string | null }>,
  actorUserId: string
): Promise<void> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await transaction
      .request()
      .input("applicationId", sql.UniqueIdentifier, applicationId)
      .query(
        "DELETE FROM dbo.user_application_overrides WHERE application_id = @applicationId"
      );

    for (const override of overrides) {
      await transaction
        .request()
        .input("applicationId", sql.UniqueIdentifier, applicationId)
        .input("userId", sql.UniqueIdentifier, override.userId)
        .input("accessType", sql.NVarChar(20), override.accessType)
        .input("reason", sql.NVarChar(1000), override.reason)
        .input("createdBy", sql.UniqueIdentifier, actorUserId)
        .query(`
          INSERT INTO dbo.user_application_overrides
            (user_id, application_id, access_type, reason, created_by, created_at)
          VALUES (@userId, @applicationId, @accessType, @reason, @createdBy, SYSUTCDATETIME())
        `);
    }

    await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

export async function recordLaunch(userId: string, applicationId: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("applicationId", sql.UniqueIdentifier, applicationId)
    .query(`
      UPDATE dbo.users
      SET last_application_id = @applicationId, updated_at = SYSUTCDATETIME()
      WHERE user_id = @userId
    `);
}
