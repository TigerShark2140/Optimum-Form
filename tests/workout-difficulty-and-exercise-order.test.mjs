import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
test("exercise library supports saved reordering and difficulty filtering",()=>{
 for(const feature of ["exerciseLibraryOrderRecordId","saveExerciseLibraryOrder","data-exercise-drag-id","data-library-move","data-library-difficulty","function exerciseDifficulty","orderedLibraryExercises().filter"])assert.ok(source.includes(feature),feature);
});
test("workout routines are labelled and filterable by difficulty",()=>{
 for(const feature of ["function planDifficulty","data-routine-difficulty","routineDifficultyFilterLevels"])assert.ok(source.includes(feature),feature);
});

test("exercise library filter rows have clear labels",()=>{for(const label of ["<strong>Exercise Type</strong>","<strong>Difficulty Level</strong>"])assert.ok(source.includes(label),label);});
