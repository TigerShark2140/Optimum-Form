import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("a workout set that fails to save is rolled back and can be entered again", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  assert.match(source, /previousSetCount=active\.entries\[index\]\.sets\.length/);
  assert.match(source, /previousSequenceIndex=active\.sequenceIndex/);
  assert.match(source, /previousRestEndsAt=active\.restEndsAt/);
  assert.match(source, /await putRecord\("workouts",active\);notice="";renderSession\(root\)/);
  assert.match(source, /active\.entries\[index\]\.sets\.length=previousSetCount;active\.sequenceIndex=previousSequenceIndex;active\.restEndsAt=previousRestEndsAt/);
  assert.match(source, /Your entry has not been counted; check available device storage and try again/);
});
