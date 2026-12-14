import test from "node:test";
import assert from "node:assert/strict";
import { calculateMuscleRecovery, getExerciseMuscleRegions, getMuscleRegionForStructure, recoveryStatusForProgress } from "../src/modules/muscle-recovery.js";

test("exercise metadata maps common training targets to distinct recovery groups",()=>{
 const groups=getExerciseMuscleRegions("Chest, triceps, shoulders, core");
 for(const id of ["chest","triceps","shoulders","core"])assert.ok(groups.includes(id),id);
 const legs=getExerciseMuscleRegions("Quadriceps, glutes, trunk");
 assert.ok(legs.includes("quadriceps"));
 assert.ok(legs.includes("glutes"));
 assert.ok(legs.includes("core"));
});

test("anatomy structure names map to their tracked muscle region",()=>{
 assert.equal(getMuscleRegionForStructure("pectoralis_major_l"),"chest");
 assert.equal(getMuscleRegionForStructure("triceps_brachii_r"),"triceps");
 assert.equal(getMuscleRegionForStructure("gluteus_maximus_l"),"glutes");
 assert.equal(getMuscleRegionForStructure("vastus_lateralis_r"),"quadriceps");
});

test("recovery colours progress from red to yellow to green using elapsed time and training load",()=>{
 const now=Date.parse("2026-12-14T12:00:00Z");
 const session={id:"s1",kind:"session",completedAt:new Date(now-3600000).toISOString(),effortRating:8,entries:[{exerciseId:"push-up",sets:[{reps:10},{reps:10},{reps:8}]}]};
 const red=calculateMuscleRecovery([session],now).find(item=>item.id==="chest");
 const yellow=calculateMuscleRecovery([session],now-0+30*3600000).find(item=>item.id==="chest");
 const green=calculateMuscleRecovery([session],now-0+60*3600000).find(item=>item.id==="chest");
 assert.equal(red.status,"red");
 assert.equal(yellow.status,"yellow");
 assert.equal(green.status,"green");
 assert.ok(red.recoveryHours>0);
 assert.equal(red.recentSets,3);
});

test("no training history is shown as estimated recovered, not as a measured result",()=>{
 const item=calculateMuscleRecovery([],Date.now()).find(region=>region.id==="chest");
 assert.equal(item.status,"green");
 assert.equal(item.lastTrainedAt,null);
 assert.equal(item.statusLabel,"Estimated recovered");
});

test("manual muscle corrections override the estimate without changing workout history",()=>{
 const now=Date.now();
 const session={id:"s2",kind:"session",completedAt:new Date(now-3600000).toISOString(),entries:[{exerciseId:"push-up",sets:[{reps:10}]}]};
 const item=calculateMuscleRecovery([session],now,{chest:{status:"green"}}).find(region=>region.id==="chest");
 assert.equal(item.status,"green");
 assert.equal(item.manual,true);
});

test("status thresholds are stable and bounded",()=>{
 assert.equal(recoveryStatusForProgress(-10),"red");
 assert.equal(recoveryStatusForProgress(49),"red");
 assert.equal(recoveryStatusForProgress(50),"yellow");
 assert.equal(recoveryStatusForProgress(89),"yellow");
 assert.equal(recoveryStatusForProgress(90),"green");
 assert.equal(recoveryStatusForProgress(140),"green");
});
