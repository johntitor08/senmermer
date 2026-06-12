import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { ErrorCodes } from "../errors/errorCodes";

export const apiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: ErrorCodes.VALIDATION_ERROR,
      message: "Çok fazla istek gönderildi. Lütfen daha sonra tekrar deneyin.",
      details: {},
    },
  },
});

/**
 * Login gibi hassas endpointler için daha sıkı limit.
 */
export const authRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: Math.max(10, Math.floor(env.RATE_LIMIT_MAX / 10)),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: ErrorCodes.VALIDATION_ERROR,
      message: "Çok fazla giriş denemesi. Lütfen daha sonra tekrar deneyin.",
      details: {},
    },
  },
});
