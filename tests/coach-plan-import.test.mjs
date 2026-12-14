import test from "node:test";
import assert from "node:assert/strict";
import { validateCoachPlan } from "../src/modules/coach-plan-import.js";

const catalog=[{id:"push-up",name:"Push-up"}];
const makePlan=()=>({
  format:"optimum-form-coach-plan",
  version:1,
  plan:{
    name:"Test weekly routine",
    goal:"Strength",
    weekStart:"2026-12-14",
    days:[
      {day:"Monday",type:"training",title:"Upper body",minutes:45,exercises:[{exerciseId:"push-up",mode:"reps",sets:3,reps:10,restSeconds:90}]},
      {day:"Tuesday",type:"active-recovery"},
      {day:"Wednesday",type:"rest"},
      {day:"Thursday",type:"rest"},
      {day:"Friday",type:"rest"},
      {day:"Saturday",type:"rest"},
      {day:"Sunday",type:"rest"}
    ]
  }
});

test("validates a seven-day Coach Plan and normalizes exercise settings",()=>{
  const result=validateCoachPlan(makePlan(),catalog);
  assert.equal(result.days.length,7);
  assert.equal(result.days[0].exercises[0].exerciseId,"push-up");
  assert.equal(result.days[0].exercises[0].sets,3);
  assert.equal(result.days[1].type,"active-recovery");
});

test("rejects an unsupported file format or version",()=>{
  const payload=makePlan();payload.version=99;
  assert.throws(()=>validateCoachPlan(payload,catalog),/supported Optimum Form Coach Plan/);
});

test("rejects missing or duplicate weekdays",()=>{
  const payload=makePlan();payload.plan.days.pop();
  assert.throws(()=>validateCoachPlan(payload,catalog),/all seven days/);
  const duplicate=makePlan();duplicate.plan.days[6].day="Monday";
  assert.throws(()=>validateCoachPlan(duplicate,catalog),/exactly once/);
});

test("rejects exercise IDs that are not in the app library",()=>{
  const payload=makePlan();payload.plan.days[0].exercises[0].exerciseId="unknown-exercise";
  assert.throws(()=>validateCoachPlan(payload,catalog),/not in this version/);
});

test("rejects unsafe numeric settings and invalid week start dates",()=>{
  const settings=makePlan();settings.plan.days[0].exercises[0].sets=99;
  assert.throws(()=>validateCoachPlan(settings,catalog),/outside the allowed limits/);
  const date=makePlan();date.plan.weekStart="2026-12-15";
  assert.throws(()=>validateCoachPlan(date,catalog),/valid Monday/);
});

test("supports timed exercise entries",()=>{
  const payload=makePlan();payload.plan.days[0].exercises[0]={exerciseId:"push-up",mode:"timed",sets:2,durationSeconds:30,restSeconds:45};
  const result=validateCoachPlan(payload,catalog);
  assert.equal(result.days[0].exercises[0].mode,"timed");
  assert.equal(result.days[0].exercises[0].durationSeconds,30);
});

test("rejects impossible calendar dates that JavaScript would otherwise normalize",()=>{
 for(const weekStart of ["2026-02-30","2025-02-29","2026-13-01","2026-00-05","2026-04-31"]){
  const payload=makePlan();payload.plan.weekStart=weekStart;
  assert.throws(()=>validateCoachPlan(payload,catalog),/valid Monday/);
 }
});


test("rejects unsupported exercise timing modes",()=>{
  const payload=makePlan();payload.plan.days[0].exercises[0].mode="unexpected";
  assert.throws(()=>validateCoachPlan(payload,catalog),/unsupported timing mode/);
});

test("Coach Plan file selection ignores stale asynchronous reads", async () => {
 const source = await (await import("node:fs/promises")).readFile(new URL("../src/modules/ai-coach.js", import.meta.url), "utf8");
 assert.match(source, /let pendingPlan=null,selectionRevision=0/);
 assert.match(source, /const revision=\+\+selectionRevision/);
 assert.match(source, /if\(revision!==selectionRevision\)return/);
 assert.match(source, /pendingPlan=parsedPlan/);
});
