import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("female static model filter removes garments and hair without removing the skin surface", async () => {
  const source = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
  const match = source.match(/const excluded=\/([^\n]+)\/i;/);
  assert.ok(match, "female static-model exclusion expression must exist");
  const excluded = new RegExp(match[1], "i");

  for (const label of ["pubic hair", "pubic_hair", "underwear", "panties", "bra", "lingerie", "shorts", "scalp hair"]) {
    assert.equal(excluded.test(label), true, `must exclude ${label}`);
  }
  for (const label of ["pubic skin", "pubic region", "lower abdomen skin", "torso skin"]) {
    assert.equal(excluded.test(label), false, `must preserve ${label}`);
  }
});
