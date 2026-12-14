import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("nutrition target inputs reject negative and non-finite values before saving", async () => {
  const source = await readFile(new URL("../src/modules/nutrition.js", import.meta.url), "utf8");
  assert.match(source, /if\(!Number\.isFinite\(value\)\|\|value<0\)\{/);
  assert.match(source, /Targets must be valid non-negative numbers/);
  assert.match(source, /values\[key\]=null;continue/);
});
