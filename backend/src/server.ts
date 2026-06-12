import { createApp } from "./app";
import { env } from "./config/env";
import { closePool, testConnection } from "./config/database";
import { logger } from "./shared/logger/logger";

async function main(): Promise<void> {
  try {
    await testConnection();
    logger.info("SQL Server bağlantısı doğrulandı.");
  } catch {
    logger.error("SQL Server bağlantısı kurulamadı. Sunucu başlatılmıyor.");
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.API_PORT, () => {
    logger.info({ port: env.API_PORT }, "Sen Mermer Platform API başlatıldı.");
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, "Kapanış sinyali alındı, sunucu durduruluyor.");
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
    // Zorla kapanış için güvenlik zamanlayıcısı
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void main();
