import test from "node:test";
import assert from "node:assert/strict";
import { buildBodyRigRetargetPlan } from "../optimum-3d-editor/src/body-rig-retarget.js";

const maleBones=[
 "Male skin rig · root","Male skin rig · spine","Male skin rig · neck",
 "Male skin rig · l shoulders","Male skin rig · l elbows","Male skin rig · l wrists","Male skin rig · l hips","Male skin rig · l knees","Male skin rig · l ankles",
 "Male skin rig · r shoulders","Male skin rig · r elbows","Male skin rig · r wrists","Male skin rig · r hips","Male skin rig · r knees","Male skin rig · r ankles"
];
const femaleBones=[
 "root","spine05","neck01",
 "shoulder01.L","lowerarm01.L","lowerarm02.L","upperleg01.L","lowerleg01.L","foot.L",
 "shoulder01.R","lowerarm01.R","lowerarm02.R","upperleg01.R","lowerleg01.R","foot.R"
];

test("compact Male skin rig maps only to approved Female semantic joints",()=>{
 const plan=buildBodyRigRetargetPlan(maleBones,femaleBones,maleBones.map((_,index)=>index));
 assert.equal(plan.compatible,true);
 assert.equal(plan.mappedBoneCount,15);
 assert.equal(plan.sourceToTarget[0],0);
 assert.equal(plan.sourceToTarget[3],3);
 assert.equal(plan.sourceToTarget[14],14);
 assert.deepEqual(plan.unsupported,[]);
});

test("Female rig maps to compact Male rig only when every used influence is supported",()=>{
 const source=["root","spine05","neck01","shoulder01.L","lowerarm01.L","lowerarm02.L","upperleg01.L","lowerleg01.L","foot.L","jaw01"];
 const plan=buildBodyRigRetargetPlan(source,maleBones,[0,1,2,3,4,5,6,7,8]);
 assert.equal(plan.compatible,true);
 assert.equal(plan.mappedBoneCount,9);
 const unsupported=buildBodyRigRetargetPlan(source,maleBones,[0,1,2,3,4,5,6,7,8,9]);
 assert.equal(unsupported.compatible,false);
 assert.deepEqual(unsupported.unsupported.map(item=>item.name),["jaw01"]);
});

test("retarget planning rejects ambiguous target semantics instead of choosing a bone",()=>{
 const target=[...femaleBones,"spine05"];
 const plan=buildBodyRigRetargetPlan(maleBones,target,[1]);
 assert.equal(plan.compatible,false);
 assert.equal(plan.unsupported[0].reason,"target rig has ambiguous semantic bones");
 assert.deepEqual(plan.ambiguousTargetSemantics,["spine"]);
});

test("retarget planning rejects invalid or empty used-bone lists",()=>{
 assert.throws(()=>buildBodyRigRetargetPlan(maleBones,femaleBones,[]),/does not use any recorded rig bones/);
 assert.throws(()=>buildBodyRigRetargetPlan(maleBones,femaleBones,[15]),/outside its source rig/);
});
