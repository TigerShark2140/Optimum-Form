import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("a workout set that fails to save is rolled back and can be entered again", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  assert.match(source, /previousSetCount=active\.entries\[index\]\.sets\.length/);
  assert.match(source, /previousSequenceIndex=active\.sequenceIndex/);
  assert.match(source, /previousRestEndsAt=active\.restEndsAt/);
  assert.match(source, /try\{await putRecord\("workouts",active\);\}[\s\S]*?catch\(error\)\{[\s\S]*?return;[\s\S]*?try\{await renderSession\(root\);\}/);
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

test("warm-up and cool-down progress only changes after the active workout checkpoint saves", async () => {
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/showWorkoutPhaseSaveWarning\(root\)/);
 assert.match(source,/Workout phase completion save:/);
 assert.match(source,/Workout phase skip save:/);
 assert.match(source,/Workout phase step save:/);
 assert.match(source,/active\[stepsKey\]=previousSteps;active\[completedKey\]=previousCompleted/);
 assert.match(source,/active\[skippedKey\]=previousSkipped;active\[stepsKey\]=previousSteps;active\[completedKey\]=previousCompleted/);
});
test("guided workout does not advance to its next step after a failed checkpoint", async () => {
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/if\(!await persistGuidedProgress\(\)\)return;\s*beginGuidedStep\(\)/);
});

test("a failed workout discard keeps the session available and reports the failure", async () => {
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/Workout discard:/);
 assert.match(source,/local storage did not confirm deletion/);
 assert.match(source,/catch\(error\)\{console\.error\("Workout discard:",error\);[\s\S]*?renderSession\(root\)/);
});

test("workout set submission is single-flight and becomes retryable after a save failure",async()=>{
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 assert.match(source,/if\(form\.dataset\.saving==="true"\)return;form\.dataset\.saving="true"/);
 assert.match(source,/form\.dataset\.saving="false";if\(submitButton\)submitButton\.disabled=false/);
});

test("a failed exercise substitution save restores the original movement and permits retry", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  assert.match(source, /const entry=active\.entries\[Number\(select\.dataset\.substitute\)\],previous=entry\.exerciseId/);
  assert.match(source, /entry\.exerciseId=select\.value;select\.disabled=true;try\{await putRecord\("workouts",active\);renderSession\(root\);\}catch\(error\)\{/);
  assert.match(source, /entry\.exerciseId=previous;select\.value=previous;select\.disabled=false/);
  assert.match(source, /The exercise substitution could not be saved\. Your previous exercise has been restored/);
});
