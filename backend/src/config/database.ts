import sql from "mssql";
import { env } from "./env";
import { logger } from "../shared/logger/logger";

let pool: sql.ConnectionPool | null = null;
let connecting: Promise<sql.ConnectionPool> | null = null;

export function buildSqlConfig(database?: string): sql.config {
  return {
    server: env.SQL_SERVER,
    port: env.SQL_PORT,
    database: database ?? env.SQL_DATABASE,
    user: env.SQL_USER,
    password: env.SQL_PASSWORD,
    connectionTimeout: env.SQL_CONNECTION_TIMEOUT_MS,
    requestTimeout: env.SQL_CONNECTION_TIMEOUT_MS,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
    options: {
      encrypt: env.SQL_ENCRYPT,
      trustServerCertificate: env.SQL_TRUST_SERVER_CERTIFICATE,
      enableArithAbort: true,
    },
  };
}

/**
 * Singleton connection pool. Tekrarlanan çağrılar aynı poolu döndürür.
 */
export async function getPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;
  if (connecting) return connecting;

  connecting = new sql.ConnectionPool(buildSqlConfig())
    .connect()
    .then((p) => {
      pool = p;
      connecting = null;
      p.on("error", (err) => {
        logger.error({ err: { message: err.message, code: (err as { code?: string }).code } }, "SQL pool error");
      });
      return p;
    })
    .catch((err: Error) => {
      connecting = null;
      // SQL parolası asla loglanmaz, yalnız mesaj loglanır.
      logger.error({ err: { message: err.message } }, "SQL Server bağlantısı kurulamadı");
      throw err;
    });

  return connecting;
}

export async function testConnection(): Promise<void> {
  const p = await getPool();
  await p.request().query("SELECT 1 AS ok");
}

export async function closePool(): Promise<void> {
  if (pool) {
    const p = pool;
    pool = null;
    await p.close();
  }
}

export { sql };
