import crypto from "node:crypto";

/**
 * Refresh token ve reset token gibi değerlerin DB'de saklanan hash karşılığı.
 * Düz metin token asla DB'ye yazılmaz.
 */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
