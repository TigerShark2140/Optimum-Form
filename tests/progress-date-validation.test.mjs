import test from "node:test";
import assert from "node:assert/strict";
import { parseProgressDate } from "../src/modules/progress.js";

test("valid calendar dates, including leap day, are accepted", () => {
  assert.ok(parseProgressDate("2024-02-29"));
  assert.ok(parseProgressDate("2026-12-12"));
});

test("impossible calendar dates are rejected rather than rolled into another month", () => {
  for (const value of ["2026-02-29", "2026-02-30", "2026-04-31", "2026-13-01", "2026-00-10"]) {
    assert.equal(parseProgressDate(value), null, value);
  }
});

test("timestamp values with impossible calendar date prefixes are rejected", () => {
  assert.equal(parseProgressDate("2026-02-30T12:00:00.000Z"), null);
  assert.ok(parseProgressDate("2024-02-29T12:00:00.000Z"));
});
