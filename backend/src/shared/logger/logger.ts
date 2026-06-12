import pino from "pino";

/**
 * Merkezi logger. Hassas alanlar otomatik redact edilir.
 */
export const logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: [
      "password",
      "*.password",
      "*.currentPassword",
      "*.newPassword",
      "*.initialPassword",
      "*.refreshToken",
      "*.accessToken",
      "*.token",
      "*.passwordHash",
      "req.headers.authorization",
      "SQL_PASSWORD",
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
    ],
    censor: "[REDACTED]",
  },
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
});
