import test from "node:test";
import assert from "node:assert/strict";
import { buildIntelligentWorkoutAdjustment } from "../src/modules/intelligent-workout-adjustments.js";

const plan={id:"plan-1",kind:"plan",name:"Strength",exerciseIds:["push-up","band-row"],exerciseSettings:{"push-up":{sets:4,reps:10,restSeconds:90},"band-row":{sets:3,reps:12,restSeconds:90}}};
const exercises=[{id:"push-up",name:"Push-up",category:"Calisthenics"},{id:"band-row",name:"Band row",category:"Gym Equipment"}];
const estimateDuration=p=>({minutes:p.exerciseIds.reduce((sum,id)=>sum+(p.exerciseSettings[id]?.sets||3)*10,0)});

test("low readiness returns recovery guidance without an adjusted plan",()=>{
 const result=buildIntelligentWorkoutAdjustment(plan,{readinessScore:25,exercises,estimateDuration});
 assert.equal(result.status,"recovery");
 assert.equal(result.adjustedPlan,null);
});

test("moderate readiness reduces volume without mutating the original plan",()=>{
 const result=buildIntelligentWorkoutAdjustment(plan,{readinessScore:68,exercises,equipment:["bands"],estimateDuration});
 assert.ok(result.adjustedPlan);
 assert.equal(result.adjustedPlan.exerciseSettings["push-up"].sets,2);
 assert.equal(plan.exerciseSettings["push-up"].sets,4);
 assert.equal(result.adjustedPlan.adjustedFromPlanId,plan.id);
});

test("available time and equipment choices are reflected in preview",()=>{
 const result=buildIntelligentWorkoutAdjustment(plan,{readinessScore:90,availableMinutes:20,equipment:[],exercises,substitutions:{"band-row":["push-up"]},estimateDuration});
 assert.ok(result.adjustedPlan);
 assert.equal(result.adjustedPlan.exerciseIds.includes("push-up"),true);
 assert.equal(result.adjustedPlan.exerciseIds.includes("band-row"),false);
 assert.equal(result.adjustedPlan.timeLimitMinutes,20);
});

test("empty plans are rejected safely",()=>{
 assert.equal(buildIntelligentWorkoutAdjustment({exerciseIds:[]}).status,"unavailable");
});

test("Workout Centre exposes the smart-adjust preview and save flow",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
 const worker=await readFile(new URL("../service-worker.js",import.meta.url),"utf8");
 const engine=await readFile(new URL("../src/modules/intelligent-workout-adjustments.js",import.meta.url),"utf8");
 for(const feature of ["data-plan-adjust","Smart Adjust</button>","Preview adjustments","Save adjusted copy","recovery-readiness"])assert.ok(source.includes(feature),feature);
 assert.ok(engine.includes("adjustedFromPlanId"));
 assert.ok(worker.includes("./src/modules/intelligent-workout-adjustments.js"));
});
