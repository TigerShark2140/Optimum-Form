import test from "node:test";
import assert from "node:assert/strict";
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
