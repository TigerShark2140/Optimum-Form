import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("workout plan editor can cancel without changing the saved plan",async()=>{
 const source=await read("../src/modules/workout.js");
 assert.match(source,/closest\("#cancel-plan-edit"\)\)\{editingPlan=null;[^}]*show\("plans"\);return;\}/);
});

test("workout plan saving prevents duplicate submissions and preserves editor state on storage failure",async()=>{
 const source=await read("../src/modules/workout.js");
 assert.match(source,/if\(form\.dataset\.saving==="true"\)return/);
 assert.match(source,/form\.dataset\.saving="true"/);
 assert.match(source,/await putRecord\("workouts",record\);\s*editingPlan=null/);
 assert.match(source,/catch\(error\)\{\s*form\.dataset\.saving="false";if\(submitButton\)submitButton\.disabled=false/);
 assert.match(source,/Your previous saved plan is unchanged/);
});
