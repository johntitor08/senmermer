import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldClearSessionAfterRefreshError } from "./sessionErrors";

test("shouldClearSessionAfterRefreshError keeps the refresh token on network failures", () => {
  const error = { code: "NETWORK_ERROR", statusCode: 0 };

  assert.equal(shouldClearSessionAfterRefreshError(error), false);
});

test("shouldClearSessionAfterRefreshError clears the session on auth failures", () => {
  const error = { code: "AUTH_REFRESH_TOKEN_INVALID", statusCode: 401 };

  assert.equal(shouldClearSessionAfterRefreshError(error), true);
});
