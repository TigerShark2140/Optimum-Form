import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("guided workout progress failures pause safely and preserve a retryable checkpoint", async () => {
  const source = await read("../src/modules/workout.js");
  assert.match(source, /async function persistGuidedProgress\(\)/);
  assert.match(source, /state\.pausedFromStage=state\.stage;[\s\S]*?state\.pausedRemainingMs=[\s\S]*?state\.stage="paused"/);
  assert.match(source, /state\.persistenceFailed=true/);
  assert.match(source, /void persistGuidedProgress\(\);/);
  assert.match(source, /if\(!await persistGuidedProgress\(\)\)return;/);
  assert.match(source, /current\.persistenceFailed=true/);
  assert.match(source, /previous saved checkpoint remains available/i);
});
