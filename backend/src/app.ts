import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./config/env";
import { apiRouter } from "./routes";
import { requestContext } from "./shared/middleware/requestContext";
import { apiRateLimiter } from "./shared/middleware/rateLimit";
import { notFound } from "./shared/middleware/notFound";
import { errorHandler } from "./shared/middleware/errorHandler";
import { logger } from "./shared/logger/logger";

export function createApp(): express.Express {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // 1. Helmet
  app.use(helmet());

  // 2. CORS (environment üzerinden yönetilir)
  const allowedOrigins = env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("CORS izni yok."));
        }
      },
      credentials: false,
    })
  );

  // 3. JSON body parser
  app.use(express.json({ limit: "1mb" }));

  // 4. Request context / request id
  app.use(requestContext);

  // 5. Logger middleware
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      logger.info(
        {
          requestId: req.requestId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
          userId: req.currentUser?.userId,
        },
        "request"
      );
    });
    next();
  });

  // 6. Rate limiting
  app.use(apiRateLimiter);

  // 7. /api router
  app.use("/api", apiRouter);

  // 8. 404
  app.use(notFound);

  // 9. Merkezi error handler
  app.use(errorHandler);

  return app;
}
