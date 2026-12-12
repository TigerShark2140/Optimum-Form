import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("layout widget headers promote only one Start action", async () => {
  const source = await readFile(new URL("../src/modules/layout.js", import.meta.url), "utf8");
  assert.match(source, /const startActions\s*=\s*\[[^\]]*querySelectorAll\([\s\S]*?\)\]\.filter\(/);
  assert.match(source, /if\s*\(startActions\.length\s*===\s*1\)\s*\{\s*actions\.append\(startActions\[0\]\);\s*header\.append\(actions\);/);
  assert.doesNotMatch(source, /if\s*\(actions\.childElementCount\)\s*header\.append\(actions\)/);
});
