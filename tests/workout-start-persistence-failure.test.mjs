import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("workout start handles local-storage failure without leaving a phantom active session or wake lock", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  const startIndex = source.indexOf("async function startWorkout(");
  const endIndex = source.indexOf("\nfunction optionalPhaseMarkup", startIndex);
  const start = source.slice(startIndex, endIndex);
  assert.match(start, /try\s*\{\s*await putRecord\("workouts",active\);\s*renderSession\(root\);\s*\}\s*catch\(error\)/);
  assert.match(start, /active=null;\s*void allowScreenToSleep\(\);/);
  assert.match(start, /Could not start the workout because it could not be saved/);
  assert.match(start, /await renderWorkout\(root\)/);
});
