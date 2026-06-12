import assert from "node:assert/strict";
import { test } from "node:test";
import {
  APP_NAVBAR_BREAKPOINT,
  APP_NAVBAR_WIDTH,
  LOGIN_CARD_MAX_WIDTH,
} from "./responsiveLayout";

test("app shell uses a tablet-safe navbar breakpoint", () => {
  assert.equal(APP_NAVBAR_BREAKPOINT, "md");
  assert.equal(APP_NAVBAR_WIDTH, 272);
});

test("login card keeps the title and form in one focused container", () => {
  assert.equal(LOGIN_CARD_MAX_WIDTH, 440);
});
