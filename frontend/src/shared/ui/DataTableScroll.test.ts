import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DATA_TABLE_ACTIONS_CELL_CLASS,
  DATA_TABLE_CELL_MIN_WIDTH,
  DATA_TABLE_PRIMARY_CELL_CLASS,
  DATA_TABLE_PRIMARY_CELL_MIN_WIDTH,
  getDataTableScrollClassName,
  shouldActivateTableDrag,
} from "./DataTableScroll";

test("DataTableScroll uses a readable minimum cell width", () => {
  assert.equal(DATA_TABLE_CELL_MIN_WIDTH, 160);
});

test("DataTableScroll exposes a wider primary cell", () => {
  assert.equal(DATA_TABLE_PRIMARY_CELL_MIN_WIDTH, 280);
  assert.equal(DATA_TABLE_PRIMARY_CELL_CLASS, "data-table-primary-cell");
});

test("getDataTableScrollClassName switches cursor state while dragging", () => {
  assert.equal(getDataTableScrollClassName(false), "data-table-scroll");
  assert.equal(
    getDataTableScrollClassName(true),
    "data-table-scroll data-table-scroll--dragging"
  );
});

test("shouldActivateTableDrag waits for intentional pointer movement", () => {
  assert.equal(shouldActivateTableDrag(3, 2), false);
  assert.equal(shouldActivateTableDrag(5, 0), true);
});

test("DataTableScroll exposes an explicit class for action columns", () => {
  assert.equal(DATA_TABLE_ACTIONS_CELL_CLASS, "data-table-actions-cell");
});
