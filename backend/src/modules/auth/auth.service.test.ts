import assert from "node:assert/strict";
import { test } from "node:test";

function configureTestEnv(): void {
  process.env.SQL_SERVER = process.env.SQL_SERVER ?? "localhost";
  process.env.SQL_USER = process.env.SQL_USER ?? "sa";
  process.env.SQL_PASSWORD = process.env.SQL_PASSWORD ?? "Password123!";
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET ?? "test-access-secret-with-enough-length";
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET ?? "test-refresh-secret-with-enough-length";
  process.env.NODE_ENV = "test";
}

test("canReuseLoginSession allows an active session from the same browser device", async () => {
  configureTestEnv();
  const { canReuseLoginSession } = await import("./auth.service");

  assert.equal(
    canReuseLoginSession("browser-device", {
      session_id: "22222222-2222-2222-2222-222222222222",
      user_id: "11111111-1111-1111-1111-111111111111",
      device_id: "browser-device",
      ip_address: "127.0.0.1",
      user_agent: "Chrome",
      created_at: new Date(),
      last_seen_at: new Date(),
      expires_at: new Date(Date.now() + 60_000),
      revoked_at: null,
      revoke_reason: null,
    }),
    true
  );
});

test("shouldRevokeRefreshTokenReuse ignores a recently replaced refresh token", async () => {
  configureTestEnv();
  const { shouldRevokeRefreshTokenReuse } = await import("./auth.service");
  const now = new Date("2026-06-12T12:00:30.000Z");

  assert.equal(
    shouldRevokeRefreshTokenReuse(
      {
        refresh_token_id: "33333333-3333-3333-3333-333333333333",
        session_id: "22222222-2222-2222-2222-222222222222",
        token_hash: "hash",
        family_id: "44444444-4444-4444-4444-444444444444",
        replaced_by_token_id: "55555555-5555-5555-5555-555555555555",
        created_at: new Date("2026-06-12T12:00:00.000Z"),
        expires_at: new Date("2026-06-13T12:00:00.000Z"),
        revoked_at: new Date("2026-06-12T12:00:00.000Z"),
      },
      now
    ),
    false
  );
});

test("shouldRevokeRefreshTokenReuse still revokes suspicious reused tokens", async () => {
  configureTestEnv();
  const { shouldRevokeRefreshTokenReuse } = await import("./auth.service");
  const now = new Date("2026-06-12T12:02:01.000Z");

  assert.equal(
    shouldRevokeRefreshTokenReuse(
      {
        refresh_token_id: "33333333-3333-3333-3333-333333333333",
        session_id: "22222222-2222-2222-2222-222222222222",
        token_hash: "hash",
        family_id: "44444444-4444-4444-4444-444444444444",
        replaced_by_token_id: "55555555-5555-5555-5555-555555555555",
        created_at: new Date("2026-06-12T12:00:00.000Z"),
        expires_at: new Date("2026-06-13T12:00:00.000Z"),
        revoked_at: new Date("2026-06-12T12:00:00.000Z"),
      },
      now
    ),
    true
  );
});
