import assert from "node:assert/strict";
import { test } from "node:test";
import { getOrCreateDeviceId } from "./deviceId";

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

test("getOrCreateDeviceId returns the same id for the same browser profile", () => {
  const localStorage = storage();
  const first = getOrCreateDeviceId(localStorage);
  const second = getOrCreateDeviceId(localStorage);

  assert.equal(second, first);
  assert.match(first, /^browser-/);
});
