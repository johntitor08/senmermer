/**
 * Veritabanı bootstrap scripti.
 *
 *   npm run db:bootstrap --workspace backend
 *
 * 1. SQL Server'a bağlanır (master).
 * 2. SenMermerPlatformDB yoksa oluşturur.
 * 3. docs/database/SenMermerPlatformDB.schema.sql dosyasını uygular (idempotent).
 * 4. Permission katalogunu ekler (idempotent).
 * 5. Sistem rollerini oluşturur (idempotent).
 */
import fs from "node:fs";
import path from "node:path";
import sql from "mssql";
import { env } from "../config/env";
import { buildSqlConfig } from "../config/database";
import { PERMISSION_CATALOG } from "../modules/rbac/permission.catalog";
import { PERMISSION_ALIASES } from "../modules/rbac/permission.aliases";
import {
  SYSTEM_ROLE_IT_TEAM,
  SYSTEM_ROLE_PLATFORM_ADMIN,
} from "../modules/rbac/permission.types";

function log(message: string): void {
  // eslint-disable-next-line no-console
  console.log(`[db:bootstrap] ${message}`);
}

function fail(message: string, err?: unknown): never {
  // eslint-disable-next-line no-console
  console.error(`[db:bootstrap] HATA: ${message}`);
  if (err instanceof Error) {
    // SQL parolası hata mesajlarında bulunmaz.
    // eslint-disable-next-line no-console
    console.error(`[db:bootstrap] Detay: ${err.message}`);
  }
  process.exit(1);
}

async function ensureDatabase(): Promise<void> {
  const masterPool = await new sql.ConnectionPool(buildSqlConfig("master")).connect();
  try {
    const result = await masterPool
      .request()
      .input("dbName", sql.NVarChar(128), env.SQL_DATABASE)
      .query("SELECT COUNT(*) AS cnt FROM sys.databases WHERE name = @dbName");
    const exists = (result.recordset[0] as { cnt: number }).cnt > 0;
    if (exists) {
      log(`Veritabanı mevcut: ${env.SQL_DATABASE}`);
      return;
    }
    // Veritabanı adı env şemasıyla doğrulanır; yine de köşeli parantezle güvenli kaçış yapılır.
    const safeName = env.SQL_DATABASE.replace(/[\[\]]/g, "");
    await masterPool.request().query(`CREATE DATABASE [${safeName}]`);
    log(`Veritabanı oluşturuldu: ${env.SQL_DATABASE}`);
  } finally {
    await masterPool.close();
  }
}

function splitSqlBatches(script: string): string[] {
  return script
    .split(/^\s*GO\s*$/gim)
    .map((batch) => batch.trim())
    .filter((batch) => batch.length > 0);
}

async function applySchema(pool: sql.ConnectionPool): Promise<void> {
  const schemaPath = path.resolve(
    __dirname,
    "../../../docs/database/SenMermerPlatformDB.schema.sql"
  );
  if (!fs.existsSync(schemaPath)) {
    fail(`Şema dosyası bulunamadı: ${schemaPath}`);
  }
  const script = fs.readFileSync(schemaPath, "utf8");
  const batches = splitSqlBatches(script);
  log(`Şema uygulanıyor (${batches.length} batch)...`);
  for (const batch of batches) {
    await pool.request().batch(batch);
  }
  log("Şema uygulandı.");
}

async function seedPermissions(pool: sql.ConnectionPool): Promise<void> {
  let inserted = 0;
  for (const permission of PERMISSION_CATALOG) {
    const result = await pool
      .request()
      .input("code", sql.NVarChar(150), permission.code)
      .input("resource", sql.NVarChar(100), permission.resource)
      .input("action", sql.NVarChar(100), permission.action)
      .input("description", sql.NVarChar(1000), permission.description)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.permissions WHERE code = @code)
        BEGIN
          INSERT INTO dbo.permissions (code, resource, action, description, created_at)
          VALUES (@code, @resource, @action, @description, SYSUTCDATETIME());
          SELECT 1 AS inserted;
        END
        ELSE SELECT 0 AS inserted;
      `);
    inserted += (result.recordset[0] as { inserted: number }).inserted;
  }
  log(`Permission katalogu hazır (${inserted} yeni, ${PERMISSION_CATALOG.length} toplam).`);
}

async function ensureRole(
  pool: sql.ConnectionPool,
  entry: { code: string; name: string; description: string; isSystem: boolean }
): Promise<string> {
  const result = await pool
    .request()
    .input("code", sql.NVarChar(100), entry.code)
    .input("name", sql.NVarChar(150), entry.name)
    .input("description", sql.NVarChar(1000), entry.description)
    .input("isSystem", sql.Bit, entry.isSystem)
    .query(`
      IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = @code)
      BEGIN
        INSERT INTO dbo.roles (code, name, description, is_system, is_active, created_at, updated_at)
        VALUES (@code, @name, @description, @isSystem, 1, SYSUTCDATETIME(), SYSUTCDATETIME());
      END
      SELECT role_id FROM dbo.roles WHERE code = @code;
    `);
  return (result.recordset[0] as { role_id: string }).role_id;
}

async function assignPermissionsToRole(
  pool: sql.ConnectionPool,
  roleId: string,
  permissionCodes: string[]
): Promise<void> {
  for (const code of permissionCodes) {
    await pool
      .request()
      .input("roleId", sql.UniqueIdentifier, roleId)
      .input("code", sql.NVarChar(150), code)
      .query(`
        INSERT INTO dbo.role_permissions (role_id, permission_id, created_at)
        SELECT @roleId, p.permission_id, SYSUTCDATETIME()
        FROM dbo.permissions p
        WHERE p.code = @code
          AND NOT EXISTS (
            SELECT 1 FROM dbo.role_permissions rp
            WHERE rp.role_id = @roleId AND rp.permission_id = p.permission_id
          );
      `);
  }
}

async function seedSystemRoles(pool: sql.ConnectionPool): Promise<void> {
  // PlatformYoneticisi: tüm platform permissionları
  const adminRoleId = await ensureRole(pool, {
    code: SYSTEM_ROLE_PLATFORM_ADMIN,
    name: "Platform Yöneticisi",
    description: "Bütün platform yetkilerine sahip sistem rolü.",
    isSystem: true,
  });
  await assignPermissionsToRole(
    pool,
    adminRoleId,
    PERMISSION_CATALOG.map((p) => p.code)
  );
  log(`Sistem rolü hazır: ${SYSTEM_ROLE_PLATFORM_ADMIN}`);

  // ITEkibi: yönetim alanları + audit okuma
  const itPermissions = Array.from(
    new Set([
      "dashboard.read",
      ...(PERMISSION_ALIASES["users.manage"] ?? []),
      ...(PERMISSION_ALIASES["departments.manage"] ?? []),
      ...(PERMISSION_ALIASES["roles.manage"] ?? []),
      ...(PERMISSION_ALIASES["applications.manage"] ?? []),
      ...(PERMISSION_ALIASES["notifications.manage"] ?? []),
      ...(PERMISSION_ALIASES["sessions.manage"] ?? []),
      "audit.read",
    ])
  );
  const itRoleId = await ensureRole(pool, {
    code: SYSTEM_ROLE_IT_TEAM,
    name: "IT Ekibi",
    description:
      "Kullanıcı, departman, rol, uygulama, bildirim ve session yönetimi yapan sistem rolü.",
    isSystem: true,
  });
  await assignPermissionsToRole(pool, itRoleId, itPermissions);
  log(`Sistem rolü hazır: ${SYSTEM_ROLE_IT_TEAM}`);
}

async function main(): Promise<void> {
  log(`SQL Server: ${env.SQL_SERVER}:${env.SQL_PORT}`);

  try {
    await ensureDatabase();
  } catch (err) {
    fail("Veritabanı oluşturulamadı veya SQL Server'a bağlanılamadı.", err);
  }

  let pool: sql.ConnectionPool | null = null;
  try {
    pool = await new sql.ConnectionPool(buildSqlConfig()).connect();
    await applySchema(pool);
    await seedPermissions(pool);
    await seedSystemRoles(pool);
    log("Bootstrap başarıyla tamamlandı.");
  } catch (err) {
    fail("Bootstrap sırasında hata oluştu. Migration tamamlanamadı.", err);
  } finally {
    if (pool) await pool.close();
  }
}

void main();
