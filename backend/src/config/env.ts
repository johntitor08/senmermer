import { z } from "zod";
import path from "node:path";
import fs from "node:fs";

/**
 * .env dosyasını harici bağımlılık olmadan yükler.
 * Mevcut process.env değerlerini ezmez.
 */
function loadDotEnv(): void {
  const envPath = path.resolve(__dirname, "../../.env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

const booleanString = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.enum(["true", "false", "1", "0", "yes", "no"]))
  .transform((v) => v === "true" || v === "1" || v === "yes");

const intString = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);

const envSchema = z.object({
  SQL_SERVER: z.string().min(1, "SQL_SERVER zorunludur"),
  SQL_PORT: intString(1, 65535).default(1433),
  SQL_DATABASE: z.string().min(1).default("SenMermerPlatformDB"),
  SQL_USER: z.string().min(1, "SQL_USER zorunludur"),
  SQL_PASSWORD: z.string().min(1, "SQL_PASSWORD zorunludur"),
  SQL_ENCRYPT: booleanString.default("false"),
  SQL_TRUST_SERVER_CERTIFICATE: booleanString.default("true"),
  SQL_CONNECTION_TIMEOUT_MS: intString(1000, 600000).default(30000),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET en az 32 karakter olmalıdır"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET en az 32 karakter olmalıdır"),
  ACCESS_TOKEN_TTL_SECONDS: intString(60, 86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: intString(1, 365).default(7),

  API_PORT: intString(1, 65535).default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  BCRYPT_ROUNDS: intString(8, 16).default(12),

  RATE_LIMIT_WINDOW_MS: intString(1000, 3600000).default(60000),
  RATE_LIMIT_MAX: intString(1, 100000).default(300),

  ACCOUNT_LOCK_MAX_ATTEMPTS: intString(1, 100).default(5),
  ACCOUNT_LOCK_MINUTES: intString(1, 1440).default(15),

  CORS_ORIGINS: z.string().default("http://localhost:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:4173"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Hata mesajlarında secret değerleri yer almaz, yalnız alan adları yazılır.
  const issues = parsed.error.issues
    .map((i) => `${i.path.join(".")}: ${i.message}`)
    .join("; ");
  // eslint-disable-next-line no-console
  console.error(`[env] Geçersiz veya eksik environment değişkenleri: ${issues}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
