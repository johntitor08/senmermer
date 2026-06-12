/**
 * İlk admin kullanıcı oluşturma scripti.
 *
 *   npm run admin:create --workspace backend
 *
 * Bilgiler environment veya CLI argümanları üzerinden alınır:
 *   ADMIN_USERNAME, ADMIN_DISPLAY_NAME, ADMIN_EMAIL, ADMIN_INITIAL_PASSWORD
 *   veya: --username=admin --password=... --email=... --display-name=...
 *
 * Parola loglanmaz; bcrypt ile hashlenir. Kullanıcı varsa duplicate oluşturulmaz.
 */
import crypto from "node:crypto";
import sql from "mssql";
import { buildSqlConfig } from "../config/database";
import { env } from "../config/env";
import { hashPassword } from "../shared/security/password";
import { SYSTEM_ROLE_PLATFORM_ADMIN } from "../modules/rbac/permission.types";

function log(message: string): void {
  // eslint-disable-next-line no-console
  console.log(`[admin:create] ${message}`);
}

function fail(message: string, err?: unknown): never {
  // eslint-disable-next-line no-console
  console.error(`[admin:create] HATA: ${message}`);
  if (err instanceof Error) {
    // eslint-disable-next-line no-console
    console.error(`[admin:create] Detay: ${err.message}`);
  }
  process.exit(1);
}

function cliArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

async function main(): Promise<void> {
  const username = cliArg("username") ?? process.env.ADMIN_USERNAME ?? "admin";
  const displayName =
    cliArg("display-name") ?? process.env.ADMIN_DISPLAY_NAME ?? "Platform Yöneticisi";
  const email = cliArg("email") ?? process.env.ADMIN_EMAIL ?? "admin@senmermer.local";
  let password = cliArg("password") ?? process.env.ADMIN_INITIAL_PASSWORD;

  let generatedPassword = false;
  if (!password) {
    // Parola verilmediyse güçlü bir parola üretilir ve yalnız bir kez ekrana yazılır.
    password = crypto.randomBytes(12).toString("base64url");
    generatedPassword = true;
  }
  if (password.length < 8) {
    fail("Admin parolası en az 8 karakter olmalıdır.");
  }

  let pool: sql.ConnectionPool | null = null;
  try {
    pool = await new sql.ConnectionPool(buildSqlConfig()).connect();

    const roleResult = await pool
      .request()
      .input("code", sql.NVarChar(100), SYSTEM_ROLE_PLATFORM_ADMIN)
      .query("SELECT role_id FROM dbo.roles WHERE code = @code");
    const roleRow = roleResult.recordset[0] as { role_id: string } | undefined;
    if (!roleRow) {
      fail(
        `${SYSTEM_ROLE_PLATFORM_ADMIN} rolü bulunamadı. Önce 'npm run db:bootstrap' çalıştırın.`
      );
    }

    const existingResult = await pool
      .request()
      .input("username", sql.NVarChar(60), username)
      .query("SELECT user_id FROM dbo.users WHERE username = @username");
    const existing = existingResult.recordset[0] as { user_id: string } | undefined;

    const passwordHash = await hashPassword(password);

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      let userId: string;
      if (existing) {
        userId = existing.user_id;
        log(`Kullanıcı zaten mevcut: ${username}. Duplicate oluşturulmadı.`);
        // Kontrollü güncelleme: hesap aktif ve kilitsiz hale getirilir, parola değiştirilmez.
        await transaction
          .request()
          .input("userId", sql.UniqueIdentifier, userId)
          .query(`
            UPDATE dbo.users
            SET status = N'active', locked_until_at = NULL, failed_login_attempts = 0,
                updated_at = SYSUTCDATETIME()
            WHERE user_id = @userId
          `);
      } else {
        const insertResult = await transaction
          .request()
          .input("username", sql.NVarChar(60), username)
          .input("displayName", sql.NVarChar(150), displayName)
          .input("email", sql.NVarChar(255), email)
          .input("passwordHash", sql.NVarChar(255), passwordHash)
          .query(`
            INSERT INTO dbo.users
              (username, display_name, email, password_hash, status, created_at, updated_at)
            OUTPUT INSERTED.user_id
            VALUES (@username, @displayName, @email, @passwordHash, N'active', SYSUTCDATETIME(), SYSUTCDATETIME())
          `);
        userId = (insertResult.recordset[0] as { user_id: string }).user_id;
        log(`Admin kullanıcı oluşturuldu: ${username}`);
      }

      await transaction
        .request()
        .input("userId", sql.UniqueIdentifier, userId)
        .input("roleId", sql.UniqueIdentifier, roleRow.role_id)
        .query(`
          IF NOT EXISTS (
            SELECT 1 FROM dbo.user_roles WHERE user_id = @userId AND role_id = @roleId
          )
          INSERT INTO dbo.user_roles (user_id, role_id, assigned_at)
          VALUES (@userId, @roleId, SYSUTCDATETIME())
        `);

      await transaction
        .request()
        .input("actorUserId", sql.UniqueIdentifier, userId)
        .input("entityId", sql.NVarChar(150), userId)
        .query(`
          INSERT INTO dbo.audit_logs
            (actor_user_id, action, entity_type, entity_id, outcome, details_json, created_at)
          VALUES
            (@actorUserId, N'admin.bootstrap', N'user', @entityId, N'success',
             N'{"source":"bootstrapAdmin"}', SYSUTCDATETIME())
        `);

      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }

    log(`${SYSTEM_ROLE_PLATFORM_ADMIN} rolü atandı.`);
    if (generatedPassword && !existing) {
      // Üretilen parola yalnız ekrana yazılır, hiçbir log dosyasına/DB'ye yazılmaz.
      log(`Üretilen admin parolası (güvenli bir yere kaydedin): ${password}`);
      log("UYARI: Bu parola terminal geçmişinde/CI loglarında kalabilir. İlk girişten sonra mutlaka değiştirin.");
    }
    if (!cliArg("username") && !process.env.ADMIN_USERNAME) {
      log("UYARI: Varsayılan 'admin' kullanıcı adı kullanıldı. Hedefli saldırılara karşı özel bir kullanıcı adı tercih edin.");
    }
    log(`Veritabanı: ${env.SQL_DATABASE}`);
    log("Tamamlandı.");
  } catch (err) {
    fail("Admin oluşturma sırasında hata oluştu.", err);
  } finally {
    if (pool) await pool.close();
  }
}

void main();
