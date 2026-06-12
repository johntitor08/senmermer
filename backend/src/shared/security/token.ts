import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { AppError } from "../errors/AppError";
import { ErrorCodes } from "../errors/errorCodes";

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  username: string;
  email: string | null;
  roles: string[];
  permissions: string[];
  iat?: number;
  exp?: number;
}

export function signAccessToken(claims: Omit<AccessTokenClaims, "iat" | "exp">): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (typeof decoded === "string") {
      throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_TOKEN, "Geçersiz token.");
    }
    return decoded as AccessTokenClaims;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw AppError.unauthorized(ErrorCodes.AUTH_INVALID_TOKEN, "Geçersiz veya süresi dolmuş token.");
  }
}
