import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
import { validateInjuryInput } from "../src/modules/rehabilitation-centre.js";

test("rehabilitation injury input requires a title, valid region and date",()=>{
  assert.throws(()=>validateInjuryInput({}),/short injury description/);
  assert.throws(()=>validateInjuryInput({title:"Shoulder",region:"Unknown",date:"2026-12-14"}),/location/);
  assert.throws(()=>validateInjuryInput({title:"Shoulder",region:"Shoulder",date:"not-a-date"}),/valid injury date/);
  assert.throws(()=>validateInjuryInput({title:"Shoulder",region:"Shoulder",date:"2026-02-31"}),/valid injury date/);
});
test("rehabilitation injury input preserves clinician restrictions without diagnosing",()=>{
  const record=validateInjuryInput({title:"Left shoulder concern",region:"Shoulder",date:"2026-12-14",diagnosis:"",restrictions:"Avoid overhead loading"});
  assert.equal(record.kind,"rehabilitation-injury");
  assert.equal(record.diagnosis,"");
  assert.equal(record.restrictions,"Avoid overhead loading");
  assert.equal(record.status,"active");
});


test("the Rehabilitation Centre has a separate muscle training finder",async()=>{
 const rehab=await read("../src/modules/rehabilitation-centre.js");
 const finder=await read("../src/modules/muscle-training-finder.js");
 const viewer=await read("../src/modules/muscle-recovery.js");
 assert.ok(rehab.includes("renderMuscleTrainingFinder"));
 assert.ok(finder.includes("getExerciseMuscleRegions"));
 assert.ok(finder.includes("Calisthenics"));
 assert.ok(finder.includes("Gym Equipment"));
 assert.ok(finder.includes("Mobility & Recovery"));
 assert.ok(viewer.includes("export async function mountAnatomyViewer"));
});