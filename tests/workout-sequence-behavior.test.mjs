import test from "node:test";
import assert from "node:assert/strict";
import { buildWorkoutSequence } from "../src/modules/workout.js";

const entries=[
 {exerciseId:"a",settings:{sets:2,restSeconds:30,supersetGroup:"A"}},
 {exerciseId:"b",settings:{sets:1,restSeconds:45,supersetGroup:"B"}},
 {exerciseId:"c",settings:{sets:2,restSeconds:60,supersetGroup:"A"}}
];

test("straight sets complete each exercise before moving to the next",()=>{
 const sequence=buildWorkoutSequence(entries,"straight");
 assert.deepEqual(sequence.map(step=>[step.entryIndex,step.round]),[[0,0],[0,1],[1,0],[2,0],[2,1]]);
 assert.equal(sequence.at(-1).restAfter,false);
 assert.ok(sequence.slice(0,-1).every(step=>step.restAfter));
});

test("superset groups alternate their members by round and rest after each group",()=>{
 const sequence=buildWorkoutSequence(entries,"superset");
 assert.deepEqual(sequence.map(step=>[step.entryIndex,step.round]),[[0,0],[2,0],[0,1],[2,1],[1,0]]);
 assert.deepEqual(sequence.map(step=>step.restAfter),[false,false,false,true,false]);
 assert.equal(sequence.at(-1).restAfter,false);
});

test("circuits visit every eligible exercise once per round and skip exhausted exercises",()=>{
 const sequence=buildWorkoutSequence(entries,"circuit");
 assert.deepEqual(sequence.map(step=>[step.entryIndex,step.round]),[[0,0],[1,0],[2,0],[0,1],[2,1]]);
 assert.deepEqual(sequence.map(step=>step.restAfter),[false,false,true,false,false]);
});

test("unknown workout formats safely use straight sets",()=>{
 assert.deepEqual(buildWorkoutSequence(entries,"unexpected"),buildWorkoutSequence(entries,"straight"));
});
