import { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";

/**
 * Her requeste benzersiz bir request id atar.
 * İstemciden gelen X-Request-Id varsa güvenli formatta kabul edilir.
 */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header("x-request-id");
  const safe = incoming && /^[A-Za-z0-9_-]{8,100}$/.test(incoming) ? incoming : undefined;
  req.requestId = safe ?? `req_${crypto.randomUUID()}`;
  res.setHeader("X-Request-Id", req.requestId);
  next();
}
