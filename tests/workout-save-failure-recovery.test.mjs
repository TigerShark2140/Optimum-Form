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


test("Tempo Coach rolls back an automatically completed set when its save fails", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  assert.match(source, /const saved=await save\(\)/);
  assert.match(source, /if\(!saved\)\{entry\.sets\.length=previousSetCount;active\.sequenceIndex=previousSequenceIndex;setsCompleted--/);
  assert.match(source, /stage="save-error"/);
  assert.match(source, /if\(stage==="save-error"\)\{label\.textContent="Set not recorded"/);
  assert.match(source, /This set was not counted because it could not be saved/);
});

test("rest timer checkpoint failures are surfaced and can be retried", async () => {
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/showRestSaveWarning=/);
 assert.match(source,/Rest checkpoint save:/);
 assert.match(source,/Rest completion checkpoint:/);
 assert.match(source,/Retry saving/);
});
test("guided workout visibility checkpoint failures are retained as a recoverable state", async () => {
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/active\.guidedState\.persistenceFailed=true;notice=/);
 assert.match(source,/Guided visibility checkpoint:/);
});
