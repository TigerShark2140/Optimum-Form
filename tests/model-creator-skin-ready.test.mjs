import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Model Creator waits for the active articulated skin before splitting components", () => {
  const start = main.indexOf("async function buildModelCreatorComponents()");
  const end = main.indexOf("function clearModelCreatorComponents", start);
  assert.ok(start >= 0 && end > start);
  const build = main.slice(start, end);
  assert.match(build, /await loadMaleSkin\(\)/);
  assert.match(build, /await loadFemaleModel\(\)/);
  assert.match(build, /validateModelCreatorSkinCompatibility\(\)/);
});
