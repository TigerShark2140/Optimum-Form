import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { posix as path } from "node:path";
import { createPrivacyCredential, verifyPrivacyCredential } from "../src/modules/edging-privacy.js";
import { calculateReadinessScore, getReadinessGuidance } from "../src/modules/recovery-readiness.js";
import { summarizeNutritionPeriod } from "../src/modules/nutrition.js";
import { occurrence, findConflicts, recoveryScheduleSuggestion, buildTrainingStatusGuidance, buildGradualReturnSettings, normalizeDailyTrainingTargets, buildDailyTrainingTargetSummary, buildScheduledWorkoutRoutine, calendarWeeksBetween } from "../src/modules/schedule.js";
import { buildInAppScheduleReminders } from "../src/modules/reminders.js";
import { createScreenWakeController } from "../src/modules/screen-wake.js";
import { generateWeeklyWorkoutPlan, estimateWeeklyPlannerSessionMinutes, buildWeeklyPlannerReadiness } from "../src/modules/weekly-planner.js";
import { orderedExercises, buildWorkoutSequence, formatWorkoutExerciseResult, workoutStructureLabel, upcomingWorkoutSteps, restoreActiveWorkoutState, pauseGuidedStateForBackground, updateCompletedWorkoutNotes, buildWorkoutHistoryInsights, filterWorkoutHistorySessions, buildExerciseProgressHistory, summarizeExerciseProgressHistory, buildWorkoutRecoveryInsights, buildWorkoutRecoveryHistory, buildExerciseProgressTrend, buildWorkoutSubstitutionOptions, buildWorkoutPhaseProgress, buildWorkoutPhaseHistorySummary, buildFitnessAssessmentReview, buildWorkoutPlanImprovementSuggestions, estimateWorkoutDuration, buildWorkoutTimeGuidance, localWorkoutDateKey } from "../src/modules/workout.js";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Recovery and Readiness scoring is transparent, bounded and never treats soreness alone as readiness", () => {
 const ready=calculateReadinessScore({sleepHours:8,fatigue:1,soreness:1,stress:1,energy:5});
 assert.equal(ready.score,100);
 assert.deepEqual(ready.factors,{sleep:30,fatigue:20,soreness:15,stress:15,energy:20});
 const low=calculateReadinessScore({sleepHours:4,fatigue:5,soreness:5,stress:5,energy:1});
 assert.equal(low.score,4);
 assert.equal(getReadinessGuidance(80).level,"ready");
 assert.equal(getReadinessGuidance(60).level,"moderate");
 assert.equal(getReadinessGuidance(40).level,"ease");
 assert.equal(getReadinessGuidance(39).level,"recovery");
 const incomplete=calculateReadinessScore({sleepHours:8,fatigue:1,soreness:5,stress:1});
 assert.equal(incomplete,null);
 assert.equal(calculateReadinessScore({sleepHours:17,fatigue:1,soreness:1,stress:1,energy:5}),null);
});

test("Recovery and Readiness Centre is a local optional portal with no automatic workout changes", async () => {
 const html=await read("../index.html");
 const app=await read("../src/app.js");
 const worker=await read("../service-worker.js");
 const moduleSource=await read("../src/modules/recovery-readiness.js");
 assert.ok(html.includes('data-go="recovery-readiness"'));
 assert.ok(html.includes('data-template="recovery-readiness"'));
 assert.ok(app.includes('runSectionRenderer(renderRecoveryReadiness'));
 assert.ok(worker.includes('"./src/modules/recovery-readiness.js"'));
 assert.ok(moduleSource.includes('getRecord("settings", RECORD_ID)'));
 assert.ok(moduleSource.includes('putRecord("settings"'));
 assert.ok(moduleSource.includes("It never changes your workout automatically."));
 assert.ok(moduleSource.includes("Delete check-in history"));
});



test("leaving an active workout pauses its timers, preserves remaining rest, and releases screen wake", async () => {
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes('window.addEventListener("optimum-form-screen-change",handleWorkoutScreenChange)'));
 assert.ok(source.includes('active.restPausedRemainingMs=Math.max(0,active.restEndsAt-Date.now())'));
 assert.ok(source.includes('if(active.guidedRoutine&&active.guidedState)pauseGuidedStateForBackground(active.guidedState)'));
 assert.ok(source.includes('void allowScreenToSleep();'));
 assert.ok(source.includes('active.restEndsAt=Date.now()+Math.max(0,active.restPausedRemainingMs)'));
});
test("screen wake lock requests resolving after sleep is requested are immediately released", async () => {
 let resolveRequest,releases=0;
 const documentRef={visibilityState:"visible",addEventListener(){}};
 const navigatorRef={wakeLock:{request:()=>new Promise(resolve=>{resolveRequest=resolve;})}};
 const controller=createScreenWakeController({navigatorRef,documentRef,windowRef:{addEventListener(){}}});
 const pending=controller.keepScreenAwake();
 await controller.allowScreenToSleep();
 resolveRequest({released:false,addEventListener(){},release:async()=>{releases++;}});
 assert.equal(await pending,false,"A stale wake-lock request must not become active after sleep was requested");
 assert.equal(releases,1,"The late-arriving wake lock must be released immediately");
});

test("all primary app sections have a home-screen destination", async () => {
  const html = await read("../index.html");
  for (const section of ["home", "dashboard", "workout", "kegel", "edging", "nutrition", "schedule", "progress", "settings"]) {
    assert.match(html, new RegExp(`data-template="${section}"`), `missing ${section} template`);
  }
});


test("section navigation uses a side-positioned floating back button instead of bottom return buttons", async () => {
  const html = await read("../index.html");
  const app = await read("../src/app.js");
  const css = await read("../styles/app.css");
  assert.ok(html.includes('<link rel="stylesheet" href="./styles/app.css?v=112">'));
  assert.match(html, /<button class="screen-back" id="screen-back"[^>]*hidden>← Back<\/button>\s*<div class="app-shell">/);
  assert.doesNotMatch(html, /Back to Home/);
  assert.match(app, /screenHistory\.push\(currentScreen\)/);
  assert.match(app, /screenHistory\.pop\(\)\|\|"home"/);
  assert.ok(css.includes(".screen-back{position:fixed;z-index:100;top:calc(env(safe-area-inset-top) + 12px);left:"),"Back button should sit near the top safe area");
  assert.doesNotMatch(css, /\.screen-back\{[^}]*transform:translateY\(-50%\)/);
  assert.match(css, /\.screen-back\[hidden\]\{display:none\}/);
  assert.doesNotMatch(css, /body:has\(\.screen-back:not\(\[hidden\]\)\) \.topbar/);
});

test("the local database defines every approved feature store", async () => {
  const source = await read("../src/core/database.js");
  for (const store of ["settings", "workouts", "schedule", "nutrition", "kegel", "edging", "progress"]) {
    assert.ok(source.includes(`"${store}"`), `missing ${store} store`);
  }
  assert.ok(source.includes("export async function getAllRecords"));
  assert.ok(source.includes("stable record ID is required"));
});

test("iPhone Home Screen installation has a dedicated Apple touch icon", async () => {
 const html=await read("../index.html");
 const worker=await read("../service-worker.js");
 assert.ok(html.includes('<link rel="apple-touch-icon" href="./assets/apple-touch-icon.png" sizes="180x180">'));
 assert.ok(worker.includes('"./assets/apple-touch-icon.png"'));
});

test("iPhone Safari layout accounts for safe areas and dynamic browser chrome", async () => {
  const html = await read("../index.html");
  const css = await read("../styles/app.css");
  assert.match(html, /viewport-fit=cover/);
  assert.match(css, /min-height:100vh;min-height:100svh;min-height:100dvh/);
  assert.ok(css.includes("env(safe-area-inset-top)"));
  assert.ok(css.includes("env(safe-area-inset-bottom)"));
});

test("Settings explains the iPhone Home Screen installation path", async () => {
  const html = await read("../index.html");
  assert.match(html, /Install on iPhone/);
  assert.match(html, /open it in Safari/);
  assert.match(html, /Add to Home Screen/);
  assert.match(html, /encrypted backup/);
});

test("the install manifest declares stable scope and compatible app icons", async () => {
  const manifest = JSON.parse(await read("../manifest.json"));
  assert.equal(manifest.id, "./");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.icons.some(icon => icon.src === "./assets/app-icon.svg" && icon.sizes === "any"));
  assert.ok(manifest.icons.some(icon => icon.src === "./assets/apple-touch-icon.png" && icon.sizes === "180x180" && icon.type === "image/png"));
});

test("My Schedule combines today's unfinished linked workout plans into one ordered routine", () => {
 const activities=[
  {id:"a1",kind:"activity",category:"workout",planId:"p1",completedDates:[]},
  {id:"a2",kind:"activity",category:"workout",planId:"p2",completedDates:[]},
  {id:"a3",kind:"activity",category:"workout",planId:"p1",completedDates:["2026-12-10"]},
  {id:"a4",kind:"activity",category:"workout",planId:"p2",skippedDates:["2026-12-10"]}
 ];
 const plans=[
  {id:"p1",kind:"plan",exerciseIds:["push-up"],exerciseSettings:{"push-up":{sets:2,reps:8,restSeconds:45}}},
  {id:"p2",kind:"plan",exerciseIds:["squat"],exerciseSettings:{squat:{sets:3,reps:10,tempo:"3-0-2"}}}
 ];
 const routine=buildScheduledWorkoutRoutine(activities,plans,"2026-12-10");
 assert.deepEqual(routine.entries.map(entry=>entry.exerciseId),["push-up","squat"]);
 assert.equal(routine.entries[0].settings.sets,2);
 assert.equal(routine.entries[1].settings.tempo,"3-0-2");
 assert.deepEqual(routine.scheduleActivityIds,["a1","a2"]);
});
test("My Schedule exposes the guided daily routine and the player supports timed coaching and pause/resume", async () => {
 const schedule=await read("../src/modules/schedule.js");
 const workout=await read("../src/modules/workout.js");
 const app=await read("../src/app.js");
 assert.ok(schedule.includes("Start My Routine for Today"));
 assert.ok(schedule.includes("buildScheduledWorkoutRoutine(todayWorkoutActivities,workoutRecords,todayKey)"));
 assert.ok(app.includes("routinePlan:activity.routinePlan||null"));
 assert.ok(workout.includes("stageEndsAt:Date.now()+10000"));
 assert.ok(workout.includes('id="guided-pause"'));
 assert.ok(workout.includes('id="guided-resume"'));
 assert.ok(workout.includes('playTrainingCue(phase.label'));
 assert.ok(workout.includes("guidedState"));
});
test("daily training targets normalize per-day counts and default to zero", () => {
 const targets=normalizeDailyTrainingTargets({1:{workout:2,kegel:3,personal:1},4:{workout:9,kegel:-2,personal:1.8}});
 assert.deepEqual(targets[1],{workout:2,kegel:3,personal:1});
 assert.deepEqual(targets[4],{workout:5,kegel:0,personal:1});
 assert.deepEqual(targets[0],{workout:0,kegel:0,personal:0});
});
test("daily calendar reminders count completed sessions from all three training areas", () => {
 const date=new Date(2026,11,10,12),stamp=hour=>new Date(2026,11,10,hour).toISOString();
 const targets=normalizeDailyTrainingTargets({4:{workout:2,kegel:3,personal:2}});
 const summary=buildDailyTrainingTargetSummary(date,targets,
  [{kind:"session",completedAt:stamp(8)},{kind:"session",completedAt:stamp(9)}],
  [{kind:"session",completedAt:stamp(10)}],
  [{kind:"challenge-attempt",completedAt:stamp(11)},{kind:"relaxation",completedAt:stamp(12)}]);
 assert.deepEqual(summary.map(item=>[item.key,item.target,item.completed,item.remaining]),[
  ["workout",2,2,0],["kegel",3,1,2],["personal",2,2,0]
 ]);
});
test("weekly planner supports separate individual exercise sessions with selectable times", async () => {
 const source=await read("../src/modules/weekly-planner.js");
 assert.ok(source.includes('id="weekly-planner-split-mode"'));
 assert.ok(source.includes('class="weekly-planner-exercise-slot"'));
 assert.ok(source.includes("individualExerciseSession:true"));
 assert.ok(source.includes("exerciseId:exercise.id"));
 assert.ok(source.includes("Complete all prescribed sets for this exercise."));
 assert.ok(source.includes("dateForDay(weekStart,day.day)"));
 assert.ok(source.includes("Complete Rest Day"));
 assert.ok(source.includes("Active Recovery"));
});
test("automatic weekly planner groups selected exercises by focus and respects available days", () => {
 const exercises=[
  {id:"push",name:"Push-up",category:"Chest Development"},
  {id:"press",name:"Pike push-up",category:"Arms & Shoulders"},
  {id:"squat",name:"Squat",category:"Legs & Glutes"},
  {id:"core",name:"Dead bug",category:"Abs & Core"}
 ];
 const result=generateWeeklyWorkoutPlan({
  exercises,
  selectedExerciseIds:["push","press","squat","core"],
  days:[
   {day:"Monday",enabled:true,minutes:30},
   {day:"Wednesday",enabled:true,minutes:30},
   {day:"Friday",enabled:true,minutes:30}
  ]
 });
 assert.equal(result.assignments.length,3);
 assert.equal(result.scheduledCount,4);
 assert.equal(result.unassigned.length,0);
 assert.equal(result.week.length,7);
 assert.equal(result.trainingDayCount,3);
 assert.ok(result.activeRecoveryDays>=1);
 assert.ok(result.restDays>=1);
 assert.ok(result.assignments.every(item=>item.minutes<=item.minutesAvailable));
 assert.ok(result.assignments.every(item=>item.minutes>=10));
});

test("automatic weekly planner shortens set counts to fit daily time limits", () => {
 const exercises=[
  {id:"a",name:"Push-up",category:"Chest Development"},
  {id:"b",name:"Close-grip push-up",category:"Chest Development"}
 ];
 const now=Date.parse("2026-12-10T12:00:00Z");
 const sessions=[1,2,3].map(daysAgo=>({kind:"session",completedAt:new Date(now-daysAgo*86400000).toISOString()}));
 const result=generateWeeklyWorkoutPlan({exercises,selectedExerciseIds:["a","b"],days:[{day:"Tuesday",enabled:true,minutes:18}],profile:{strengthLevel:"8"},sessions,now});
 assert.equal(result.assignments.length,1);
 assert.ok(result.assignments[0].minutes<=18);
 assert.ok(result.assignments[0].shortened);
 assert.equal(estimateWeeklyPlannerSessionMinutes(result.assignments[0].exercises,result.assignments[0].settingsById),result.assignments[0].minutes);
});

test("automatic weekly planner ignores unselected exercises and disabled days", () => {
 const exercises=[{id:"a",name:"Squat",category:"Legs & Glutes"},{id:"b",name:"Push-up",category:"Chest Development"}];
 const result=generateWeeklyWorkoutPlan({exercises,selectedExerciseIds:["a"],days:[{day:"Monday",enabled:false,minutes:60},{day:"Thursday",enabled:true,minutes:30}]});
 assert.equal(result.selectedCount,1);
 assert.equal(result.scheduledCount,1);
 assert.equal(result.assignments[0].day,"Thursday");
 assert.equal(result.unassigned.length,0);
});

test("weekly planner adds active recovery and complete rest days and caps training when recovery is poor", () => {
 const exercises=[
  {id:"push",name:"Push-up",category:"Chest Development",muscles:"Chest, triceps"},
  {id:"pull",name:"Pull-up",category:"Back Development",muscles:"Lats, upper back"},
  {id:"legs",name:"Squat",category:"Legs & Glutes",muscles:"Quadriceps, glutes"},
  {id:"mobility",name:"Cat-cow",category:"Mobility & Recovery",muscles:"Gentle spinal mobility"}
 ];
 const now=Date.parse("2026-12-10T12:00:00Z");
 const checkins=[{kind:"workout-recovery-checkin",recordedAt:new Date(now-3600000).toISOString(),energy:"normal",soreness:"moderate",recovery:"need-rest"}];
 const result=generateWeeklyWorkoutPlan({
  exercises,selectedExerciseIds:["push","pull","legs","mobility"],
  days:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day=>({day,enabled:true,minutes:45})),
  profile:{age:"42",weight:"190 lb",goalWeight:"200",strengthLevel:"6",targetStrengthLevel:"8",goals:["Build muscle","Strength"]},
  checkins,now
 });
 assert.equal(result.trainingDayCount,2);
 assert.ok(result.activeRecoveryDays>=1);
 assert.ok(result.restDays>=1);
 assert.equal(result.week.length,7);
 assert.ok(result.week.some(day=>day.type==="active-recovery"&&day.mobilityExercises.includes("Cat-cow")));
 assert.ok(result.week.some(day=>day.type==="rest"));
 assert.equal(result.readiness.load,"high");
 assert.equal(result.readiness.baseSets,1);
 assert.equal(result.readiness.profileSummary.currentWeight,"190 lb");
 assert.equal(result.readiness.profileSummary.goalWeight,"200");
});
test("weekly planner can switch off rest and active-recovery recommendations without scheduling those days", async () => {
 const exercises=[{id:"push",name:"Push-up",category:"Chest Development",muscles:"Chest, triceps"}];
 const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day=>({day,enabled:true,minutes:30}));
 const result=generateWeeklyWorkoutPlan({exercises,selectedExerciseIds:["push"],days,includeRecoveryDays:false});
 assert.equal(result.week.length,7);
 assert.equal(result.activeRecoveryDays,0);
 assert.equal(result.restDays,0);
 assert.ok(result.week.filter(day=>day.type!=="training").every(day=>day.type==="not-scheduled"));
 const source=await read("../src/modules/weekly-planner.js");
 assert.ok(source.includes('name="include-recovery-days"'));
 assert.ok(source.includes("recoveryDaysEnabled:value.recoveryDaysEnabled"));
 assert.ok(source.includes('else if(day.type==="rest")'));
});

test("weekly planner readiness uses recent sessions, check-ins, assessments and saved goals", () => {
 const now=Date.parse("2026-12-10T12:00:00Z");
 const readiness=buildWeeklyPlannerReadiness({
  profile:{age:"42",weight:"190 lb",goalWeight:"200",strengthLevel:"7",targetStrengthLevel:"9",goals:["Build muscle"]},
  sessions:[{kind:"session",completedAt:new Date(now-86400000).toISOString(),effortRating:9,totalSets:12}],
  checkins:[{kind:"workout-recovery-checkin",recordedAt:new Date(now-3600000).toISOString(),energy:"low",soreness:"high",recovery:"ready"}],
  assessments:[{kind:"fitness-assessment",recordedAt:new Date(now-86400000).toISOString(),values:{pushUps:20}}],
  now
 });
 assert.equal(readiness.load,"high");
 assert.equal(readiness.recentSessions,1);
 assert.equal(readiness.hardSessions,1);
 assert.equal(readiness.latestAssessment.values.pushUps,20);
 assert.deepEqual(readiness.goals,["Build muscle"]);
 assert.equal(readiness.profileSummary.targetStrengthLevel,"9");
});
test("weekly planner uses a low comfortable fitness assessment as a gradual-start signal", () => {
 const now=Date.parse("2026-12-10T12:00:00Z");
 const readiness=buildWeeklyPlannerReadiness({
  profile:{strengthLevel:"8",targetStrengthLevel:"9"},
  sessions:[1,2,3].map(daysAgo=>({kind:"session",completedAt:new Date(now-daysAgo*86400000).toISOString()})),
  assessments:[{kind:"fitness-assessment",recordedAt:new Date(now-86400000).toISOString(),values:{pushUps:4,squats:20,plankSeconds:45}}],
  now
 });
 assert.equal(readiness.assessmentNeedsGradualStart,true);
 assert.equal(readiness.load,"moderate");
 assert.equal(readiness.baseSets,2);
});
test("the service worker precaches the app entry points", async () => {
  const source = await read("../service-worker.js");
  for (const asset of ["./index.html", "./src/app.js", "./src/modules/workout.js", "./src/core/database.js", "./styles/app.css"]) {
    assert.ok(source.includes(asset), `service worker does not precache ${asset}`);
  }
});

test("the onboarding skip handler captures and saves current step values", async () => {
  const source = await read("../src/app.js");
  assert.ok(source.includes('document.querySelector("#setup-skip").addEventListener("click", async () => {'));
  assert.ok(source.includes('captureStep();\n    const skip=document.querySelector("#setup-skip")'));
  assert.ok(source.includes("await saveDraft(); if(stepIndex<steps.length-1)"));
  assert.ok(source.includes("This step could not be saved. Your choices remain on screen"));
});

test("Workout Centre includes saved plans, exercise guidance and session logging", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of ["Exercise Library", "Create a workout plan", "Technique", "Breathing", "Common mistakes", "Safety", "Finish and save", 'putRecord("workouts"']) {
    assert.ok(source.includes(feature), `Workout Centre is missing: ${feature}`);
  }
});

test("Workout Centre supports plan management, detailed history and monthly compaction", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    'data-plan-edit', 'data-plan-delete', 'data-session-detail',
    'data-tab="history"', 'workout-monthly-summary',
    'async function compactOldSessions', 'deleteRecord("workouts"',
    'putRecord("progress"', '30*24*60*60*1000'
  ]) {
    assert.ok(source.includes(feature), `Workout Centre history/management is missing: ${feature}`);
  }
});

test("Workout plans support per-exercise prescriptions and optional substitutions", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "exerciseSettings", 'name="sets-', 'name="reps-', 'name="rest-',
    'name="tempo-', "restSeconds", "data-substitute",
    "Target:", "Matched movement alternative"
  ]) {
    assert.ok(source.includes(feature), `Workout prescriptions are missing: ${feature}`);
  }
});

test("active workout sessions autosave and can be resumed after interruption", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    'kind==="active-session"', 'kind:"active-session"',
    'await putRecord("workouts",active)', 'Would you like to resume it?',
    'kind="session"', 'deleteRecord("workouts",sessionId)',
    'you can resume it when you return'
  ]) {
    assert.ok(source.includes(feature), `Workout interruption recovery is missing: ${feature}`);
  }
});

test("Workout Centre offers optional readiness check-ins without automatic plan changes", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "function showReadiness", "Quick readiness check",
    'name="energy"', 'name="soreness"', 'name="recovery"',
    "Suggestions never change your plan automatically",
    "session.readiness", "data-plan-start"
  ]) {
    assert.ok(source.includes(feature), `Workout readiness feature is missing: ${feature}`);
  }
});

test("Workout Centre compares exercise progression and keeps suggestions optional", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    'data-tab="progression"', "Exercise Progression",
    "buildExerciseProgressHistory", "first and latest best sets",
    "Period best", "Compare the first and latest best sets", "session.entries"
  ]) {
    assert.ok(source.includes(feature), `Exercise progression is missing: ${feature}`);
  }
});

test("Workout Centre starts a persistent rest countdown between planned sets", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "restEndsAt", "rest-countdown", "REST TIMER",
    "setInterval(updateRest,250)", "data-substitute",
    'id="skip-rest"', "Skip rest", "active.restExerciseIndex"
  ]) {
    assert.ok(source.includes(feature), `Workout rest timer is missing: ${feature}`);
  }
});

test("workout preparation and cool-down checklists save individual steps", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "function optionalPhaseMarkup", "Optional warm-up", "Optional cool-down",
    "warmupStepsCompleted", "cooldownStepsCompleted", 'data-phase-step="',
    'data-phase-complete="', "Mark all complete", "Reset checklist", "Skip routine", "Undo skip", "warmupSkipped", "cooldownSkipped",
    "You chose to skip this optional routine."
  ]) {
    assert.ok(source.includes(feature), `Workout phase checklist is missing: ${feature}`);
  }
  const empty=buildWorkoutPhaseProgress([],4);
  assert.equal(empty.completedCount,0);
  assert.equal(empty.isComplete,false);
  const partial=buildWorkoutPhaseProgress([0,2,2,-1,9],4);
  assert.deepEqual(partial.completedSteps,[0,2]);
  assert.equal(partial.completedCount,2);
  assert.equal(partial.isComplete,false);
  const complete=buildWorkoutPhaseProgress([0,1,2,3,3],4);
  assert.equal(complete.isComplete,true);
  assert.equal(complete.completedCount,4);
  assert.equal(buildWorkoutPhaseProgress([0,1],0).isComplete,false);
});





test("workout duration estimates include warm-up, work, rest, transitions and cool-down", () => {
 const plan={exerciseIds:["a","b"],exerciseSettings:{a:{sets:2,reps:10,tempo:"2-0-2",restSeconds:60},b:{sets:2,mode:"timed",durationSeconds:30,restSeconds:30}},timeLimitMinutes:20};
 const estimate=estimateWorkoutDuration(plan);
 assert.equal(estimate.warmupMinutes,5);
 assert.equal(estimate.cooldownMinutes,5);
 assert.equal(estimate.workMinutes,3);
 assert.equal(estimate.restMinutes,2);
 assert.equal(estimate.transitionMinutes,1);
 assert.equal(estimate.minutes,15);
 assert.equal(estimate.fits,true);
 const over=buildWorkoutTimeGuidance({...plan,timeLimitMinutes:10});
 assert.equal(over.kind,"over");
 assert.match(over.message,/shorter balanced version/);
 assert.equal(buildWorkoutTimeGuidance({...plan,timeLimitMinutes:null}).kind,"estimate");
 assert.equal(estimateWorkoutDuration({exerciseIds:[]}).minutes,0);
});
test("workout plan improvement suggestions are evidence-based and never modify plans", () => {
 const now=Date.parse("2026-12-09T12:00:00Z");
 const plan={id:"plan-a",name:"Plan A",exerciseIds:["push-up","squat"]};
 assert.equal(buildWorkoutPlanImprovementSuggestions(plan,[],now)[0].type,"first-use");
 const recent=(id,entries,date="2026-12-08T12:00:00Z")=>({id,kind:"session",planId:"plan-a",completedAt:date,entries});
 assert.equal(buildWorkoutPlanImprovementSuggestions(plan,[recent("s1",[])],now)[0].type,"build-history");
 const missing=[recent("s1",[{exerciseId:"push-up"}]),recent("s2",[{exerciseId:"push-up"}]),recent("s3",[{exerciseId:"push-up"}])];
 const review=buildWorkoutPlanImprovementSuggestions(plan,missing,now)[0];
 assert.equal(review.type,"review-exercises");
 assert.deepEqual(review.exerciseIds,["squat"]);
 const stale=buildWorkoutPlanImprovementSuggestions(plan,[recent("old",[],"2026-10-01T12:00:00Z")],now)[0];
 assert.equal(stale.type,"stale");
 const enough=buildWorkoutPlanImprovementSuggestions(plan,[recent("a",[{exerciseId:"push-up"},{exerciseId:"squat"}]),recent("b",[{exerciseId:"push-up"},{exerciseId:"squat"}]),recent("c",[{exerciseId:"push-up"},{exerciseId:"squat"}])],now)[0];
 assert.equal(enough.type,"review-results");
 assert.deepEqual(plan.exerciseIds,["push-up","squat"]);
});
test("fitness assessment review timing stays optional and can be postponed", () => {
 const now=Date.parse("2026-12-09T12:00:00Z");
 assert.equal(buildFitnessAssessmentReview([],null,now).status,"first-time");
 assert.equal(buildFitnessAssessmentReview([{recordedAt:"2026-11-20T12:00:00Z"}],null,now).status,"not-due");
 const old=[{recordedAt:"2026-10-01T12:00:00Z"}];
 const due=buildFitnessAssessmentReview(old,null,now);
 assert.equal(due.status,"due");
 assert.equal(due.daysSince,69);
 const preference={nextReviewAt:"2026-12-20T12:00:00Z"};
 assert.equal(buildFitnessAssessmentReview(old,preference,now).status,"postponed");
 assert.equal(buildFitnessAssessmentReview(old,preference,Date.parse("2026-12-21T12:00:00Z")).status,"due");
 assert.equal(buildFitnessAssessmentReview([{recordedAt:"invalid"}],null,now).status,"first-time");
});
test("completed workout history accurately distinguishes warm-up and cool-down status", () => {
 const complete=buildWorkoutPhaseHistorySummary({warmupCompleted:true,cooldownSkipped:true});
 assert.deepEqual(complete,{warmup:"Completed",cooldown:"Skipped"});
 const partial=buildWorkoutPhaseHistorySummary({warmupStepsCompleted:[0,2],cooldownStepsCompleted:[0,1,2,3]});
 assert.deepEqual(partial,{warmup:"In progress (2/4)",cooldown:"Completed"});
 const legacy=buildWorkoutPhaseHistorySummary({});
 assert.deepEqual(legacy,{warmup:"Not recorded",cooldown:"Not recorded"});
 const skipped=buildWorkoutPhaseHistorySummary({warmupSkipped:true,warmupStepsCompleted:[0,1,2,3]});
 assert.equal(skipped.warmup,"Skipped");
});
test("active workout offers optional visual tempo coaching", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "data-tempo-coach", "VISUAL TEMPO COACH", "tempo-phase-label",
    "tempo-phase-count", "Start visual tempo coach", "stop-tempo-coach",
    "lastCuePhase", 'playTrainingCue(phase.label,{area:"workout",tone:phase.label==="Lower"?"lower":"lift"})',
    "setInterval(tick,100)", "count.textContent=phaseSeconds+\"s\"", "Rep \"+(completed+1)+\" of \"+targetReps+\" · \"+phase.label", "Get ready", "Pause rest", "Resume rest", "prepareTrainingAudio();", "recordedBy:\"tempo-coach\"", "programmedReps:true", "completedStep.entryIndex===index",
    'root.querySelector(".tempo-coach-button")?.insertAdjacentElement("afterend",panel)'
  ]) {
    assert.ok(source.includes(feature), `Visual tempo coaching is missing: ${feature}`);
  }
});


test("Workout substitution options explain the movement and retain safety context", () => {
 const pullOptions=buildWorkoutSubstitutionOptions("pull-up");
 assert.deepEqual(pullOptions.map(x=>x.id),["band-row","dumbbell-row"]);
 assert.ok(pullOptions.every(x=>x.name&&x.category&&x.muscles&&x.safety&&x.reason));
 assert.equal(buildWorkoutSubstitutionOptions("glute-bridge")[0].id,"hip-hinge");
 assert.deepEqual(buildWorkoutSubstitutionOptions("push-up"),[]);
});

test("Workout substitution UI explains retained targets and actual effort logging", async () => {
 const source=await read("../src/modules/workout.js");
 for(const feature of ["SUBSTITUTION_REASONS","Your planned sets, reps or hold time, rest and tempo stay the same.","adjust the logged result to what you actually complete","buildWorkoutSubstitutionOptions(entry.exerciseId)"]){
  assert.ok(source.includes(feature),`Substitution guidance is missing: ${feature}`);
  assert.ok(source.includes("Check equipment, comfort and technique before switching."));
 }
});
test("Workout substitutions are limited to explicitly matched movement families", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "const SUBSTITUTION_OPTIONS", '"pull-up": ["band-row","dumbbell-row"]',
    '"glute-bridge": ["hip-hinge"]', "Matched movement alternative",
    "No close substitute is listed", "Check equipment, comfort and technique"
  ]) {
    assert.ok(source.includes(feature), `Movement-matched substitutions are missing: ${feature}`);
  }
  assert.ok(!source.includes("EXERCISES.filter(x=>x.category===ex?.category)"), "category-only substitutions should not be offered");
});


test("older workout compaction is safe to retry without double-counting sessions", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "compactedSessionIds", "compactedIds.includes(session.id)",
    "compactedSessionIds:[...compactedIds,session.id]",
    "await deleteRecord(\"workouts\",session.id)"
  ]) {
    assert.ok(source.includes(feature), `Retry-safe workout compaction is missing: ${feature}`);
  }
});

test("Fitness Assessment Centre records optional comfortable baselines and compares history", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    'data-tab="assessment"', "Fitness Assessment Centre",
    'id="fitness-assessment-form"', 'name="pushUps"', 'name="squats"',
    'name="plankSeconds"', 'name="balanceSeconds"', 'name="bodyweight"',
    'name="waist"', "fitness-assessment", "data-assessment-detail",
    "stop with several repetitions in reserve"
  ]) {
    assert.ok(source.includes(feature), `Fitness assessment is missing: ${feature}`);
  }
});

test("Weekly Workout Review summarizes recent training and readiness without automatic changes", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    'data-tab="weekly"', "Weekly Workout Review",
    "weekStart=now-7*24*60*60*1000", "priorStart=now-14*24*60*60*1000",
    "Completed workouts", "Sets completed", "Training time",
    "low energy:", "higher soreness:", "requested recovery:",
    "does not change your plan or schedule", "data-session-detail"
  ]) {
    assert.ok(source.includes(feature), `Weekly review is missing: ${feature}`);
  }
});

test("Fitness assessments show chronological per-measurement history", async () => {
  const source = await read("../src/modules/workout.js");
  for (const feature of [
    "Measurement history", "assessment-trend-card", "assessment-trend-list",
    "assessments.filter(x=>x.values?.[key]!=null).slice(0,5).reverse()",
    "Record a measurement at least twice"
  ]) {
    assert.ok(source.includes(feature), `Assessment history is missing: ${feature}`);
  }
});

test("Schedule module supports local activity capture, weekly recurrence and week navigation", async () => {
  const source = await read("../src/modules/schedule.js");
  const app = await read("../src/app.js");
  for (const feature of [
    'getAllRecords("schedule")', 'putRecord("schedule",record)',
    'deleteRecord("schedule",record.id)', 'repeat==="weekly"',
    'data-week="-1"', 'data-week="1"', 'schedule-add-form',
    'workout','recovery','kegel','edging','nutrition','personal',
    'Nothing planned.', 'stored locally on this device'
  ]) assert.ok(source.includes(feature), `Schedule is missing: ${feature}`);
  assert.ok(app.includes('runSectionRenderer(root=>renderSchedule(root,{resetView:true}),main,"Schedule","schedule")'), "Schedule screen must open in Today view through the safe renderer");
});


test("Schedule supports editing activities and per-date completion for recurring items", async () => {
  const source = await read("../src/modules/schedule.js");
  for (const feature of [
    "function activityForm", "data-edit=", "data-cancel-edit",
    "completedDates", "data-complete=", "Mark complete",
    "Mark not completed", "Changes apply to this recurring activity",
    "Completion history is preserved", "completed(x,day.date)"
  ]) assert.ok(source.includes(feature), `Schedule management is missing: ${feature}`);
  assert.ok(source.includes("completedDates:[...dates].sort()"), "completion must be stored as individual calendar dates");
});


test("Schedule provides a monthly overview with navigation into the selected week", async () => {
  const source = await read("../src/modules/schedule.js");
  const styles = await read("../styles/app.css");
  for (const feature of [
    "calendarMode = 'week'", "data-view=\"month\"", "data-month=\"-1\"",
    "data-month=\"1\"", "schedule-month-grid", "data-month-day=",
    "aria-label=\"Monthly calendar\"", "weekOffset=Math.round((startOfWeek(date)-startOfWeek(today))"
  ]) assert.ok(source.includes(feature), `Monthly schedule is missing: ${feature}`);
  assert.ok(styles.includes(".schedule-month-grid"), "Monthly calendar styling is missing");
});


test("Weekly schedule activities support skipping and restoring individual dates", async () => {
  const source = await read("../src/modules/schedule.js");
  const styles = await read("../styles/app.css");
  for (const feature of [
    "const skipped = (item,date)", "isSkipped=skipped(item,date)",
    "data-skip=", "Skip this date", "Restore this date",
    "skippedDates:existing?.skippedDates||[]",
    "skippedDates:[...dates].sort()",
    "Future recurring activities remain scheduled",
    "!skipped(item,date)"
  ]) assert.ok(source.includes(feature), `Schedule exceptions are missing: ${feature}`);
  assert.ok(styles.includes(".schedule-event.is-skipped"), "Skipped occurrence styling is missing");
});


test("Schedule supports reusable weekly templates without changing recurring series", async () => {
  const source = await read("../src/modules/schedule.js");
  const styles = await read("../styles/app.css");
  for (const feature of [
    'kind==="template"', 'id="schedule-template-save"',
    'id="schedule-template-choice"', 'id="schedule-template-apply"',
    'id="schedule-template-delete"', 'kind:"template"',
    'activities:items', 'offset:Math.round',
    'repeat:"none"', 'Apply to this week',
    'existing scheduled activities were not changed'
  ]) assert.ok(source.includes(feature), `Schedule templates are missing: ${feature}`);
  assert.ok(styles.includes(".schedule-templates"), "Schedule template styling is missing");
});


test("Schedule supports anchored alternating Week A and Week B rotations", async () => {
  const source = await read("../src/modules/schedule.js");
  const styles = await read("../styles/app.css");
  for (const feature of [
    'kind==="rotation"', 'id="schedule-rotation-save"',
    'id="schedule-rotation-choice"', 'id="schedule-rotation-apply"',
    'id="schedule-rotation-delete"', 'kind:"rotation"',
    'weekA,weekB,startDate', 'fromDate(startDate).getDay()!==1',
    'const weeks=calendarWeeksBetween(', 'const useA=((weeks%2)+2)%2===0',
    'useA?rotation.weekA:rotation.weekB',
    'Rotation deleted; saved templates and scheduled activities were not changed.'
  ]) assert.ok(source.includes(feature), `Alternating schedule rotation is missing: ${feature}`);
  assert.ok(styles.includes(".schedule-rotation form"), "Rotation form styling is missing");
});


test("Schedule warns when timed activities with known durations overlap", async () => {
  const source = await read("../src/modules/schedule.js");
  const styles = await read("../styles/app.css");
  for (const feature of [
    "const findConflicts = items =>", "Number(item.duration)>0",
    "timed[j].start>=timed[i].end", "schedule-conflict",
    "Time conflict:", "Check these activities before relying on this schedule."
  ]) assert.ok(source.includes(feature), `Schedule conflict detection is missing: ${feature}`);
  assert.ok(styles.includes(".schedule-conflict"), "Conflict warning styling is missing");
});


test("Weekly schedule occurrences can be edited independently of their series", async () => {
  const source = await read("../src/modules/schedule.js");
  for (const feature of [
    "data-edit-date=", "Edit this date", "data-occurrence-date=",
    "occurrenceOverrides", "Only this occurrence will change",
    "Only this occurrence was updated; unchanged details will continue following the recurring series.",
    "editingMode==='date'", "Edit series"
  ]) assert.ok(source.includes(feature), `One-date schedule editing is missing: ${feature}`);
});


test("Schedule conflict checks use date-specific occurrence overrides", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("map(item=>({...item,...(item.occurrenceOverrides?.[localDate(date)]||{}),id:item.id}))"), "Daily activities should use their date-specific title, time, duration and category before conflict detection");
  assert.ok(source.includes("items.filter(item=>!skipped(item,date))"), "Conflict checks should ignore skipped occurrences");
});


test("Schedule templates preserve date-specific occurrence edits", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes('const effective={...item,...(item.occurrenceOverrides?.[localDate(date)]||{})}'), "Template snapshots should merge the selected occurrence override");
  assert.ok(source.includes("title:effective.title,category:effective.category,time:effective.time||\"\",duration:effective.duration||null,notes:effective.notes||\"\""), "Template snapshots should store the effective activity details");
});


test("Schedule template application avoids duplicate matching activities", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("const hasMatchingOccurrence = (records, candidate, date) => records.some"), "Template application should detect matching activities already on the target date");
  assert.ok(source.includes("if(hasMatchingOccurrence([...allRecords,...createdRecords],{...item},fromDate(date))){duplicates++;continue;}"), "Matching activities should be skipped rather than duplicated");
  assert.ok(source.includes("allRecords.push(...createdRecords)"), "Newly applied activities should be tracked so duplicate entries within a template are also avoided");
  assert.ok(source.includes("matching activities already existed and were left unchanged."), "The user should be told when matching activities were skipped");
});


test("Schedule cards display the effective date-specific activity details", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("<strong>'+esc(displayItem.title)+'</strong>"), "Activity cards should show the overridden title");
  assert.ok(source.includes("(displayItem.time?esc(displayItem.time):'Time not set')"), "Activity cards should show the overridden time");
  assert.ok(source.includes("(displayItem.duration?' · '+displayItem.duration+' min':'')"), "Activity cards should show the overridden duration");
  assert.ok(source.includes("aria-label=\"Delete '+esc(displayItem.title)+'\""), "Accessible delete labels should match the displayed activity title");
});


test("Schedule can reset a one-date override to its recurring series", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("data-reset-date"), "A date with an override should offer a reset-to-series action");
  assert.ok(source.includes("delete overrides[button.dataset.date];"), "Reset should remove only the selected date override");
  assert.ok(source.includes("if(Object.keys(overrides).length) updated.occurrenceOverrides=overrides;"), "Other date overrides should be preserved");
  assert.ok(source.includes("This date now follows the original recurring series again."), "The reset action should confirm the result");
});


test("Date-specific schedule edits override only fields changed from the series", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("const base={title:existing.title,category:existing.category,time:existing.time||\"\",duration:existing.duration?Number(existing.duration):null,notes:existing.notes||\"\",countsAsPhysicalActivity:Boolean(existing.countsAsPhysicalActivity),reminderEnabled:Boolean(existing.reminderEnabled)};"), "The date edit should compare entered values with the recurring series");
  assert.ok(source.includes("if(values[key]===base[key]) delete dateOverride[key];"), "Fields matching the series should not remain overridden");
  assert.ok(source.includes("else dateOverride[key]=values[key];"), "Only changed fields should be stored as date-specific overrides");
  assert.ok(source.includes("else delete overrides[occurrenceDate];"), "Returning every field to the series value should remove the date override");
});


test("Schedule detects timed conflicts that cross midnight into the following day", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("Number(item.dayOffset||0)*1440"), "Conflict times should account for the following calendar day");
  assert.ok(source.includes("const followingDate=activities[dayIndex+1]?.date||shiftDate(date,1);"), "Each day should inspect the next day's activities for overnight overlaps");
  assert.ok(source.includes("map(item=>({...item,dayOffset:1}))"), "Following-day activities should be shifted into the same conflict timeline");
  assert.ok(source.includes("const conflictItems=[...items.filter(item=>!skipped(item,date)),...following.filter(item=>!skipped(item,followingDate))"), "Skipped activities should remain excluded from overnight conflict warnings");
});


test("Schedule checks overnight conflicts beyond the final displayed weekday", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("activities[dayIndex+1]?.date||shiftDate(date,1)"), "The final displayed day should use the actual following calendar date");
  assert.ok(source.includes("records.filter(item=>occurrence(item,followingDate)).map(item=>({...item,...(item.occurrenceOverrides?.[localDate(followingDate)]||{}),id:item.id}))"), "The next week's first-day activities should be loaded with their effective occurrence details");
});

 
test("Date-only schedule editing does not show a misleading date selector", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("(dateOnly?'':'<label>Date<input name=\"date\" type=\"date\" required value=\"'+esc(value.date||localDate(new Date()))+'\"></label>')+"), "The date selector should be hidden when editing only the selected occurrence");
  assert.ok(source.includes("data-occurrence-date"), "The selected occurrence date should remain fixed by the edit action");
});

 
test("Schedule template application tracks new entries to prevent internal duplicates", async () => {
  const source = await read("../src/modules/schedule.js");
  const templateApply = source.slice(source.indexOf('root.querySelector("#schedule-template-apply")'), source.indexOf('root.querySelector("#schedule-template-delete")'));
  assert.ok(templateApply.includes("createdRecords.push({id:id(),kind:\"activity\""), "Applied template entries should be captured as records");
  assert.ok(templateApply.includes("allRecords.push(...createdRecords)"), "Each newly applied entry should be included in subsequent duplicate checks");
  assert.ok(templateApply.indexOf("createdRecords.push(") < templateApply.indexOf("await putRecords(") && templateApply.indexOf("await putRecords(") < templateApply.indexOf("allRecords.push(...createdRecords)"), "New entries should be accumulated, saved atomically, then added to duplicate tracking");
});


test("Schedule deletion requires an explicit confirmation, including recurring series", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes("let pendingDeleteId = null;"), "Deletion confirmation state should be explicit");
  assert.ok(source.includes("data-confirm-delete="), "The activity card should show a separate confirm action");
  assert.ok(source.includes("Delete this recurring activity and all future occurrences?"), "Recurring deletion should explain its full effect");
  assert.ok(source.includes('root.querySelectorAll("[data-confirm-delete]")'), "Only the explicit confirm action should delete the record");
  assert.ok(source.includes('root.querySelectorAll("[data-cancel-delete]")'), "Users should be able to cancel without changing the activity");
});


test("Date-specific schedule edits validate without requiring a hidden date field", async () => {
  const source = await read("../src/modules/schedule.js");
  assert.ok(source.includes('const date=fields.date?.value||form.dataset.occurrenceDate||existing?.date||"";'), "Date-only edits should use their fixed occurrence date instead of reading a missing form field");
  assert.ok(source.includes('if(!title||(!form.dataset.occurrenceDate&&!date))'), "Only ordinary activity edits should require the editable date field");
  assert.ok(source.includes("persistScheduleChange(()=>putRecord(\"schedule\",updated))"), "The date-specific override should be saved with failure recovery");
});


test("Schedule deletion confirmation is visually distinct and responsive", async () => {
  const source = await read("../styles/app.css");
  assert.ok(source.includes(".schedule-delete-confirm"), "Deletion confirmation should have its own visible styling");
  assert.ok(source.includes("flex-wrap:wrap"), "Confirmation controls should wrap on narrow screens");
  assert.ok(source.includes("var(--warning"), "Destructive confirmation should use the app warning treatment");
});


test("Settings save appearance and unit preferences locally and apply light theme", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  const styles = await read("../styles/app.css");
  assert.ok(app.includes('id:"preferences",value:savedPreferences'), "Preferences should be stored in the local settings database");
  assert.ok(app.includes('document.documentElement.dataset.theme=theme'), "The selected theme should be applied to the document");
  assert.ok(app.includes('savedPreferences.appearance==="system"'), "System theme should follow device appearance changes");
  assert.ok(html.includes('id="preference-appearance"') && html.includes('id="preference-units"'), "Settings should expose theme and unit controls");
  assert.ok(styles.includes('html[data-theme="light"]'), "A light theme should have its own readable palette");
});


test("Settings accessibility preferences apply and persist locally", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  const styles = await read("../styles/app.css");
  assert.ok(app.includes('dataset.textSize=savedPreferences.largeText?"large":"standard"'), "Larger text preference should be applied");
  assert.ok(app.includes('dataset.contrast=savedPreferences.highContrast?"high":"normal"'), "High contrast preference should be applied");
  assert.ok(app.includes('dataset.motion=savedPreferences.reduceMotion?"reduced":"full"'), "Reduced motion preference should be applied");
  assert.ok(html.includes('id="preference-large-text"') && html.includes('id="preference-high-contrast"') && html.includes('id="preference-reduce-motion"'), "Accessibility controls should be available in Settings");
  assert.ok(styles.includes('html[data-motion="reduced"]'), "Reduced motion should suppress nonessential transitions");
});


test("Workout fitness assessments honor metric and imperial preferences", async () => {
  const source = await read("../src/modules/workout.js");
  assert.ok(source.includes('const imperial=preferenceRecord?.value?.units==="imperial";'), "Workout assessments should read the saved unit preference");
  assert.ok(source.includes('bodyUnit=imperial?"lb":"kg"'), "Bodyweight labels should match the selected unit");
  assert.ok(source.includes('waistUnit=imperial?"in":"cm"'), "Waist labels should match the selected unit");
  assert.ok(source.includes('Number(value)*2.2046226218'), "Stored kilograms should display as pounds when imperial is selected");
  assert.ok(source.includes('Number(value)/2.54'), "Stored centimetres should display as inches when imperial is selected");
  assert.ok(source.includes('value/=2.2046226218'), "Pounds entered by the user should be stored canonically as kilograms");
  assert.ok(source.includes('value*=2.54'), "Inches entered by the user should be stored canonically as centimetres");
  assert.ok(source.includes("displayAssessment(key,x.values[key])"), "Assessment history should display converted values consistently");
});


test("Workout set logging defaults to the saved unit preference", async () => {
  const source = await read("../src/modules/workout.js");
  assert.ok(source.includes('option value="kg"') && source.includes('(sessionImperialUnits?"":"selected")'), "Metric unit selection should follow saved preference");
  assert.ok(source.includes('option value="lb"') && source.includes('(sessionImperialUnits?"selected":"")'), "Imperial unit selection should follow saved preference");
});


test("Settings expose and persist audio and training cue preferences", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  assert.ok(html.includes('id="preference-audio-cues"') && html.includes('id="preference-spoken-coaching"') && html.includes('id="preference-vibration"'), "Audio cue controls should be available in Settings");
  assert.ok(app.includes('audioCues:true,spokenCoaching:false,vibration:false'), "Audio preferences should have the approved gentle defaults");
  assert.ok(app.includes('audioCues:audioCues.checked,spokenCoaching:spokenCoaching.checked,vibration:vibration.checked'), "Audio preferences should be persisted with other local settings");
  assert.ok(app.includes('[appearance,units,accentColor,audioCues,spokenCoaching,vibration,scheduleReminders,largeText,highContrast,reduceMotion]'), "Audio preference changes should save automatically");
  assert.ok(html.includes("Workout set loads retain the unit recorded for each set."), "Settings should explain how unit changes affect saved workout loads");
});


test("Nutrition Centre provides local meal logging, daily totals and editable targets", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  const moduleSource = await read("../src/modules/nutrition.js");
  const styles = await read("../styles/app.css");
  assert.ok(app.includes('import { renderNutrition } from "./modules/nutrition.js"'), "Nutrition module should be imported by the app");
  assert.ok(app.includes('if(name==="nutrition") runSectionRenderer(renderNutrition,main.querySelector("#nutrition-root"),"Nutrition Centre","nutrition")'), "Nutrition screen should render the live module");
  assert.ok(html.includes('id="nutrition-root"'), "Nutrition template should provide a mount point");
  assert.ok(moduleSource.includes('getAllRecords("nutrition")') && moduleSource.includes('putRecord("nutrition"'), "Meal and target data should be stored locally");
  assert.ok(moduleSource.includes('deleteRecord("nutrition"'), "Users should be able to remove a meal entry");
  for (const nutrient of ["calories","protein","carbs","fat","fibre","water"]) assert.ok(moduleSource.includes(nutrient), "Tracker should support "+nutrient);
  assert.ok(moduleSource.includes('kind==="meal"&&x.date===selectedDate'), "Daily totals should be scoped to the selected date");
  assert.ok(moduleSource.includes('id:"daily-targets"'), "Daily nutrient targets should persist separately from meal entries");
  assert.ok(styles.includes(".nutrition-summary") && styles.includes(".nutrition-fields"), "Nutrition tracker should have responsive summary and entry layouts");
});


test("Nutrition Centre supports reusable foods and serving-size calculations", async () => {
  const moduleSource = await read("../src/modules/nutrition.js");
  const styles = await read("../styles/app.css");
  assert.ok(moduleSource.includes('kind==="saved-food"'), "Reusable food records should be loaded separately from meal history");
  assert.ok(moduleSource.includes('kind:"saved-food"'), "Users should be able to save a reusable food or meal");
  assert.ok(moduleSource.includes('food.values?.[key]'), "Saved nutrient values should populate a new entry");
  assert.ok(moduleSource.includes('baseValues[key]*servings'), "Nutrients should scale by the entered serving amount");
  assert.ok(moduleSource.includes('data-delete-food'), "Saved foods should be individually removable");
  assert.ok(moduleSource.includes('Existing meal history is unchanged'), "Removing a saved food should not delete previously logged meals");
  assert.ok(moduleSource.includes('max="100"'), "Serving amount should have a sensible upper bound");
  assert.ok(styles.includes(".nutrition-save-choice") && styles.includes(".nutrition-saved"), "Saved-food controls should be styled for mobile");
});


test("Nutrition Centre includes compact weekly and monthly summaries", async () => {
  const moduleSource = await read("../src/modules/nutrition.js");
  const styles = await read("../styles/app.css");
  assert.ok(moduleSource.includes('periodSummary("This week",weekly)'), "Weekly totals should be available");
  assert.ok(moduleSource.includes('periodSummary("This month",monthly)'), "Monthly totals should be available");
  assert.ok(moduleSource.includes('x.date>=start&&x.date<=end'), "Period totals should be restricted to their calendar date range");
  assert.ok(moduleSource.includes('new Set(period.map(item=>item.date)).size'), "Summary should show how many distinct days have entries");
  assert.ok(styles.includes(".nutrition-period-grid"), "Period summaries should use responsive compact layouts");
});



test("expanded offline nutrition catalogue adds common staples with explicit nutrient gaps", async () => {
 const {FOOD_DATABASE,validateFoodDatabase,searchFoodDatabase}=await import("../src/data/foods.js");
 const added=["black-beans-boiled","chickpeas-boiled","quinoa-cooked","almonds-raw","avocado-raw","turkey-breast-roasted","cottage-cheese-one-percent","ground-beef-93-cooked"];
 for(const id of added)assert.ok(FOOD_DATABASE.some(food=>food.id===id),`Missing catalogue food: ${id}`);
 assert.equal(FOOD_DATABASE.length,24);
 assert.deepEqual(validateFoodDatabase(),[]);
 const searchNames=query=>searchFoodDatabase(query).map(food=>food.id);
 assert.ok(searchNames("eggs").includes("egg-boiled"),"plural searches should match singular food names");
 assert.ok(searchNames("bananas").includes("banana-raw"));
 assert.ok(searchNames("black beans").includes("black-beans-boiled"),"multiword searches should match all terms");
 assert.ok(searchNames("chicken breast").includes("chicken-roasted"));
 assert.ok(searchNames("ground beef").includes("ground-beef-93-cooked"));
 assert.deepEqual(searchFoodDatabase("not-a-real-food"),[]);
 assert.equal(searchFoodDatabase("").length,FOOD_DATABASE.length,"empty search should show the full catalogue");

 const beans=FOOD_DATABASE.find(food=>food.id==="black-beans-boiled");
 assert.equal(beans.values.protein,8.86);
 assert.equal(beans.values.fibre,8.7);
 const turkey=FOOD_DATABASE.find(food=>food.id==="turkey-breast-roasted");
 assert.equal(turkey.values.protein,30.1);
 assert.equal(turkey.values.fat,null,"unverified nutrient values must remain blank");
});
test("Nutrition Centre provides a searchable offline USDA food catalogue with gram scaling", async () => {
  const moduleSource = await read("../src/modules/nutrition.js");
  const foodsSource = await read("../src/data/foods.js");
  const worker = await read("../service-worker.js");
  assert.ok(moduleSource.includes('import { FOOD_DATABASE, FOOD_DATABASE_SOURCE, searchFoodDatabase } from "../data/foods.js"'));
  assert.ok(moduleSource.includes('id="nutrition-food-query"') && moduleSource.includes('id="nutrition-food-grams"'));
  assert.ok(moduleSource.includes('food.values[key]*grams/100'));
  assert.ok(moduleSource.includes('source:"offline-food-database"'));
  assert.ok(moduleSource.includes('id="nutrition-food-save"') && moduleSource.includes('if(foodSave.checked)entries.push({storeName:"nutrition",record:{id:"food-"') && moduleSource.includes("await putRecords(entries)"), "Catalogue foods should be saved atomically with their meal");
  assert.ok(foodsSource.includes('fdcId:') && foodsSource.includes('FOOD_DATABASE_SOURCE'));
  assert.ok(worker.includes('"./src/data/foods.js"'), "Food data must be available offline");
  for (const nutrient of ["calcium","iron","potassium","sodium","magnesium","vitaminC","vitaminD","vitaminB12","folate"]) {
    assert.ok(moduleSource.includes(nutrient), "Micronutrient support missing: "+nutrient);
  }
  assert.ok(moduleSource.includes('food.values[key]==null?null'), "Unavailable food values must remain unknown rather than being converted to zero");
  assert.ok(moduleSource.includes('known.length?known.reduce'), "Totals must not treat missing micronutrients as zero");
});

test("Settings provide explicit whole-app local data deletion with double confirmation", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const db=await read("../src/core/database.js");
 const css=await read("../styles/app.css");
 assert.ok(db.includes('export async function clearAllRecords()'));
 assert.ok(db.includes('db.transaction(STORES, "readwrite")')&&db.includes('transaction.objectStore(storeName).clear()'));
 assert.ok(app.includes('await clearAllRecords()'));
 assert.ok(app.includes('Permanently delete all Optimum Form data on this device?'));
 assert.ok(app.includes('Final confirmation: this cannot be undone.'));
 assert.ok(app.includes('window.location.reload()'));
 assert.ok(html.includes('id="delete-all-app-data"')&&html.includes('id="local-data-status"'));
 assert.ok(html.includes('The Personal Training and Photo Library PINs are local access barriers'));
 assert.ok(html.includes("regular Safari tab rather than Private Browsing"),"iPhone users should be warned that private browsing storage may not persist");
 assert.ok(css.includes(".local-data-group")&&css.includes(".button.danger"));
});

test("Dashboard reads local schedule, workout and nutrition records for a useful snapshot", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const css=await read("../styles/app.css");
 assert.ok(app.includes('async function renderDashboard(root)'));
 assert.ok(app.includes('getAllRecords("schedule")')&&app.includes('getAllRecords("workouts")')&&app.includes('getAllRecords("nutrition")'));
 assert.ok(app.includes('item.kind==="session"&&item.completedAt'));
 assert.ok(app.includes('item.kind==="meal"&&item.date===today'));
 assert.ok(app.includes('data-go="schedule"')&&app.includes('data-go="nutrition"')&&app.includes('data-go="workout"'));
 assert.ok(html.includes('id="dashboard-root"'));
 assert.ok(css.includes(".dashboard-metrics")&&css.includes(".dashboard-agenda"));
});

test("Settings provide persistent user-selectable accent colour palettes", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const css=await read("../styles/app.css");
 assert.ok(app.includes('accentColor:"blue"'));
 assert.ok(app.includes('dataset.accent=savedPreferences.accentColor||"blue"'));
 assert.ok(app.includes('accentColor.value=savedPreferences.accentColor||"blue"'));
 assert.ok(app.includes('accentColor:accentColor.value'));
 assert.ok(html.includes('id="preference-accent-color"'));
 for(const palette of ["blue","violet","green","orange"])assert.ok(css.includes('data-accent="'+palette+'"'),"Missing accent palette "+palette);
});

test("Training cues respect saved preferences and are connected to timed training phases", async () => {
 const cues=await read("../src/modules/training-cues.js");
 const kegel=await read("../src/modules/kegel.js");
 const edging=await read("../src/modules/edging.js");
 const workout=await read("../src/modules/workout.js");
 const worker=await read("../service-worker.js");
 assert.ok(cues.includes('getRecord("settings","preferences")'));
 assert.ok(cues.includes('getRecord("settings","edging-audio")'));
 assert.ok(cues.includes("AudioContextClass") && cues.includes("SpeechSynthesisUtterance") && cues.includes("navigator.vibrate"));
 assert.ok(kegel.includes("playKegelPhaseCue(active.phase)") && cues.includes("playKegelPhaseCue") && cues.includes("squeezing?[880,1108.73,1396.91]:[392,311.13,261.63]"),"Kegel phases should use ascending higher squeeze chimes and descending lower release chimes");
 assert.ok(edging.includes('playTrainingCue("Rest phase",{area:"edging"})') && edging.includes('playTrainingCue("Active phase",{area:"edging"})'));
 assert.ok(workout.includes('playTrainingCue("Rest period complete.'));
 assert.ok(workout.includes('tone:phase.label==="Lower"?"lower":"lift"'),"Tempo coaching should cue both lowering and lifting phases");
 assert.ok(cues.includes('tone==="lower"?520:tone==="lift"?820'),"Lowering and lifting cues should use distinct pitches");
 assert.ok(worker.includes('"./src/modules/training-cues.js"'));
});

test("Kegel Centre includes separate strengthening and relaxation flows with local history", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  const moduleSource = await read("../src/modules/kegel.js");
  const styles = await read("../styles/app.css");
  assert.ok(app.includes('import { renderKegel } from "./modules/kegel.js"') && app.includes('if(name==="kegel")') && app.includes("await renderKegel(root)") && app.includes("await renderEdging(personalRoot)") && app.includes(".__startMode=options.trainingLaunch?.startMode"), "Kegel and embedded Personal Training modules should be connected to app navigation");
  assert.ok(html.includes('id="kegel-root"'), "Kegel screen should provide a module mount point");
  for (const setting of ["longHold","longRelease","longReps","quickSqueeze","quickRelease","quickReps","relaxSeconds"]) assert.ok(moduleSource.includes(setting), "Kegel settings should include "+setting);
  assert.ok(moduleSource.includes('startSession("strength")') && moduleSource.includes('startSession("relax")'), "Strengthening and relaxation should be separate session types");
  assert.ok(moduleSource.includes('kind:"session"') && moduleSource.includes('putRecord("kegel"'), "Completed sessions and settings should be stored locally");
  assert.ok(moduleSource.includes('getRecord("kegel","active-session")'), "An interrupted session should be recoverable");
  assert.ok(moduleSource.includes("active.pendingCompletion") && moduleSource.includes('await putRecord("kegel",active.pendingCompletion)'), "A completed session must be written before the active record is removed");
  assert.ok(moduleSource.includes("active.finishing=false") && moduleSource.includes("Boolean(s.pendingCompletion)"), "A pending completed session must remain retryable after reopening and rebuild its retry controls");
  assert.ok(moduleSource.includes('id="kegel-save-retry"') && moduleSource.includes('addEventListener("click",()=>void finishSession())'), "A failed completed-session save must be retryable");
  assert.ok(moduleSource.includes('Stop if you experience pain') && moduleSource.includes('3–4 days per week'), "The section should include approved safety guidance");
  assert.ok(styles.includes(".kegel-countdown") && styles.includes(".kegel-history"), "Kegel controls should have dedicated responsive styles");
});


test("Kegel active sessions pause safely when the app is hidden", async () => {
  const moduleSource = await read("../src/modules/kegel.js");
  assert.ok(moduleSource.includes('document.addEventListener("visibilitychange"'), "Kegel timer should respond to app visibility changes");
  assert.ok(moduleSource.includes('if(document.hidden&&!active.paused)'), "An active Kegel session should pause when the app is hidden");
  assert.ok(moduleSource.includes('window.addEventListener("optimum-form-screen-change"') && moduleSource.includes('event.detail?.previous!=="kegel"'), "Leaving Kegel Training must pause the session and release the screen wake lock");
  assert.ok(moduleSource.includes('await persistActive()'), "The paused session state should be saved locally");
});


test("Kegel Centre provides separate 30-day progress summaries and compact four-week trends", async () => {
  const moduleSource = await read("../src/modules/kegel.js");
  const styles = await read("../styles/app.css");
  assert.ok(moduleSource.includes("function buildProgress(history)"), "Kegel progress should be calculated from completed local sessions");
  assert.ok(moduleSource.includes('const progress=buildProgress(history),recentHistory=progress.recent'), "Detailed history should be limited to the recent 30-day window");
  assert.ok(moduleSource.includes('My Progress · Last 30 days'), "A dedicated recent progress summary should be visible");
  assert.ok(moduleSource.includes("progress.strength.count") && moduleSource.includes("progress.relaxation.count"), "Strengthening and relaxation must remain separate");
  assert.ok(moduleSource.includes("Four-week trend") && moduleSource.includes("progress.weeks.map"), "Compact weekly trends should be shown");
  assert.ok(moduleSource.includes("More time or more repetitions are not automatically better"), "Progress must not imply that higher volume is inherently better");
  assert.ok(styles.includes(".kegel-progress-summary") && styles.includes(".kegel-week-trend"), "Kegel progress should have responsive summary styles");
});


test("Edging Training Centre implements measured active/rest timing and excludes the initial period", async () => {
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  const moduleSource = await read("../src/modules/edging.js");
  const styles = await read("../styles/app.css");
  assert.ok(app.includes('import { renderEdging, lockEdgingPrivacy } from "./modules/edging.js"'), "Edging module should be connected to the app");
  assert.ok(app.includes('if(name==="edging") runSectionRenderer(renderEdging,main.querySelector("#edging-root"),"Personal Training")'), "Edging screen should render its module");
  assert.ok(html.includes('id="edging-root"'), "Edging screen should provide a module mount point");
  assert.ok(moduleSource.includes('phase:"initial"') && moduleSource.includes("beginMeasuredRest"), "The initial period should precede the measured session");
  assert.ok(moduleSource.includes('session.phase==="initial"?elapsed(session.phaseStartedAt):0'), "The initial period should have a visible timer while remaining excluded from measurements");
  assert.ok(moduleSource.includes("session.measured=true"), "The first Stop action should begin measurement and rest");
  assert.ok(moduleSource.includes("session.activeSeconds+=elapsed(session.phaseStartedAt)"), "Active periods should be accumulated only when stopped");
  assert.ok(moduleSource.includes("session.restSeconds+=elapsed(session.phaseStartedAt)"), "Rest periods should be accumulated only when resumed");
  assert.ok(moduleSource.includes("trainingSeconds:result.active+result.rest"), "Total measured time should exclude the initial period");
  assert.ok(moduleSource.includes('document.addEventListener("visibilitychange"') && moduleSource.includes("Incomplete sessions are not saved.") && moduleSource.includes("session=null"), "Interrupted sessions should be discarded, not resumed");
  assert.ok(moduleSource.includes("Incomplete sessions are discarded if interrupted"), "The user should be told that incomplete sessions are discarded");
  assert.ok(styles.includes(".edging-session") && styles.includes(".edging-live-stats"), "The timer should have responsive dedicated styling");
});


test("Edging Training Centre stores only completed measured sessions and supports individual deletion", async () => {
  const moduleSource = await read("../src/modules/edging.js");
  assert.ok(moduleSource.includes('kind:"session"') && moduleSource.includes('putRecord("edging",completed)'), "Only a completed session should be persisted");
  assert.ok(moduleSource.includes('if(completed.activeSeconds>0||completed.restSeconds>0)'), "An unmeasured initial period should not create a history entry");
  assert.ok(moduleSource.includes('data-delete-edging'), "Completed sessions should be individually deletable");
  assert.ok(moduleSource.includes('getRecord("edging","quick-start")'), "Edging Quick Start preferences should persist locally");
});


test("Edging Training Centre includes separate 30-day progress totals and four-week trends", async () => {
  const moduleSource = await read("../src/modules/edging.js");
  const styles = await read("../styles/app.css");
  assert.ok(moduleSource.includes("function buildProgress(history)"), "Edging progress should be calculated from completed sessions");
  assert.ok(moduleSource.includes("My Progress · Last 30 days"), "A 30-day progress summary should be available");
  assert.ok(moduleSource.includes("progress.active") && moduleSource.includes("progress.rest"), "Active and rest totals should remain separate");
  assert.ok(moduleSource.includes("Four-week trend") && moduleSource.includes("progress.weeks.map"), "Compact four-week trends should be available");
  assert.ok(moduleSource.includes("There is no target to maximize either value"), "Progress must not encourage maximizing active or rest time");
  assert.ok(styles.includes(".edging-progress-summary") && styles.includes(".edging-week-trend"), "Edging progress should have responsive styles");
});


import { buildAbilityChallenge, summarizeChallengeAttempt } from "../src/modules/edging-challenge.js";

test("Edging Ability Challenge waits for 15 regular completed sessions", () => {
  const result=buildAbilityChallenge(Array.from({length:14},(_,index)=>({kind:"session",completedAt:new Date(Date.UTC(2026,0,index+1)).toISOString(),activeSeconds:60,restSeconds:120,cycles:3})),[]);
  assert.equal(result.available,false);
  assert.equal(result.regularCount,14);
  assert.equal(result.targets,null);
});

test("Edging Ability Challenge uses the latest 15 regular sessions and all retained attempts", () => {
  const regular=Array.from({length:20},(_,index)=>({kind:"session",completedAt:new Date(Date.UTC(2026,0,index+1)).toISOString(),activeSeconds:index<5?100:50,restSeconds:100,cycles:4}));
  const attempts=[{kind:"challenge-attempt",activeSeconds:80,restSeconds:70,cycles:9},{kind:"challenge-attempt",activeSeconds:100,restSeconds:90,cycles:8}];
  const result=buildAbilityChallenge(regular,attempts);
  assert.equal(result.available,true);
  assert.equal(result.regularCount,15);
  assert.equal(result.attemptCount,2);
  assert.equal(result.targets.activeSeconds,60);
  assert.equal(result.targets.restSeconds,96);
  assert.equal(result.targets.cycles,4);
});

test("Edging Ability Challenge enforces the safe minimum rest target and summarizes each attempt", () => {
  const regular=Array.from({length:15},(_,index)=>({kind:"session",completedAt:new Date(Date.UTC(2026,0,index+1)).toISOString(),activeSeconds:20,restSeconds:10,cycles:2}));
  const {targets}=buildAbilityChallenge(regular,[]);
  assert.equal(targets.restSeconds,30);
  const summary=summarizeChallengeAttempt({activeSeconds:30,restSeconds:25,cycles:2,completedAt:"2026-02-01T00:00:00.000Z"},targets);
  assert.deepEqual(summary.results,{activeMet:true,restMet:true,cyclesMet:true});
  assert.equal(summary.completedTargets,3);
  assert.equal(summary.targets.restSeconds,30);
});


test("Edging Ability Challenge is always visible and only unlocks after the regular-session baseline", async () => {
 const source=await read("../src/modules/edging.js");
 const styles=await read("../styles/app.css");
 assert.ok(source.includes('class="kegel-panel edging-challenge-card"'),"The challenge card should be prominent in the Edging Centre");
 assert.ok(source.includes('id="edging-challenge-start"')&&source.includes("challenge.available?'':'disabled'"),"The Challenge control should remain visible but disabled until eligible");
 assert.ok(source.includes('buildAbilityChallenge(history,attempts)'),"Eligibility and targets should use regular sessions and saved attempts");
 assert.ok(styles.includes(".edging-challenge-card")&&styles.includes(".edging-challenge-targets"),"Challenge status and targets should be styled for mobile");
});

test("Edging challenge attempts are retained separately from regular sessions and can be deleted", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes('kind:"challenge-attempt"'),"Challenge attempts should use a separate record type");
 assert.ok(source.includes('data-delete-challenge'),"Individual challenge attempts should be deletable");
 assert.ok(source.includes("Future benchmarks will be recalculated"),"Deleting an attempt should communicate that benchmarks recalculate");
 assert.ok(source.includes('session.mode==="challenge"'),"Challenge completion should follow its own save path");
 assert.ok(source.includes("previousComparison"),"Each attempt should retain a comparison with the previous attempt");
 assert.ok(source.includes("Challenge history"),"Saved challenge summaries should be displayed separately");
});


test("Edging privacy PIN uses a salted PBKDF2 hash and verifies without storing the PIN", async () => {
 const {webcrypto}=await import("node:crypto");
 globalThis.crypto ||= webcrypto;
 const {createPrivacyCredential,verifyPrivacyCredential}=await import("../src/modules/edging-privacy.js");
 const credential=await createPrivacyCredential("482915");
 assert.equal(typeof credential.salt,"string");
 assert.equal(typeof credential.hash,"string");
 assert.notEqual(credential.hash,"482915");
 assert.equal(credential.iterations,210000);
 assert.equal(await verifyPrivacyCredential("482915",credential),true);
 assert.equal(await verifyPrivacyCredential("482916",credential),false);
 await assert.rejects(()=>createPrivacyCredential("123"),/six-digit PIN/i);
});

test("Edging privacy lock conceals the section on background and when navigating away", async () => {
 const source=await read("../src/modules/edging.js");
 const app=await read("../src/app.js");
 assert.ok(source.includes("function renderPrivacyLock"),"Locked state should replace the training UI");
 assert.ok(source.includes("verifyPrivacyCredential(pin,privacy.credential)"),"Unlock requires verifying the stored credential");
 assert.ok(source.includes("document.hidden"),"Backgrounding should trigger concealment");
 assert.ok(source.includes("Your private section is concealed."),"Background app snapshots should not show training details");
 assert.ok(source.includes("The section conceals itself when the app is backgrounded or you leave this section"),"The privacy scope should be explained");
 assert.ok(source.includes("does not encrypt the underlying browser database"),"The access lock must not be misrepresented as database encryption");
 assert.ok(app.includes("lockEdgingPrivacy()"),"Leaving the Edging section should lock it again");
});


test("Edging has separate locally saved audio preferences with honest playback status", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes('getRecord("settings","edging-audio")'),"Edging audio preferences should load independently");
 assert.ok(source.includes('id:"edging-audio",value:audioPrefs'),"Edging audio preferences should save locally");
 for(const id of ["edging-audio-subtle","edging-audio-spoken","edging-audio-vibration"])assert.ok(source.includes(id),`missing Edging audio preference ${id}`);
 assert.ok(source.includes("Playback depends on browser and device support"),"Playback limitations should be described accurately");
 const cues=await read("../src/modules/training-cues.js");
 assert.ok(cues.includes("export async function playTrainingCue"),"Audio cues should be connected to session transitions");
});


test("Edging relaxation is an independent pausable timer with separate history", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes('kind:"relaxation"'),"Relaxation records must use a separate type");
 assert.ok(source.includes('id:"edging-relaxation-"+crypto.randomUUID()'),"Relaxation sessions should have unique records");
 assert.ok(source.includes("relaxationRemaining()")&&source.includes('id="edging-relax-toggle"'),"The relaxation timer should support pause and resume");
 assert.ok(source.includes('id="edging-relax-end"'),"The user should be able to end relaxation");
 assert.ok(source.includes('data-delete-relax'),"Relaxation history entries should be individually deletable");
 assert.ok(source.includes("Relaxation is tracked separately and never contributes to training or challenge benchmarks"),"Relaxation must not affect training metrics");
 assert.ok(source.includes('minutes<1||minutes>30'),"Relaxation duration should be bounded");
});

test("Edging offers an optional user-opened Training Guide and session check-in", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(/<details class="kegel-panel edging-guide"[^>]*>/.test(source),"Training Guide should be optional and user-opened");
 for(const topic of ["Session flow and controls","Timing and measurements","Ability Challenge","Progress and trends","Privacy and data","Comfort and safety"])assert.ok(source.includes(topic),`missing guide topic: ${topic}`);
 assert.ok(source.includes("Optional session check-in"),"Completed regular sessions should offer an optional reflection");
 assert.ok(source.includes("checkIn:{feeling:"),"Check-in answers should be stored with the session record");
 assert.ok(source.includes('maxlength="1000"'),"Notes should have a sensible size limit");
 assert.ok(source.includes("Check-in skipped."),"Skipping the check-in should remain available");
});


test("Edging encrypted backups use AES-GCM and require the passphrase to restore", async () => {
 const source=await read("../src/modules/edging-backup.js");
 assert.ok(source.includes("MAX_BACKUP_FILE_BYTES=25*1024*1024"),"Edging backups should have the same 25 MB safety limit as general backups");
 assert.ok(source.includes("larger than the 25 MB safety limit"),"Oversized envelopes should be rejected before hex decoding");
 const {webcrypto}=await import("node:crypto");
 globalThis.crypto ||= webcrypto;
 const {encryptEdgingBackup,decryptEdgingBackup}=await import("../src/modules/edging-backup.js");
 const payload={app:"Optimum Form",section:"Edging",version:1,records:[{id:"session-1",kind:"session",activeSeconds:30}],audio:{subtle:true}};
 const envelope=await encryptEdgingBackup(payload,"a long private backup phrase");
 assert.equal(envelope.cipher,"AES-256-GCM");
 assert.equal(envelope.kdf,"PBKDF2-SHA-256");
 assert.ok(!JSON.stringify(envelope).includes("session-1"),"The exported envelope must not expose record contents");
 assert.deepEqual(await decryptEdgingBackup(envelope,"a long private backup phrase"),payload);
 await assert.rejects(()=>decryptEdgingBackup(envelope,"incorrect backup phrase"),/Unable to decrypt/i);
 await assert.rejects(()=>encryptEdgingBackup(payload,"short"),/12 characters/i);
 const oversized={...envelope,ciphertext:"0".repeat(26*1024*1024)};
 await assert.rejects(()=>decryptEdgingBackup(oversized,"a long private backup phrase"),/25 MB safety limit/i);
 const duplicatePayload={...payload,records:[{id:"same",kind:"session"},{id:"same",kind:"challenge"}]};
 const duplicateEnvelope=await encryptEdgingBackup(duplicatePayload,"a long private backup phrase");
 await assert.rejects(()=>decryptEdgingBackup(duplicateEnvelope,"a long private backup phrase"),/Backup records are invalid/i);
});

test("Edging UI provides encrypted backup, merge/replace restore and permanent delete-all", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes("encryptEdgingBackup")&&source.includes("decryptEdgingBackup"),"The UI should use authenticated encryption for backup and restore");
 assert.ok(source.includes('id="edging-backup-mode"')&&source.includes('value="merge"')&&source.includes('value="replace"'),"Restore should offer merge and replace");
 assert.ok(source.includes('id="edging-delete-all"'),"A separate Delete All Edging Data action should be available");
 assert.ok(source.includes("window.confirm(")&&source.includes('deleteRecord("settings","edging-privacy")'),"Permanent deletion should require confirmation and clear Edging privacy settings");
 assert.ok(source.includes("Your device privacy PIN was not changed"),"The local PIN should remain device-specific and not be restored from backup");
 assert.ok(source.includes("file.size>25*1024*1024"),"Oversized files should be rejected before reading them");
 assert.ok(source.includes("Restore cancelled. No Personal Training records were changed."),"Cancelling replacement should clear the sensitive form by rerendering without changing records");
});

test("Edging background concealment interrupts both training and relaxation timers", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes("if(session||relaxation){stopClock();session=null;relaxation=null;"),"Backgrounding should stop and discard either active timer");
});


test("Edging displays saved private check-in reflections in the matching session history", async () => {
 const source=await read("../src/modules/edging.js");
 assert.ok(source.includes('item.checkIn?'),"Session history should expose saved reflections");
 assert.ok(source.includes('esc(item.checkIn.note)'),"User-entered notes must be escaped before display");
});


import { buildProgressSnapshot } from "../src/modules/progress.js";

test("My Progress aggregates existing records without combining separate training areas", () => {
 const start=new Date("2026-05-01T00:00:00");
 const end=new Date("2026-05-31T23:59:59");
 const window={start,end};
 const result=buildProgressSnapshot({
  workouts:[{id:"w1",kind:"session",completedAt:"2026-05-10T12:00:00Z",durationMinutes:40,totalSets:8,entries:[{sets:[{reps:10},{reps:8}]}]}],
  nutrition:[{id:"m1",kind:"meal",date:"2026-05-10",values:{calories:500,protein:30}},{id:"m2",kind:"meal",date:"2026-05-10",values:{calories:250}}],
  kegel:[{id:"k1",kind:"session",mode:"strength",completedAt:"2026-05-11T12:00:00Z",durationSeconds:90},{id:"k2",kind:"session",mode:"relax",completedAt:"2026-05-12T12:00:00Z",durationSeconds:60}],
  edging:[{id:"e1",kind:"session",completedAt:"2026-05-13T12:00:00Z",activeSeconds:120,restSeconds:240},{id:"e2",kind:"challenge-attempt",completedAt:"2026-05-14T12:00:00Z",activeSeconds:100,restSeconds:200},{id:"e3",kind:"relaxation",completedAt:"2026-05-15T12:00:00Z",durationSeconds:300}],
  schedule:[{id:"s1",kind:"activity",category:"workout",completedDates:["2026-05-16","2026-04-30"]}],
  progress:[{id:"a1",kind:"fitness-assessment",recordedAt:"2026-05-17T12:00:00Z",values:{pushUps:12}},{id:"archive",kind:"workout-monthly-summary",month:"2026-04",sessions:4,totalSets:20}]
 },window);
 assert.equal(result.workout.sessions,1);
 assert.equal(result.workout.sets,8);
 assert.equal(result.workout.reps,18);
 assert.equal(result.workout.archivedSessions,4);
 assert.equal(result.nutrition.meals,2);
 assert.equal(result.nutrition.days,1);
 assert.equal(result.nutrition.totals.calories,750);
 assert.equal(result.kegel.strength,1);
 assert.equal(result.kegel.relax,1);
 assert.equal(result.edging.sessions,1);
 assert.equal(result.edging.challenges,1);
 assert.equal(result.edging.relaxations,1);
 assert.equal(result.activity.completed,1);
 assert.equal(result.fitness.latest.values.pushUps,12);
});

test("My Progress counts only explicitly opted-in completed schedule time as physical activity",()=>{
 const window={start:new Date("2026-05-01T00:00:00"),end:new Date("2026-05-31T23:59:59")};
 const result=buildProgressSnapshot({schedule:[
  {id:"opt-in",kind:"activity",category:"personal",duration:35,countsAsPhysicalActivity:true,completedDates:["2026-05-04","2026-05-08"]},
  {id:"not-opted",kind:"activity",category:"work",duration:480,completedDates:["2026-05-04"]},
  {id:"skipped-only",kind:"activity",category:"workout",duration:45,countsAsPhysicalActivity:true,completedDates:[]},
  {id:"no-duration",kind:"activity",category:"recovery",countsAsPhysicalActivity:true,completedDates:["2026-05-10"]}
 ]},window);
 assert.equal(result.activity.completed,4,"general activity history remains unchanged");
 assert.equal(result.activity.physical.completed,3,"only opted-in completed occurrences count");
 assert.equal(result.activity.physical.minutes,70,"scheduled minutes are summed; missing durations add no invented time");
 assert.deepEqual(result.activity.physical.byCategory,[["personal",2],["recovery",1]]);
 assert.equal(result.activity.physical.weeks.reduce((sum,item)=>sum+item.count,0),3);
 assert.equal(result.activity.physical.minutesTrend.reduce((sum,item)=>sum+(item.value||0),0),70,"trend buckets should show scheduled minutes, not just activity counts");
 assert.ok(result.activity.physical.minutesTrend.every(item=>item.value!=null),"empty periods should have an explicit zero-minute value");
});
test("Schedule activities make physical-activity progress explicitly optional",async()=>{
 const source=await read("../src/modules/schedule.js");
 const progress=await read("../src/modules/progress.js");
 assert.ok(source.includes('name="countsAsPhysicalActivity"'),"The user must opt in per activity");
 assert.ok(source.includes("countsAsPhysicalActivity:fields.countsAsPhysicalActivity.checked"),"The choice must be saved with the activity");
 assert.ok(source.includes("Boolean(existing.countsAsPhysicalActivity)"),"Date-specific edits must preserve inherited opt-in state");
 assert.ok(progress.includes("countsAsPhysicalActivity===true"),"Only explicitly opted-in activities should contribute");
 assert.ok(progress.includes("not measured exercise time"),"Estimated scheduled minutes must be clearly disclosed");
});

test("My Progress visualizes opt-in scheduled physical minutes over the selected trend period",async()=>{
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes("minutesTrend:trendBuckets"),"Physical activity needs minute-based trend buckets");
 assert.ok(source.includes("physicalMinutesTrendMarkup(activity.physical.minutesTrend)"),"The chart should display scheduled minutes, not occurrence counts");
 assert.ok(source.includes("scheduled minutes"),"The chart must label minutes accurately");
});

test("My Progress is connected to navigation and provides independent date ranges", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const source=await read("../src/modules/progress.js");
 const styles=await read("../styles/app.css");
  assert.ok(/import\s*\{[^}]*\brenderProgress\b[^}]*\}\s*from\s*["']\.\/modules\/progress\.js["']/.test(app)&&app.includes('if(name==="progress") runSectionRenderer(renderProgress,main,"My Progress","progress")'),"Progress should render from the main navigation");
 assert.ok(html.includes('id="progress-root"'),"The progress screen should have a module mount point");
 for(const label of ['Last 7 days','Last 30 days','Last 90 days','All recorded time','Choose dates'])assert.ok(source.includes(label),"Missing period choice: "+label);
 for(const area of ['Workout Progress','Fitness & Ability','Recovery & Readiness','Nutrition','Training Development','Activity & Consistency'])assert.ok(source.includes(area),"Missing progress area: "+area);
 assert.ok(source.includes("There is no combined score")&&source.includes("does not create duplicate history"),"Progress should remain separate and read-only");
 assert.ok(styles.includes(".progress-centre")&&styles.includes(".progress-week-trend"),"Progress should have responsive styles");
});


test("My Progress supports daily, weekly and monthly trend groupings across all six areas", async () => {
 const source=await read("../src/modules/progress.js");
 const styles=await read("../styles/app.css");
 assert.ok(source.includes('selectedTrend="weekly"'),"Weekly should be the initial trend grouping");
 assert.ok(source.includes('selectedTrend==="daily"')&&source.includes('selectedTrend==="monthly"'),"Daily and monthly groupings should be supported");
 assert.ok(source.includes('id="progress-trend"')&&source.includes('option value="daily"')&&source.includes('option value="monthly"'),"The user should be able to change trend grouping");
 for(const phrase of ['weeks:trendBuckets(kegelSessions','weeks:trendBuckets(edgingSessions','weeks:trendBuckets(completedSchedule','weeks:trendBuckets(assessments','weeks:trendBuckets(entries'])assert.ok(source.includes(phrase),"Missing trend series: "+phrase);
 assert.ok(source.includes('trendMarkup(readiness.weeks)')&&source.includes('trendMarkup(activity.weeks)'),"Readiness and activity should also show separate trends");
 assert.ok(styles.includes(".progress-trend-filter"),"The trend selector should be styled");
});


test("My Progress keeps recovery check-in observations separate and explicit", () => {
 const window={start:new Date("2026-05-01T00:00:00"),end:new Date("2026-05-31T23:59:59")};
 const result=buildProgressSnapshot({workouts:[
  {id:"r1",kind:"session",completedAt:"2026-05-10T12:00:00Z",readiness:{energy:"low",soreness:"high",recovery:"need-rest"}},
  {id:"r2",kind:"session",completedAt:"2026-05-11T12:00:00Z",readiness:{energy:"normal",soreness:"mild",recovery:"ready"}},
  {id:"r3",kind:"session",completedAt:"2026-05-12T12:00:00Z",readiness:null}
 ]},window);
 assert.equal(result.readiness.count,2);
 assert.equal(result.readiness.lowEnergy,1);
 assert.equal(result.readiness.highSoreness,1);
 assert.equal(result.readiness.needRecovery,1);
});


test("My Progress shows separate dated fitness measurement histories", async () => {
 const source=await read("../src/modules/progress.js");
 const styles=await read("../styles/app.css");
 assert.ok(source.includes("assessmentTimelineMarkup(fitness.history,unit)"),"Fitness assessments should show measurement history");
 for(const key of ["pushUps","squats","plankSeconds","balanceSeconds","bodyweight","waist"])assert.ok(source.includes('["'+key+'"'),"Missing assessment timeline for "+key);
 assert.ok(source.includes('slice(0,6)'),"Measurement history should remain compact");
 assert.ok(styles.includes(".assessment-timeline-grid"),"Measurement timelines should be styled responsively");
});


test("My Progress Nutrition uses the current trend renderer", async () => {
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes("trendMarkup(food.weeks)"),"Nutrition should render its selected trend buckets");
 assert.ok(!source.includes("weekMarkup("),"No stale weekMarkup calls should remain");
});


test("My Progress calculates separate nutrient trends without filling unknown values", () => {
 const window={start:new Date("2026-05-01T00:00:00"),end:new Date("2026-05-03T23:59:59")};
 const result=buildProgressSnapshot({nutrition:[
  {id:"m1",kind:"meal",date:"2026-05-01",values:{calories:500,protein:30,water:null}},
  {id:"m2",kind:"meal",date:"2026-05-01",values:{calories:250,protein:null,water:200}},
  {id:"m3",kind:"meal",date:"2026-05-03",values:{calories:400,protein:25}}
 ]},window);
 assert.equal(result.nutrition.trends.calories.length,1);
 assert.equal(result.nutrition.trends.calories[0].value,1150);
 assert.equal(result.nutrition.trends.protein[0].value,55);
 assert.equal(result.nutrition.trends.water[0].value,200);
 assert.equal(result.nutrition.averages.calories,575,"Calories should average across two dates with recorded values");
 assert.equal(result.nutrition.averages.protein,27.5,"A missing protein value on one meal must not count as zero");
 assert.equal(result.nutrition.averageDays.water,1,"Water averages should use only dates with a recorded water value");
 assert.equal(result.nutrition.averages.water,200);
 assert.ok(!("value" in result.nutrition.weeks[0]),"Meal-count trends should remain distinct from nutrient totals");
});

test("My Progress renders separate nutrient trend cards with units and unknown-value disclosure", async () => {
 const source=await read("../src/modules/progress.js");
 const styles=await read("../styles/app.css");
 assert.ok(source.includes("nutrientTrendMarkup(food.trends,food.totals)"),"Nutrition should show nutrient-specific trends");
 assert.ok(source.includes("blank nutrient values are not estimated"),"Unknown values must remain explicit");
 assert.ok(styles.includes(".nutrient-trend-grid"),"Nutrient trend cards should have responsive styling");
});


test("General Backup & Restore is connected to Settings and covers all app stores", async () => {
 const app=await read("../src/app.js"),html=await read("../index.html"),source=await read("../src/modules/backup.js"),db=await read("../src/core/database.js"),css=await read("../styles/app.css");
 assert.ok(app.includes('import { renderBackup } from "./modules/backup.js"')&&app.includes('renderBackup(main.querySelector("#backup-root"))'));
 assert.ok(html.includes('id="backup-root"'));
 for(const store of ["settings","workouts","schedule","nutrition","kegel","edging","progress"])assert.ok(db.includes('"'+store+'"'),"Missing backup store "+store);
 assert.ok(source.includes('format:"optimum-form-app-backup"')&&source.includes('AES-256-GCM')&&source.includes('PBKDF2-SHA-256'));
 assert.ok(source.includes("Secure encryption is unavailable. Open Optimum Form from its HTTPS address in Safari"),"Export should explain secure-context requirements before requesting random values");
 assert.ok(source.includes('!["edging-privacy","photo-library-privacy"].includes(record.id)'),"Device privacy lock must not be exported");
 assert.ok(source.includes('Merge — keep existing records')&&source.includes('Replace — restore backup contents'));
 assert.ok(source.includes("restoreRecords(payload.records,mode)")&&source.includes("25*1024*1024"));
 assert.ok(source.includes('id="app-backup-passphrase-confirm"'),"Backup creation should ask users to confirm their passphrase");
 assert.ok(source.includes("passphrase.value!==passphraseConfirm.value"),"Mismatched passphrases must block backup creation");
 assert.ok(source.includes("passphraseConfirm.value=\"\""),"The confirmation field should clear after the export attempt");
 assert.ok(source.includes('finally{passphrase.value="";passphraseConfirm.value="";exportButton.disabled=false;}'),"Both export passphrase fields should clear after the attempt");
 assert.ok(source.includes(`finally{passphrase.value="";passphraseConfirm.value="";fileInput.value="";importButton.disabled=false;}`),"Selected backup file and passphrase should clear after restore attempt");
 assert.ok(source.includes(`if(file.size>MAX_BACKUP_FILE_BYTES){passphrase.value="";passphraseConfirm.value="";fileInput.value="";status.textContent=`),"Oversized selected files must be cleared before returning");
 assert.ok(source.includes(`if(!file){passphrase.value="";passphraseConfirm.value="";status.textContent="Choose a backup file first. The passphrase was cleared.";return;}`),"Restore passphrase should clear when no file is selected");
 assert.ok(source.includes('finally{passphrase.value="";passphraseConfirm.value="";fileInput.value="";importButton.disabled=false;}'),"Selected backup file should clear after the restore attempt");
 assert.ok(css.includes(".backup-centre")&&css.includes(".backup-status"));
});

test("Database restore validates records, supports merge and replace, and preserves device privacy lock", async () => {
 const db=await read("../src/core/database.js");
 assert.ok(db.includes('export async function restoreRecords(recordsByStore, mode = "merge")'));
 assert.ok(db.includes('["merge", "replace"].includes(mode)'));
 assert.ok(db.includes('["edging-privacy","photo-library-privacy"].includes(record.id)'));
 assert.ok(db.includes("devicePrivacy")&&db.includes("store.getAllKeys()")&&db.includes("store.clear()"));
});


test("General app backup encrypts and decrypts all-store payloads with a passphrase", async () => {
 const { webcrypto } = await import("node:crypto");
 if (!globalThis.crypto) Object.defineProperty(globalThis,"crypto",{value:webcrypto,configurable:true});
 const { encryptAppBackup, decryptAppBackup } = await import("../src/modules/backup.js");
 const payload={app:"Optimum Form",version:1,records:{settings:[],workouts:[{id:"w1",kind:"session"}],schedule:[],nutrition:[],kegel:[],edging:[],progress:[]}};
 const envelope=await encryptAppBackup(payload,"correct horse battery");
 assert.equal(envelope.format,"optimum-form-app-backup");
 assert.equal(envelope.cipher,"AES-256-GCM");
 const restored=await decryptAppBackup(envelope,"correct horse battery");
 assert.deepEqual(restored.records.workouts,payload.records.workouts);
 await assert.rejects(()=>decryptAppBackup(envelope,"incorrect passphrase"),/Unable to decrypt/);
});

test("General app backup rejects unsupported or malformed encrypted envelopes", async () => {
 const { decryptAppBackup } = await import("../src/modules/backup.js");
 await assert.rejects(()=>decryptAppBackup({format:"wrong",version:1},"long enough passphrase"),/not a supported/);
});


test("General backup preview reports per-store counts without exposing record contents",async()=>{
 const {summarizeBackupContents}=await import("../src/modules/backup.js");
 const records={settings:[{id:"theme"}],workouts:[{id:"w1"},{id:"w2"}],schedule:[],nutrition:[{id:"meal"}],kegel:[],edging:[],progress:[{id:"photo"}]};
 const preview=summarizeBackupContents(records);
 assert.equal(preview.total,5);
 assert.deepEqual(preview.counts,{settings:1,workouts:2,schedule:0,nutrition:1,kegel:0,edging:0,progress:1});
 assert.deepEqual(summarizeBackupContents({}).counts,{settings:0,workouts:0,schedule:0,nutrition:0,kegel:0,edging:0,progress:0});
});
test("Backup restore verifies and decrypts the selected file before offering destructive replacement",async()=>{
 const source=await read("../src/modules/backup.js");
 const decrypt=source.indexOf("const payload=await decryptAppBackup");
 const confirm=source.indexOf('if(mode==="replace"&&!window.confirm');
 const restore=source.indexOf("const result=await restoreRecords");
 assert.ok(decrypt>=0&&confirm>decrypt&&restore>confirm,"A replacement must only be offered after successful decryption and preview");
 assert.ok(source.includes("summarizeBackupContents(payload.records)")&&source.includes("Backup verified"));
 assert.ok(source.includes("Created: "+'"+createdLabel'),"Confirmation should identify the backup creation date");
});

test("Service worker pre-caches the complete local module graph for offline startup", async () => {
 const sw=await read("../service-worker.js");
 for(const path of ["src/modules/workout.js","src/modules/intelligent-workout-adjustments.js","src/modules/schedule.js","src/modules/reminders.js","src/modules/nutrition.js","src/modules/recipe-centre.js","src/modules/kegel.js","src/modules/edging.js","src/modules/edging-challenge.js","src/modules/edging-privacy.js","src/modules/edging-backup.js","src/modules/progress.js","src/modules/backup.js","src/modules/training-cues.js","src/modules/screen-wake.js","src/modules/weekly-planner.js","src/modules/coach-plan-import.js","src/data/foods.js","src/core/database.js"])assert.ok(sw.includes('"./'+path+'"'),"Offline shell is missing "+path);
 assert.ok(sw.includes("optimum-form-shell-v254"),"The cache version should change when the app shell expands");
 assert.ok(sw.includes("./styles/app.css?v=112"),"The stylesheet cache version should change with the storage meter styles");
 assert.ok(sw.includes("event.waitUntil(networkFetch.then(() => undefined).catch(() => undefined))")&&sw.includes("if (cached) return cached;")&&sw.includes(".catch(() => networkFetch)"),"A failed network refresh should fall back to the cached response without an unhandled rejection");
 assert.ok(sw.includes(".catch(() => {})"),"Cache refresh write failures should not create unhandled promise rejections");
});


test("Schedule supports every-two-weeks recurrence anchored to the original start date", async () => {
 const source=await read("../src/modules/schedule.js");
 assert.ok(source.includes('value="biweekly"')&&source.includes("Every 2 weeks"),"The recurrence selector should offer a two-week interval");
 assert.ok(source.includes('item.repeat==="biweekly"?2:1'),"Biweekly occurrences should use a two-week interval");
 assert.ok(source.includes('elapsedDays%7===0'),"Recurring dates should stay aligned to the original weekday");
 assert.ok(source.includes('item.repeat!=="none"'),"Recurring controls should apply to both weekly and biweekly activities");
});


test("Schedule weekly completion summary excludes individually skipped occurrences", async () => {
 const source=await read("../src/modules/schedule.js");
 assert.ok(source.includes('day.items.filter(x=>!skipped(x,day.date)).length'),"Skipped dates should not inflate the weekly activity total");
 assert.ok(source.includes('!skipped(x,day.date)&&completed(x,day.date)'),"Skipped dates should not count as completed or incomplete");
 assert.ok(source.includes("Occurrence skipped"),"Skipped occurrences should remain visibly identified in the calendar");
});


test("Schedule monthly calendar keeps skipped recurring occurrences visible and labelled", async () => {
 const source=await read("../src/modules/schedule.js");
 const styles=await read("../styles/app.css");
 assert.ok(source.includes("const dayItems=records.filter(item=>occurrence(item,date));"),"Monthly dates should retain skipped occurrences");
 assert.ok(source.includes("dayItems.filter(item=>skipped(item,date)).length"),"Monthly dates should count skipped occurrences separately");
 assert.ok(source.includes("schedule-month-skipped")&&source.includes("'+skippedCount+' skipped"),"Skipped dates should be labelled in the month view");
 assert.ok(styles.includes(".schedule-month-day.has-skipped")&&styles.includes(".schedule-month-skipped"),"Skipped month dates should have a distinct visual treatment");
});


test("Schedule templates preserve each recurring occurrence across the selected week", async () => {
 const source=await read("../src/modules/schedule.js");
 assert.ok(source.includes("const items=days.flatMap(date=>records.filter(item=>occurrence(item,date)&&!skipped(item,date)).map(item=>{"),"Templates should serialize each visible date, not only the first date of a recurring series");
 assert.ok(source.includes("item.occurrenceOverrides?.[localDate(date)]"),"Templates should preserve per-date overrides");
 assert.ok(source.includes("return {offset:Math.round((fromDate(localDate(date))-fromDate(monday))/86400000)"),"Each saved occurrence should retain its weekday offset");
});


test("Schedule template duplicate detection respects deliberately skipped recurring dates", async () => {
 const source=await read("../src/modules/schedule.js");
 const matcher=source.slice(source.indexOf("const hasMatchingOccurrence"),source.indexOf("const findConflicts"));
 assert.ok(matcher.includes('!occurrence(existing,date)'),"Duplicate detection should require a real occurrence on the target date");
 assert.ok(!matcher.includes("skipped(existing,date)"),"A skipped occurrence should still prevent template application from recreating a duplicate");
});



test("Nutrition period summaries calculate averages only across days with known nutrient values", () => {
 const summary=summarizeNutritionPeriod([
  {kind:"meal",date:"2026-06-01",values:{calories:500,protein:30,water:null}},
  {kind:"meal",date:"2026-06-01",values:{calories:250,protein:null,water:200}},
  {kind:"meal",date:"2026-06-02",values:{calories:400,protein:25}},
  {kind:"meal",date:"2026-06-03",values:{calories:null,protein:null}}
 ]);
 assert.equal(summary.days,3);
 assert.equal(summary.values.calories,1150);
 assert.equal(summary.averages.calories,575);
 assert.equal(summary.averageDays.calories,2);
 assert.equal(summary.values.protein,55);
 assert.equal(summary.averages.protein,27.5);
 assert.equal(summary.averageDays.protein,2);
 assert.equal(summary.values.water,200);
 assert.equal(summary.averages.water,200);
 assert.equal(summary.averageDays.water,1);
 assert.equal(summary.averages.fibre,null);
 assert.equal(summary.averageDays.fibre,0);
});

test("Nutrition weekly and monthly summaries disclose nutrient-specific average days", async () => {
 const source=await read("../src/modules/nutrition.js");
 assert.ok(source.includes("summarizeNutritionPeriod(records.filter"),"Period summaries should share the tested summary calculation");
 assert.ok(source.includes('" avg / day · "+data.averageDays[key]+" day(s)"'),"The UI should disclose the number of days behind each average");
 assert.ok(source.includes("Each average uses only days where that nutrient was recorded"),"The UI should explain missing-value handling");
});

test("Nutrition offline catalogue includes additional USDA reference foods with explicit unknowns", async () => {
 const source=await read("../src/data/foods.js");
 for(const id of ["potato-baked","sweet-potato-baked","peanut-butter-unsalted"])assert.ok(source.includes('id:"'+id+'"'),"Missing catalogue food "+id);
 for(const fdcId of ['fdcId:"170093"','fdcId:"168483"','fdcId:"172470"'])assert.ok(source.includes(fdcId),"Missing USDA FoodData Central reference "+fdcId);
 assert.ok(source.includes("vitaminD:null,vitaminB12:null,folate:null"),"Unreported nutrients must remain unknown for peanut butter");
});

test("Nutrition offline catalogue adds verified tuna and dairy references without inventing missing nutrients", async () => {
 const source=await read("../src/data/foods.js");
 for(const [id,fdcId] of [["tuna-light-water","171986"],["greek-yogurt-nonfat","170894"],["milk-two-percent","172205"]]){
  assert.ok(source.includes('id:"'+id+'"'),"Missing food "+id);
  assert.ok(source.includes('fdcId:"'+fdcId+'"'),"Missing FDC reference "+fdcId);
 }
 assert.match(source,/id:"tuna-light-water"[\s\S]*?vitaminC:null,vitaminD:null/,"Unreported tuna vitamins should remain unknown");
 assert.match(source,/id:"greek-yogurt-nonfat"[\s\S]*?calcium:null,iron:null,potassium:null/,"Unreported yogurt minerals should remain unknown");
 assert.match(source,/id:"milk-two-percent"[\s\S]*?vitaminC:0\.2,vitaminD:0/,"Milk values should match the specific no-added-vitamins reference");
});

test("Nutrition catalogue validation rejects duplicate IDs, invalid nutrient values and malformed entries", async () => {
 const { FOOD_DATABASE, validateFoodDatabase } = await import("../src/data/foods.js");
 assert.deepEqual(validateFoodDatabase(), [], "The shipped offline catalogue should pass validation");
 assert.ok(validateFoodDatabase([{id:"x",name:"One",fdcId:"1",values:{protein:2}},{id:"x",name:"Two",fdcId:"2",values:{protein:1}}]).some(message=>message.includes("duplicates ID")));
 assert.ok(validateFoodDatabase([{id:"x",name:"Invalid",fdcId:"3",values:{protein:-1}}]).some(message=>message.includes("invalid protein")));
 assert.ok(validateFoodDatabase([{id:"x",name:"Invalid",fdcId:"not-a-number",values:{protein:1}}]).some(message=>message.includes("valid USDA reference")));
 assert.ok(validateFoodDatabase([null]).some(message=>message.includes("not a record")));
});

test("My Progress preserves unknown nutrient totals and trend buckets separately from recorded zero", () => {
 const window={start:new Date("2026-05-01T00:00:00"),end:new Date("2026-05-10T23:59:59")};
 const result=buildProgressSnapshot({nutrition:[
  {id:"unknown",kind:"meal",date:"2026-05-01",values:{calories:null,protein:null,water:null}},
  {id:"zero",kind:"meal",date:"2026-05-02",values:{calories:0,protein:0,water:null}},
  {id:"positive",kind:"meal",date:"2026-05-08",values:{calories:450,protein:30,water:250}}
 ]},window);
 assert.equal(result.nutrition.totals.calories,450,"A known zero should be retained in the total");
 assert.equal(result.nutrition.averageDays.calories,2);
 assert.equal(result.nutrition.averages.calories,225);
 assert.equal(result.nutrition.totals.protein,30);
 assert.equal(result.nutrition.averageDays.protein,2);
 assert.equal(result.nutrition.totals.water,250);
 assert.equal(result.nutrition.averageDays.water,1);
 assert.ok(result.nutrition.trends.water.some(bucket=>bucket.value===250),"A bucket with recorded water should retain its value");
 const noKnown=buildProgressSnapshot({nutrition:[{id:"empty",kind:"meal",date:"2026-05-01",values:{calories:null,protein:null,water:null}}]},window);
 assert.equal(noKnown.nutrition.totals.calories,null,"Unknown-only nutrients should not become zero totals");
 assert.equal(noKnown.nutrition.averages.calories,null);
 assert.equal(noKnown.nutrition.trends.calories[0].value,null,"Unknown-only trend buckets should remain blank");
});

test("My Progress keeps optional custom measurements separate and within the selected period", () => {
 const window={start:new Date("2026-05-02T00:00:00"),end:new Date("2026-05-08T23:59:59")};
 const result=buildProgressSnapshot({progress:[
  {id:"cm1",kind:"custom-measurement",label:"Upper arm",value:34,unit:"cm",recordedAt:"2026-05-03T12:00:00.000Z"},
  {id:"cm2",kind:"custom-measurement",label:"Thigh",value:55,unit:"cm",recordedAt:"2026-05-09T12:00:00.000Z"},
  {id:"fa1",kind:"fitness-assessment",recordedAt:"2026-05-04T12:00:00.000Z",values:{waist:80}}
 ]},window);
 assert.equal(result.fitness.customMeasurements.length,1);
 assert.equal(result.fitness.customMeasurements[0].label,"Upper arm");
 assert.equal(result.fitness.customMeasurements[0].value,34);
 assert.equal(result.fitness.assessments,1,"Custom measurements must not be counted as fitness assessments");
});

test("My Progress provides a local-only custom measurement form with bounded input validation", async () => {
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes('id="custom-measurement-form"'));
 assert.ok(source.includes('maxlength="40"')&&source.includes('maxlength="12"'));
 assert.ok(source.includes('kind:"custom-measurement"'));
 assert.ok(source.includes('putRecord("progress",record)')||source.includes(')).putRecord("progress",record)'));
 assert.ok(source.includes("value<0||value>1000000000"));
});


test("My Progress allows individual custom measurement deletion from local history", async () => {
 const source=await read("../src/modules/progress.js");
 const database=await read("../src/core/database.js");
 assert.ok(source.includes("data-delete-measurement"),"Each custom measurement should have its own delete control");
 assert.ok(source.includes('deleteRecord("progress",id)'),"Deleting a measurement should remove only its selected record");
 assert.ok(source.includes('import { getAllRecords, getRecord, deleteRecord, putRecord }'),"Progress should use the shared local database API");
 assert.ok(database.includes("export async function deleteRecord(storeName, id)"),"The database should expose individual record deletion");
});


test("My Progress compares repeated custom measurements by matching name and unit", () => {
 const window={start:new Date("2026-05-01T00:00:00"),end:new Date("2026-05-31T23:59:59")};
 const result=buildProgressSnapshot({progress:[
  {id:"a",kind:"custom-measurement",label:"Upper arm",value:32,unit:"cm",recordedAt:"2026-05-02T12:00:00Z"},
  {id:"b",kind:"custom-measurement",label:"Upper arm",value:34,unit:"cm",recordedAt:"2026-05-12T12:00:00Z"},
  {id:"c",kind:"custom-measurement",label:"Upper arm",value:13,unit:"in",recordedAt:"2026-05-18T12:00:00Z"},
  {id:"d",kind:"custom-measurement",label:"Thigh",value:55,unit:"cm",recordedAt:"2026-05-20T12:00:00Z"}
 ]},window);
 assert.equal(result.fitness.customMeasurementGroups.length,3,"Different units and measurement names must not be combined");
 const arm=result.fitness.customMeasurementGroups.find(group=>group.label==="Upper arm"&&group.unit==="cm");
 assert.equal(arm.entries.length,2);
 assert.equal(arm.entries[0].value,32,"Comparison entries should be chronological");
 assert.equal(arm.entries[1].value,34);
});


test("My Progress allows editing custom measurements while preserving their original history date", async () => {
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes("data-edit-measurement"),"Each custom measurement should have an edit action");
 assert.ok(source.includes("const resetMeasurementForm"),"The editor should provide a reliable cancel/reset action");
 assert.ok(source.includes("measurementForm.dataset.editId=record.id"),"Editing should load the selected local record");
 assert.ok(source.includes("recordedAt:existing?.recordedAt||new Date().toISOString()"),"Editing must preserve the original measurement date");
 assert.ok(source.includes("existing?\"Custom measurement updated; its original date was preserved.\""),"The user should be told that the original date was retained");
 assert.ok(source.includes("await putRecord(\"progress\",record)"),"Edits should update the selected record in the local database");
});


test("My Progress stores optional compressed photos locally with bounded size and individual deletion", async () => {
 const source=await read("../src/modules/progress.js");
 const backup=await read("../src/modules/backup.js");
 assert.ok(source.includes('id="progress-photo-form"'),"The photo entry form should be available in My Progress");
 assert.ok(source.includes('kind:"progress-photo"'),"Photos should use a distinct Progress record type");
 assert.ok(source.includes("file.size>12*1024*1024"),"Original uploads should have a 12 MB limit");
 assert.ok(source.includes("dataUrl.length>350000"),"Compressed photo data should be bounded to keep encrypted backups manageable");
 assert.ok(source.includes('existingPhotos.length>=100'),"The gallery should cap stored photos at 100");
 assert.ok(source.includes("navigator.mediaDevices?.getUserMedia"),"Users should be able to capture a photo directly inside the app");
 assert.ok(source.includes("facingMode:{ideal:\"environment\"}"),"The in-app camera should prefer the rear-facing camera");
 assert.ok(source.includes("Save copy to Camera Roll"),"Saved photos should offer an explicit Camera Roll export option");
 assert.ok(source.includes("navigator.share"),"Camera Roll export should use the native share sheet when available");
 assert.ok(source.includes("data-delete-progress-photo"),"Each photo should have an individual delete control");
 assert.ok(source.includes('id="progress-photo-library-open"')&&source.includes('Open Photo Library ('),"Users should have a dedicated button to open the saved-photo library");
 assert.ok(source.includes('id="progress-photo-library-panel"')&&source.includes("Your saved progress photos"),"The photo library should reveal a browsable gallery");
 assert.ok(source.indexOf('id="progress-photo-library-panel"')<source.indexOf('class="progress-photo-compare"'),"Photo comparison images must be contained inside the hidden Photo Library panel");
 assert.ok(source.includes('// Saved photos and their identifying notes are displayed only inside the Photo Library.'),"Saved photo thumbnails and notes must be excluded from the general timeline");
 assert.ok(source.includes('id="progress-camera-countdown"')&&source.includes('id="progress-camera-cancel-countdown"'),"The camera should show and allow cancellation of its countdown");
 assert.ok(source.includes("cameraCountdownValue=10")&&source.includes("Start 10-second countdown"),"The in-app camera should use a ten-second self-timer");

 assert.ok(source.includes('deleteRecord("progress",id)'),"Deleting a photo should remove only its local record");
 assert.ok(backup.includes("JSON.stringify(payload)"),"Photo data stored as a data URL remains compatible with encrypted JSON backups");
});


test("My Progress lets users compare two distinct saved photos side by side", async () => {
 const source=await read("../src/modules/progress.js");
 const styles=await read("../styles/app.css");
 for(const feature of ["progress-photo-a","progress-photo-b","photoComparisonMarkup","progress-photo-comparison-grid","Choose two different saved photos","updatePhotoComparison"]) assert.ok(source.includes(feature), "Photo comparison is missing: "+feature);
 assert.ok(source.includes('photoRecords.find(item=>item.id===comparePhotoA)'), "The first selected photo should be resolved from saved local records");
 assert.ok(source.includes('photoRecords.find(item=>item.id===comparePhotoB)'), "The second selected photo should be resolved from saved local records");
 assert.ok(source.includes('first.id===second.id'), "The same photo must not be compared against itself");
 assert.ok(source.includes('comparePhotoA="",comparePhotoB=""'), "Photo comparison selections should be initialized safely");
 assert.ok(styles.includes(".progress-photo-comparison-grid"), "Side-by-side comparison layout styling is missing");
});


test("My Progress can edit a saved photo date and note without replacing its image", async () => {
 const source=await read("../src/modules/progress.js");
 for(const feature of ["data-edit-progress-photo","progress-photo-cancel","resetPhotoForm","photoForm.dataset.editId=record.id","photoForm.elements.date.value=record.photoDate","photoForm.elements.note.value=record.note||\"\"","photoForm.elements.photo.required=false","dataUrl:prepared?.dataUrl||existing?.dataUrl","recordedAt:existing?.recordedAt||new Date().toISOString()","Progress photo details updated on this device."]) assert.ok(source.includes(feature), "Photo detail editing is missing: "+feature);
 assert.ok(source.includes('delete photoForm.dataset.editId'), "Cancel should clear the edit state");
 assert.ok(source.includes('existingPhotos.length>=100'), "Editing an existing photo should not count as adding another toward the photo cap");
});

test("My Progress builds a unified, date-filtered timeline without changing saved records", async () => {
 const source=await read("../src/modules/progress.js");
 const {buildProgressTimeline}=await import("../src/modules/progress.js");
 const window={start:new Date("2026-06-01T00:00:00"),end:new Date("2026-06-30T23:59:59")};
 const records=[
  {id:"photo",kind:"progress-photo",photoDate:"2026-06-18",note:"Front view",dataUrl:"data:image/jpeg;base64,abc"},
  {id:"measure",kind:"custom-measurement",label:"Upper arm",value:34,unit:"cm",recordedAt:"2026-06-12T12:00:00Z"},
  {id:"assessment",kind:"fitness-assessment",values:{pushUps:15,plankSeconds:45},recordedAt:"2026-06-04T12:00:00Z"},
  {id:"outside",kind:"custom-measurement",label:"Waist",value:80,unit:"cm",recordedAt:"2026-05-30T12:00:00Z"}
 ];
 const timeline=buildProgressTimeline(records,window);
 assert.deepEqual(timeline.map(item=>item.id),["measure","assessment"],"The general timeline should omit saved photos and retain dated non-photo entries");
 assert.equal(timeline[0].detail,"34 cm");
 assert.match(timeline[1].detail,/Push-ups: 15/);
 assert.ok(!timeline.some(item=>item.kind==="photo"),"Saved photos must never appear in the general Progress timeline");
 assert.ok(source.includes('section("Progress Timeline"'),"The timeline should be visible in My Progress");
 assert.ok(source.includes("progress-timeline"),"Timeline markup and styling hooks should be present");
 assert.equal(records.length,4,"Building a timeline must not mutate or duplicate source records");
});

test("Progress photo rendering accepts only bounded local raster data URLs", async () => {
 const {safeProgressPhotoDataUrl}=await import("../src/modules/progress.js");
 const valid="data:image/jpeg;base64,AAAA";
 assert.equal(safeProgressPhotoDataUrl(valid),valid);
 for(const unsafe of ["https://example.com/tracker.png","data:image/svg+xml;base64,PHN2Zz4=","data:text/html;base64,AAAA","data:image/jpeg;base64,","not-an-image"]) assert.equal(safeProgressPhotoDataUrl(unsafe),"","Non-local, active-content, or malformed image sources must not be rendered");
 assert.equal(safeProgressPhotoDataUrl("data:image/png;base64,"+"A".repeat(350001)),"","Oversized imported image data must be rejected");
});

test("General app backup refuses files that exceed the restore size limit", async () => {
 const { webcrypto } = await import("node:crypto");
 if (!globalThis.crypto) Object.defineProperty(globalThis,"crypto",{value:webcrypto,configurable:true});
 const { encryptAppBackup } = await import("../src/modules/backup.js");
 const payload={app:"Optimum Form",version:1,records:{settings:[],workouts:[],schedule:[],nutrition:[],kegel:[],edging:[],progress:[{id:"large",kind:"progress-photo",dataUrl:"x".repeat(13*1024*1024)}]}};
 await assert.rejects(()=>encryptAppBackup(payload,"correct horse battery"),/25 MB file limit/i,"An export larger than the restore limit must be stopped before encryption");
});


test("General app backup rejects oversized envelopes before parsing ciphertext", async () => {
 const { decryptAppBackup } = await import("../src/modules/backup.js");
 const oversized={format:"optimum-form-app-backup",version:1,kdf:"PBKDF2-SHA-256",iterations:310000,cipher:"AES-256-GCM",salt:"0".repeat(32),iv:"0".repeat(24),ciphertext:"0".repeat(26*1024*1024)};
 await assert.rejects(()=>decryptAppBackup(oversized,"correct horse battery"),/25 MB safety limit/i,"Oversized backup envelopes must be rejected before hex decoding or key derivation");
});


test("Backup restore validates plain records and unique IDs before any database transaction", async () => {
 const { validateRestoreRecords } = await import("../src/core/database.js");
 const empty={settings:[],workouts:[],schedule:[],nutrition:[],kegel:[],edging:[],progress:[]};
 const valid={...empty,settings:[{id:"theme",value:"dark"},{id:"edging-privacy",value:"123456"}],progress:[{id:"photo-1",kind:"progress-photo",dataUrl:"data:image/jpeg;base64,QUFBQQ=="}]};
 const normalized=validateRestoreRecords(valid);
 assert.deepEqual(normalized.settings,[{id:"theme",value:"dark"}],"Device-specific Edging privacy settings must not be imported");
 assert.equal(normalized.progress.length,1);
 assert.throws(()=>validateRestoreRecords({...empty,progress:[[{id:"nested-array"}]]}),/Backup records are invalid/i,"Array-shaped records must be rejected");
 assert.throws(()=>validateRestoreRecords({...empty,progress:[{id:"duplicate"},{id:"duplicate"}]}),/Backup records are invalid/i,"Duplicate IDs must be rejected rather than silently discarded");
 assert.throws(()=>validateRestoreRecords({...empty,progress:[{id:7}]}),/Backup records are invalid/i,"Non-string record IDs must be rejected");
 assert.throws(()=>validateRestoreRecords({...empty,progress:{id:"not-an-array"}}),/Backup records are invalid/i,"Each store must contain an array");
});


test("IndexedDB blocked upgrades release the failed open promise and close late connections", async () => {
 const source=await read("../src/core/database.js");
 assert.match(source,/let blocked = false/,"The open request must track a blocked upgrade");
 assert.match(source,/request\.onblocked = \(\) => \{\s*blocked = true;\s*databasePromise = undefined;\s*reject\(/,"A blocked upgrade must clear the cached rejected promise");
 assert.match(source,/if \(blocked\) \{\s*db\.close\(\);\s*return;/,"A connection arriving after the blocked rejection must be closed");
 assert.match(source,/Close other Optimum Form tabs, then try again/,"The user-facing recovery instruction must be actionable");
});


test("Schedule recurrence calculations follow their original calendar anchor", () => {
 const date=value=>{const [year,month,day]=value.split("-").map(Number);return new Date(year,month-1,day,12);};
 const weekly={date:"2026-06-01",repeat:"weekly"};
 const biweekly={date:"2026-06-01",repeat:"biweekly"};
 const once={date:"2026-06-01",repeat:"none"};
 assert.equal(occurrence(weekly,date("2026-06-08")),true,"Weekly items recur on the same weekday");
 assert.equal(occurrence(weekly,date("2026-06-09")),false,"Weekly items do not drift to another weekday");
 assert.equal(occurrence(biweekly,date("2026-06-08")),false,"Biweekly items do not appear in the intervening week");
 assert.equal(occurrence(biweekly,date("2026-06-15")),true,"Biweekly items recur every two anchored weeks");
 assert.equal(occurrence(biweekly,date("2026-05-25")),false,"Recurring items do not appear before their start date");
 assert.equal(occurrence(once,date("2026-06-08")),false,"One-time items do not recur");
 assert.equal(occurrence(once,date("2026-06-01")),true,"A one-time item appears on its start date");
});

test("Schedule conflict detection distinguishes overlaps, adjacent events and overnight timing", () => {
 const overlapping=findConflicts([
  {title:"Workout",time:"09:00",duration:60},
  {title:"Appointment",time:"09:45",duration:30}
 ]);
 assert.equal(overlapping.length,1,"Overlapping timed activities should be flagged");
 const adjacent=findConflicts([
  {title:"Workout",time:"09:00",duration:60},
  {title:"Appointment",time:"10:00",duration:30}
 ]);
 assert.equal(adjacent.length,0,"Activities that meet exactly at an end time do not overlap");
 const overnight=findConflicts([
  {title:"Late shift",time:"23:30",duration:60},
  {title:"Early task",time:"00:15",duration:30,dayOffset:1}
 ]);
 assert.equal(overnight.length,1,"An event crossing midnight should conflict with the following day's early event");
 const unknownDuration=findConflicts([
  {title:"Unscheduled duration",time:"09:00"},
  {title:"Known duration",time:"09:15",duration:30}
 ]);
 assert.equal(unknownDuration.length,0,"Unknown durations should not create speculative conflicts");
});


test("Schedule supports daily, weekday and monthly recurrence without drifting its anchor", async () => {
 const date=value=>{const [year,month,day]=value.split("-").map(Number);return new Date(year,month-1,day,12);};
 const daily={date:"2026-06-01",repeat:"daily"};
 const weekdays={date:"2026-06-01",repeat:"weekdays"};
 const monthly={date:"2026-06-15",repeat:"monthly"};
 const monthEnd={date:"2026-01-31",repeat:"monthly"};
 assert.equal(occurrence(daily,date("2026-06-02")),true,"Daily activities recur on the following day");
 assert.equal(occurrence(daily,date("2026-06-30")),true,"Daily activities continue across the month");
 assert.equal(occurrence(weekdays,date("2026-06-05")),true,"Weekday activities include Friday");
 assert.equal(occurrence(weekdays,date("2026-06-06")),false,"Weekday activities exclude Saturday");
 assert.equal(occurrence(weekdays,date("2026-06-07")),false,"Weekday activities exclude Sunday");
 assert.equal(occurrence(monthly,date("2026-07-15")),true,"Monthly activities recur on the same calendar date");
 assert.equal(occurrence(monthly,date("2026-07-16")),false,"Monthly activities do not drift to adjacent dates");
 assert.equal(occurrence(monthEnd,date("2026-02-28")),false,"A day-31 monthly series does not silently shift to the last day of a shorter month");
 assert.equal(occurrence(monthly,date("2026-06-14")),false,"A recurring series never appears before its anchor date");
 const source=await read("../src/modules/schedule.js");
 for(const feature of ['value="daily"','value="weekdays"','value="monthly"',"Every month (same date)","· Weekdays","· Daily","· Monthly"]) assert.ok(source.includes(feature),"Schedule recurrence UI is missing: "+feature);
});


test("Workout plan builder lets users arrange exercises in their saved performance order", async () => {
 const source=await read("../src/modules/workout.js");
 const styles=await read("../styles/app.css");
 for(const feature of [
  "exercise-order-controls",
  'data-move-exercise="up"',
  'data-move-exercise="down"',
  'aria-label="Move ',
  "Use the arrows to arrange exercises in the order you want to perform them.",
  'card.parentElement.insertBefore(card,neighbor)',
  'card.parentElement.insertBefore(neighbor,card)',
  'card.querySelector(\'[data-move-exercise="up"]\').disabled=index===0',
  'card.querySelector(\'[data-move-exercise="down"]\').disabled=index===cards.length-1',
  'Array.from(root.querySelectorAll(\'input[name="plan-exercise"]:checked\')).map(x=>x.value)'
 ]) assert.ok(source.includes(feature),"Workout exercise ordering is missing: "+feature);
 assert.ok(styles.includes(".exercise-config-heading"),"Exercise ordering controls need a clear heading layout");
 assert.ok(styles.includes("@media(max-width:560px){.builder-exercises"),"Exercise ordering should remain usable on narrow iPhone screens");
});


test("Workout plans support timed holds with seconds-based set logging and progression", async () => {
 const source=await read("../src/modules/workout.js");
 for(const feature of [
  'value="timed"',
  'value="reps"',
  'name="mode-',
  'name="seconds-',
  'durationSeconds:Math.max(1,Math.min(900,Number(readValue("seconds",30))))',
  'currentEntry.settings.mode==="timed"?currentEntry.settings.durationSeconds',
  'unit:timed?"sec":"reps"',
  'seconds:active.entries[index].settings.mode==="timed"?Number(data.get("seconds")):null',
  'const timed=entry.settings?.mode==="timed"',
  'unit:timed?"sec":"reps"'
 ]) assert.ok(source.includes(feature),"Timed workout support is missing: "+feature);
});


test("editing a workout plan preserves its saved exercise order", async () => {
 const exercises=[
  {id:"push-up",name:"Push-up"},
  {id:"squat",name:"Squat"},
  {id:"lunge",name:"Lunge"},
  {id:"row",name:"Row"}
 ];
 const ordered=orderedExercises(exercises,["row","push-up","missing","lunge"]);
 assert.deepEqual(ordered.map(x=>x.id),["row","push-up","lunge","squat"]);
 assert.equal(ordered[0],exercises[3]);
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes("orderedExercises(EXERCISES,p?.exerciseIds||[])"),"Plan editor must render saved order first");
});


test("Workout structures generate real straight-set, superset and circuit sequences", async () => {
 const entries=[
  {exerciseId:"push-up",settings:{sets:2,restSeconds:30},sets:[]},
  {exerciseId:"squat",settings:{sets:2,restSeconds:45},sets:[]},
  {exerciseId:"row",settings:{sets:1,restSeconds:60},sets:[]}
 ];
 const straight=buildWorkoutSequence(entries,"straight");
 assert.deepEqual(straight.map(x=>[x.entryIndex,x.round]),[[0,0],[0,1],[1,0],[1,1],[2,0]]);
 const superset=buildWorkoutSequence(entries,"superset");
 assert.deepEqual(superset.map(x=>[x.entryIndex,x.round]),[[0,0],[1,0],[0,1],[1,1],[2,0]]);
 assert.equal(superset[0].restAfter,false);
 assert.equal(superset[1].restAfter,true);
 const circuit=buildWorkoutSequence(entries,"circuit");
 assert.deepEqual(circuit.map(x=>[x.entryIndex,x.round]),[[0,0],[1,0],[2,0],[0,1],[1,1]]);
 assert.equal(circuit[1].restAfter,false);
 assert.equal(circuit[2].restAfter,true);
 assert.equal(circuit.at(-1).restAfter,false);
 assert.equal(buildWorkoutSequence(entries,"unknown").length,5);
 const source=await read("../src/modules/workout.js");
 for(const feature of ['id="plan-format"','value="superset"','value="circuit"','workoutFormat:root.querySelector("#plan-format").value','workoutFormat:plan.workoutFormat||"straight"','buildWorkoutSequence(active.entries,active.workoutFormat||"straight")',"Step '+Math.min(active.sequenceIndex+1,sequence.length)+' of '+sequence.length"]) assert.ok(source.includes(feature),"Structured workout UI is missing: "+feature);
});

test("Superset and circuit rest boundaries follow the last exercise actually performed in each round", () => {
 const entries=[
  {settings:{sets:2,restSeconds:30}},
  {settings:{sets:1,restSeconds:45}},
  {settings:{sets:2,restSeconds:60}}
 ];
 const superset=buildWorkoutSequence(entries,"superset");
 assert.deepEqual(superset.map(x=>[x.entryIndex,x.round,x.restAfter]),[[0,0,false],[1,0,true],[0,1,true],[2,0,true],[2,1,false]]);
 const circuit=buildWorkoutSequence(entries,"circuit");
 assert.deepEqual(circuit.map(x=>[x.entryIndex,x.round,x.restAfter]),[[0,0,false],[1,0,false],[2,0,true],[0,1,false],[2,1,false]]);
});


test("Custom superset groups alternate chosen exercises and leave ungrouped exercises independent", () => {
 const entries=[
  {settings:{sets:2,restSeconds:20,supersetGroup:"B"}},
  {settings:{sets:2,restSeconds:30,supersetGroup:"A"}},
  {settings:{sets:1,restSeconds:40,supersetGroup:"B"}},
  {settings:{sets:1,restSeconds:50,supersetGroup:"none"}},
  {settings:{sets:2,restSeconds:60,supersetGroup:"A"}}
 ];
 const sequence=buildWorkoutSequence(entries,"superset");
 assert.deepEqual(sequence.map(x=>[x.entryIndex,x.round]),[[0,0],[2,0],[0,1],[1,0],[4,0],[1,1],[4,1],[3,0]]);
 assert.equal(sequence[0].restAfter,false);
 assert.equal(sequence[1].restAfter,true);
 assert.equal(sequence[4].restAfter,true);
 assert.equal(sequence[6].restAfter,true);
 assert.equal(sequence.at(-1).restAfter,false);
 const legacy=buildWorkoutSequence([{settings:{sets:1}},{settings:{sets:1}},{settings:{sets:1}}],"superset");
 assert.deepEqual(legacy.map(x=>x.entryIndex),[0,1,2],"Old plans without group assignments retain adjacent-pair behaviour");
});

test("Workout plan builder stores and restores user-selected superset groups", async () => {
 const source=await read("../src/modules/workout.js");
 for(const feature of ['name="group-','value="none"','supersetGroup:["A","B","C","D"].includes(readValue("group","none"))','cfg.supersetGroup===group','For supersets, assign the same group letter']) assert.ok(source.includes(feature),"Superset grouping UI is missing: "+feature);
});

test("Workout history formats timed holds, repetitions, load and structure accurately", async () => {
 const timed={settings:{mode:"timed"},sets:[{seconds:35},{seconds:42}]};
 const reps={settings:{mode:"reps"},sets:[{reps:12,load:20,unit:"kg"},{reps:10}]};
 assert.equal(formatWorkoutExerciseResult(timed,"Plank"),"Plank: Set 1: 35 sec hold, Set 2: 42 sec hold");
 assert.equal(formatWorkoutExerciseResult(reps,"Row"),"Row: Set 1: 12 reps at 20 kg, Set 2: 10 reps");
 assert.equal(formatWorkoutExerciseResult({settings:{},sets:[]},"Squat"),"Squat: No sets logged");
 assert.equal(workoutStructureLabel("straight"),"Straight sets");
 assert.equal(workoutStructureLabel("superset"),"Supersets");
 assert.equal(workoutStructureLabel("circuit"),"Circuit");
 assert.equal(workoutStructureLabel("legacy"),"Straight sets","Older saved sessions should default to straight sets");
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes('["Workout structure",workoutStructureLabel(session.workoutFormat)]'));
 assert.ok(source.includes("formatWorkoutExerciseResult(e,ex?.name||\"Exercise\")"));
});

test("Active workout preview lists the next exercises, rounds and targets", async () => {
 const entries=[
  {exerciseId:"plank",settings:{sets:2,mode:"timed",durationSeconds:30,reps:10},sets:[]},
  {exerciseId:"push-up",settings:{sets:2,mode:"reps",reps:12},sets:[]},
  {exerciseId:"squat",settings:{sets:1,mode:"reps",reps:15},sets:[]}
 ];
 const sequence=buildWorkoutSequence(entries,"circuit");
 const names={plank:"Plank", "push-up":"Push-up",squat:"Squat"};
 const next=upcomingWorkoutSteps(sequence,0,entries,names,3);
 assert.deepEqual(next.map(x=>[x.stepNumber,x.exerciseName,x.round,x.target]),[
  [2,"Push-up",1,"12 reps"],
  [3,"Squat",1,"15 reps"],
  [4,"Plank",2,"30 sec hold"]
 ]);
 assert.equal(next[1].restAfter,true);
 assert.deepEqual(upcomingWorkoutSteps(sequence,sequence.length-1,entries,names),[]);
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes("upcomingWorkoutSteps(sequence,active.sequenceIndex,active.entries"));
 assert.ok(source.includes("<h4>Coming up</h4>"));
});

test("Interrupted workout recovery resumes at the first unlogged set and preserves valid rest", () => {
 const record={id:"active-1",kind:"active-session",workoutFormat:"superset",startedAt:"2026-12-09T10:00:00.000Z",sequenceIndex:0,restEndsAt:20000,restExerciseIndex:1,entries:[
  {exerciseId:"push-up",settings:{sets:2,supersetGroup:"A"},sets:[{reps:10}]},
  {exerciseId:"row",settings:{sets:2,supersetGroup:"A"},sets:[{reps:8}]},
  {exerciseId:"squat",settings:{sets:1},sets:[]}
 ]};
 const restored=restoreActiveWorkoutState(record,10000);
 assert.equal(restored.sequenceIndex,2,"Both first-round sets are logged, so resume at the next pair round");
 assert.equal(restored.restEndsAt,20000,"An unexpired rest timer should continue");
 assert.equal(restored.restExerciseIndex,1);
 assert.equal(restored.entries[0].sets.length,1);
 assert.equal(record.sequenceIndex,0,"Recovery must not mutate the stored input object");
 const expired=restoreActiveWorkoutState({...record,restEndsAt:9000},10000);
 assert.equal(expired.restEndsAt,null);
 assert.equal(expired.restExerciseIndex,null);
 const completed=restoreActiveWorkoutState({...record,entries:record.entries.map(e=>({...e,sets:Array.from({length:e.settings.sets},()=>({reps:1}))}))},10000);
 assert.equal(completed.sequenceIndex,buildWorkoutSequence(completed.entries,"superset").length);
});


test("Exercise guides support private local photo overrides, replacement and reset", async () => {
 const workout=await read("../src/modules/workout.js");
 const database=await read("../src/core/database.js");
 assert.ok(workout.includes('kind:"exercise-reference-photo"'));
 assert.ok(workout.includes('getRecord("progress",exercisePhotoRecordId(ex.id))'));
 assert.ok(workout.includes('putRecord("progress"'));
 assert.ok(workout.includes('deleteRecord("progress",exercisePhotoRecordId(ex.id))'));
 assert.ok(workout.includes('accept="image/*"'));
 assert.ok(workout.includes("Choose / Take Photo"));
 assert.ok(workout.includes("Your personal photo is shown below"));
 assert.ok(workout.includes("1400/Math.max(image.naturalWidth,image.naturalHeight)"));
 assert.ok(database.includes('"progress"'));
});
test("Interrupted guided daily routines restore paused and completed saves remain retryable", async () => {
 const record={id:"guided-1",kind:"active-session",guidedRoutine:true,startedAt:"2026-12-10T10:00:00.000Z",guidedState:{stage:"working",stageEndsAt:15000,repIndex:2,phaseIndex:1},entries:[{exerciseId:"push-up",settings:{sets:2,reps:8},sets:[]} ]};
 const restored=restoreActiveWorkoutState(record,10000);
 assert.equal(restored.guidedState.stage,"paused");
 assert.equal(restored.guidedState.pausedFromStage,"working");
 assert.equal(restored.guidedState.pausedRemainingMs,5000);
 assert.equal(restored.guidedState.repIndex,2);
 assert.equal(restored.guidedState.phaseIndex,1);
 const completed=restoreActiveWorkoutState({...record,guidedState:{stage:"complete",saving:true,pausedRemainingMs:0}},10000);
 assert.equal(completed.guidedState.stage,"complete");
 assert.equal(completed.guidedState.saving,false,"An interrupted final save must be retryable after reopening");
 assert.notEqual(completed.guidedState,record.guidedState,"Recovery must not mutate the stored guided-state object");
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes('id="guided-save-retry"'),"A completed routine must expose a retry action if its final save fails");
 assert.ok(source.includes('root.querySelector("#guided-save-retry")?.addEventListener'),"The retry action must invoke the save operation");
 assert.ok(source.includes("renderGuidedSession(rootForGuidedSession)"),"A failed save must re-render the retry action");

});
test("Completed workout notes can be edited without changing original results", () => {
 const original={id:"session-1",kind:"session",planName:"Full Body",completedAt:"2026-12-09T10:00:00.000Z",durationMinutes:35,totalSets:12,entries:[{exerciseId:"push-up",settings:{sets:3,reps:10},sets:[{reps:10},{reps:9}]}],notes:""};
 const updated=updateCompletedWorkoutNotes(original,"Felt strong; controlled pace.");
 assert.equal(updated.notes,"Felt strong; controlled pace.");
 assert.ok(updated.notesUpdatedAt);
 assert.equal(updated.completedAt,original.completedAt);
 assert.equal(updated.durationMinutes,original.durationMinutes);
 assert.equal(updated.totalSets,original.totalSets);
 assert.deepEqual(updated.entries,original.entries);
 assert.equal(original.notes,"");
 assert.equal(updateCompletedWorkoutNotes(original,"  ").notes,"");
 assert.equal(updateCompletedWorkoutNotes(original,"x".repeat(1200)).notes.length,1000);
 assert.throws(()=>updateCompletedWorkoutNotes({...original,kind:"active-session"}),/completed workouts/);
});

test("Workout history insights summarize four weeks and compare like-for-like exercise results", () => {
 const now=new Date("2026-12-09T12:00:00.000Z").getTime();
 const sessions=[
  {kind:"session",completedAt:"2026-12-08T12:00:00.000Z",totalSets:6,durationMinutes:30,entries:[{exerciseId:"push-up",exerciseName:"Push-ups",settings:{mode:"reps"},sets:[{reps:10},{reps:12}]},{exerciseId:"plank",exerciseName:"Plank",settings:{mode:"timed"},sets:[{seconds:30}]}]},
  {kind:"session",completedAt:"2026-12-02T12:00:00.000Z",totalSets:4,durationMinutes:20,entries:[{exerciseId:"push-up",exerciseName:"Push-ups",settings:{mode:"reps"},sets:[{reps:9}]},{exerciseId:"plank",exerciseName:"Plank",settings:{mode:"timed"},sets:[{seconds:35}]}]},
  {kind:"session",completedAt:"2026-11-20T12:00:00.000Z",totalSets:3,durationMinutes:15,entries:[{exerciseId:"push-up",exerciseName:"Push-ups",settings:{mode:"reps"},sets:[{reps:8}]}]},
  {kind:"active-session",completedAt:"2026-12-09T12:00:00.000Z",totalSets:99,durationMinutes:99,entries:[]}
 ];
 const result=buildWorkoutHistoryInsights(sessions,now);
 assert.equal(result.weeks.length,4);
 assert.equal(result.weeks.reduce((sum,week)=>sum+week.sessions,0),3);
 assert.equal(result.weeks.reduce((sum,week)=>sum+week.sets,0),13);
 const push=result.comparisons.find(item=>item.exerciseId==="push-up");
 assert.equal(push.latest,12);
 assert.equal(push.previous,9);
 assert.equal(push.change,3);
 const plank=result.comparisons.find(item=>item.exerciseId==="plank");
 assert.equal(plank.unit,"sec");
 assert.equal(plank.change,-5);
});

test("Workout history filters combine date range, plan and exercise without mutating sessions", () => {
 const sessions=[
  {id:"a",kind:"session",planName:"Upper Body",completedAt:"2026-12-08T12:00:00.000Z",entries:[{exerciseId:"push-up"}]},
  {id:"b",kind:"session",planName:"Lower Body",completedAt:"2026-12-07T12:00:00.000Z",entries:[{exerciseId:"squat"}]},
  {id:"c",kind:"session",planName:"Upper Body",completedAt:"2026-11-20T12:00:00.000Z",entries:[{exerciseId:"push-up"},{exerciseId:"plank"}]},
  {id:"d",kind:"active-session",planName:"Upper Body",completedAt:"2026-12-08T12:00:00.000Z",entries:[{exerciseId:"push-up"}]}
 ];
 assert.deepEqual(filterWorkoutHistorySessions(sessions,{from:"2026-12-01",to:"2026-12-09"}).map(x=>x.id),["a","b"]);
 assert.deepEqual(filterWorkoutHistorySessions(sessions,{plan:"Upper Body"}).map(x=>x.id),["a","c"]);
 assert.deepEqual(filterWorkoutHistorySessions(sessions,{exercise:"push-up"}).map(x=>x.id),["a","c"]);
 assert.deepEqual(filterWorkoutHistorySessions(sessions,{from:"2026-12-01",plan:"Upper Body",exercise:"push-up"}).map(x=>x.id),["a"]);
 assert.equal(filterWorkoutHistorySessions(sessions,{from:"2027-01-01"}).length,0);
 assert.equal(sessions.length,4);
});

test("Exercise progression history preserves chronological sessions, units and best sets", () => {
 const sessions=[
  {id:"s2",kind:"session",completedAt:"2026-12-08T12:00:00.000Z",planName:"Upper",entries:[{exerciseId:"push",settings:{mode:"reps"},sets:[{reps:8,load:10,unit:"kg"},{reps:10,load:8,unit:"kg"}]}]},
  {id:"s1",kind:"session",completedAt:"2026-12-01T12:00:00.000Z",planName:"Full body",entries:[{exerciseId:"push",settings:{mode:"reps"},sets:[{reps:7,load:8,unit:"kg"}]}]},
  {id:"s3",kind:"session",completedAt:"2026-12-09T12:00:00.000Z",entries:[{exerciseId:"plank",settings:{mode:"timed"},sets:[{seconds:25},{seconds:30}]}]},
  {id:"active",kind:"active-session",completedAt:"2026-12-10T12:00:00.000Z",entries:[{exerciseId:"push",sets:[{reps:99}]}]}
 ];
 const push=buildExerciseProgressHistory("push",sessions);
 assert.deepEqual(push.map(x=>x.sessionId),["s2","s1"]);
 assert.equal(push[0].bestSet,10);
 assert.equal(push[0].total,18);
 assert.equal(push[0].maxLoad,10);
 assert.equal(push[0].loadUnit,"kg");
 const plank=buildExerciseProgressHistory("plank",sessions);
 assert.equal(plank[0].mode,"timed");
 assert.equal(plank[0].bestSet,30);
 assert.equal(plank[0].unit,"sec");
 assert.deepEqual(buildExerciseProgressHistory("missing",sessions),[]);
 assert.deepEqual(buildExerciseProgressHistory("push",sessions,1).map(x=>x.sessionId),["s2"]);
});

test("Exercise progression summaries compare first and latest results across a longer period", () => {
 const history=[
  {date:"2026-09-01T12:00:00.000Z",mode:"reps",unit:"reps",bestSet:6},
  {date:"2026-10-01T12:00:00.000Z",mode:"reps",unit:"reps",bestSet:8},
  {date:"2026-11-01T12:00:00.000Z",mode:"reps",unit:"reps",bestSet:10},
  {date:"2026-12-01T12:00:00.000Z",mode:"reps",unit:"reps",bestSet:9}
 ];
 const summary=summarizeExerciseProgressHistory(history);
 assert.equal(summary.sessions,4);
 assert.equal(summary.firstBest,6);
 assert.equal(summary.latestBest,9);
 assert.equal(summary.best,10);
 assert.equal(summary.averageBest,8.3);
 assert.equal(summary.change,3);
 assert.equal(summary.unit,"reps");
 assert.equal(summarizeExerciseProgressHistory([]),null);
 const mixed=summarizeExerciseProgressHistory([...history,{date:"2026-12-02T12:00:00.000Z",mode:"timed",unit:"sec",bestSet:35}]);
 assert.equal(mixed.mode,"timed");
 assert.equal(mixed.best,35);
 assert.equal(mixed.change,null);
});

test("Exercise progression trend keeps the latest chronological points and scales bars", () => {
 const history=[
  {date:"2026-12-01T12:00:00.000Z",bestSet:8,unit:"reps"},
  {date:"2026-12-02T12:00:00.000Z",bestSet:10,unit:"reps"},
  {date:"2026-12-03T12:00:00.000Z",bestSet:5,unit:"reps"},
  {date:"2026-12-04T12:00:00.000Z",bestSet:12,unit:"reps"},
  {date:"2026-12-05T12:00:00.000Z",bestSet:6,unit:"reps"},
  {date:"2026-12-06T12:00:00.000Z",bestSet:15,unit:"reps"},
  {date:"2026-12-07T12:00:00.000Z",bestSet:0,unit:"reps"},
  {date:"invalid",bestSet:99,unit:"reps"}
 ];
 const trend=buildExerciseProgressTrend(history,4);
 assert.deepEqual(trend.map(x=>x.bestSet),[5,12,6,15]);
 assert.equal(trend.at(-1).barPercent,100);
 assert.ok(trend.every(x=>x.barPercent>=8&&x.barPercent<=100));
 assert.equal(buildExerciseProgressTrend(history,1).length,1);
 assert.equal(buildExerciseProgressTrend([],6).length,0);
});

test("Exercise progression cards show an accessible recent best-set trend", async () => {
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes("Recent best-set trend"));
 assert.ok(source.includes("buildExerciseProgressTrend(completeHistory,6)"));
 assert.ok(source.includes('role="img" aria-label="Recent best-set trend for '));
});

test("Recovery history groups local-day check-ins, daily choices and workout effort", () => {
 const sessions=[
  {kind:"session",completedAt:"2026-12-08T15:00:00.000Z",effortRating:8},
  {kind:"session",completedAt:"2026-12-08T19:00:00.000Z",effortRating:6},
  {kind:"session",completedAt:"2026-12-07T16:00:00.000Z"}
 ];
 const records=[
  {kind:"workout-recovery-checkin",dateKey:"2026-12-08",recordedAt:"2026-12-08T20:00:00.000Z",energy:"low",soreness:"moderate",recovery:"unsure"},
  {kind:"workout-recovery-choice",dateKey:"2026-12-08",updatedAt:"2026-12-08T20:05:00.000Z",choice:"light"},
  {kind:"workout-recovery-checkin",dateKey:"2026-12-07",recordedAt:"2026-12-07T21:00:00.000Z",energy:"normal",soreness:"mild",recovery:"ready"},
  {kind:"unrelated-record",dateKey:"2026-12-09"}
 ];
 const history=buildWorkoutRecoveryHistory(sessions,records);
 assert.equal(history.length,2);
 assert.equal(history[0].dateKey,"2026-12-08");
 assert.equal(history[0].sessions,2);
 assert.equal(history[0].averageEffort,7);
 assert.equal(history[0].checkin.energy,"low");
 assert.equal(history[0].choice.choice,"light");
 assert.equal(history[1].dateKey,"2026-12-07");
 assert.equal(history[1].sessions,1);
 assert.equal(history[1].averageEffort,null);
 assert.equal(buildWorkoutRecoveryHistory(sessions,records,1).length,1);
});

test("Recovery tab presents a private recent recovery history", async () => {
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes("Recent recovery history"));
 assert.ok(source.includes("buildWorkoutRecoveryHistory(sessions,progress,14)"));
 assert.ok(source.includes("Your saved recovery check-ins and daily choices will appear here."));
});

test("Workout recovery insights combine recent frequency, effort and current check-in", () => {
 const now=new Date("2026-12-09T12:00:00.000Z").getTime();
 const sessions=[
  {id:"old",kind:"session",completedAt:"2026-11-20T12:00:00.000Z",totalSets:12,effortRating:10},
  {id:"a",kind:"session",completedAt:"2026-12-03T12:00:00.000Z",totalSets:10,effortRating:8},
  {id:"b",kind:"session",completedAt:"2026-12-06T12:00:00.000Z",totalSets:8,effortRating:7},
  {id:"c",kind:"session",completedAt:"2026-12-08T12:00:00.000Z",totalSets:9,effortRating:9},
  {id:"active",kind:"active-session",completedAt:"2026-12-09T11:00:00.000Z",totalSets:20,effortRating:10}
 ];
 const baseline=buildWorkoutRecoveryInsights(sessions,[],now);
 assert.equal(baseline.sessions,3);
 assert.equal(baseline.totalSets,27);
 assert.equal(baseline.hardSessions,2);
 assert.equal(baseline.averageEffort,8);
 assert.equal(baseline.recommendation,"light");
 const rest=buildWorkoutRecoveryInsights(sessions,[{kind:"workout-recovery-checkin",recordedAt:"2026-12-09T10:00:00.000Z",recovery:"need-rest"}],now);
 assert.equal(rest.recommendation,"rest");
 const highSoreness=buildWorkoutRecoveryInsights(sessions,[{kind:"workout-recovery-checkin",recordedAt:"2026-12-09T10:00:00.000Z",soreness:"high"}],now);
 assert.equal(highSoreness.recommendation,"light");
 const stale=buildWorkoutRecoveryInsights(sessions,[{kind:"workout-recovery-checkin",recordedAt:"2026-12-01T10:00:00.000Z",recovery:"need-rest"}],now);
 assert.notEqual(stale.recommendation,"rest");
});
test("Recovery check-in dates use the device's local calendar day", () => {
 const date=new Date(2026,11,9,23,45,0);
 assert.equal(localWorkoutDateKey(date),"2026-12-09");
});
test("Workout Centre offers effort ratings, recovery guidance and explicit user overrides", async () => {
 const source=await read("../src/modules/workout.js");
 for(const feature of ["data-tab=\"recovery\"","data-recovery-choice=\"suggested\"","data-recovery-choice=\"planned\"","data-recovery-choice=\"light\"","data-recovery-choice=\"rest\"","workout-recovery-checkin","workout-effort-form","effortRating","Your selection overrides the suggestion","Your workout plan and schedule were not changed"]){
  assert.ok(source.includes(feature),`Recovery system is missing: ${feature}`);
 }
});

test("recovery schedule suggestions are explicit, one-time and duplicate-safe", () => {
 const rest=recoveryScheduleSuggestion({recommendation:"rest",reason:"Recovery is appropriate."},"2026-12-09",[]);
 assert.deepEqual({title:rest.title,canAdd:rest.canAdd,dateKey:rest.dateKey,duration:rest.duration,category:rest.category,repeat:rest.repeat},{title:"Recovery day",canAdd:true,dateKey:"2026-12-09",duration:20,category:"recovery",repeat:"none"});
 const duplicate=recoveryScheduleSuggestion({recommendation:"rest"},"2026-12-09",[{kind:"activity",date:"2026-12-09",category:"recovery",title:"Recovery day"}]);
 assert.equal(duplicate.canAdd,false);
 const light=recoveryScheduleSuggestion({recommendation:"light",reason:"Keep it easy."},"2026-12-09",[]);
 assert.equal(light.title,"Gentle recovery and mobility");
 assert.equal(light.canAdd,true);
 const planned=recoveryScheduleSuggestion({recommendation:"planned"},"2026-12-09",[]);
 assert.equal(planned.title,"");
 assert.equal(planned.canAdd,false);
 const override=recoveryScheduleSuggestion({recommendation:"rest"},"2026-12-09",[],"planned");
 assert.equal(override.recommendation,"rest");
 assert.equal(override.effectiveChoice,"planned");
 assert.equal(override.title,"");
 const chosenRest=recoveryScheduleSuggestion({recommendation:"planned"},"2026-12-09",[],"rest");
 assert.equal(chosenRest.title,"Recovery day");
 assert.equal(chosenRest.canAdd,true);
});
test("Weekly Review and Schedule connect recovery guidance without automatic changes", async () => {
 const workout=await read("../src/modules/workout.js");
 const schedule=await read("../src/modules/schedule.js");
 assert.ok(workout.includes("Recovery recommendation"));
 assert.ok(workout.includes("No schedule changes are made here."));
 assert.ok(workout.includes("Your selected approach today:"));
 assert.ok(schedule.includes("Your selected approach today:"));
 assert.ok(schedule.includes("data-add-recovery-suggestion"));
 assert.ok(schedule.includes("if(!confirm("));
 assert.ok(schedule.includes("repeat:\"none\""));
 assert.ok(schedule.includes("Existing activities will not be changed."));
});

test("Schedule Sick / Away mode and gradual return are optional, persistent status guidance without changing plans", async () => {
 const active=buildTrainingStatusGuidance(null);
 assert.equal(active.status,"active");
 assert.deepEqual(active.actions,["pause"]);
 const paused=buildTrainingStatusGuidance({kind:"training-status",status:"paused"});
 assert.equal(paused.status,"paused");
 assert.match(paused.message,/preserved/);
 assert.deepEqual(paused.actions,["resume","gradual"]);
 const gradual=buildTrainingStatusGuidance({kind:"training-status",status:"gradual"});
 assert.equal(gradual.status,"gradual");
 assert.match(gradual.message,/comfortable effort/);
 assert.deepEqual(gradual.actions,["resume"]);
 const source=await read("../src/modules/schedule.js");
 for(const feature of ["Start Sick / Away mode","Begin gradual return","Resume normally","Finish gradual return / resume normally","training-status","Your workout plans have not been changed","does not currently send training notifications"]) {
  assert.ok(source.includes(feature),`Missing training status feature: ${feature}`);
 }
});

test("Gradual return preferences validate stored limits and remain user-controlled", async () => {
 assert.deepEqual(buildGradualReturnSettings(null),{sessionsPerWeek:2,reviewDays:7,nextReviewDate:null});
 assert.deepEqual(buildGradualReturnSettings({gradualSessionsPerWeek:4,gradualReviewDays:14,gradualNextReviewDate:"2026-12-23"}),{sessionsPerWeek:4,reviewDays:14,nextReviewDate:"2026-12-23"});
 assert.deepEqual(buildGradualReturnSettings({gradualSessionsPerWeek:99,gradualReviewDays:5}),{sessionsPerWeek:2,reviewDays:7,nextReviewDate:null});
 const source=await read("../src/modules/schedule.js");
 for(const feature of ["Gradual return schedule","Maximum training days per week","Review your return plan every","Save gradual return preferences","gradual-return-settings-form","Your existing activities and workout plans are never changed automatically","gradualNextReviewDate"]) {
  assert.ok(source.includes(feature),`Missing gradual return control: ${feature}`);
 }
});

test("In-app schedule reminders respect time windows, opt-in, completion and Sick / Away mode", () => {
 const now=new Date(2026,11,9,9,0,0);
 const records=[
  {id:"workout",kind:"activity",title:"Workout",category:"workout",date:"2026-12-09",time:"09:30",reminderEnabled:true,repeat:"none"},
  {id:"work",kind:"activity",title:"Work shift",category:"work",date:"2026-12-09",time:"09:15",reminderEnabled:true,repeat:"none"},
  {id:"personal",kind:"activity",title:"Call",category:"personal",date:"2026-12-09",time:"09:50",reminderEnabled:true,repeat:"none"},
  {id:"off",kind:"activity",title:"Not opted in",category:"workout",date:"2026-12-09",time:"09:10",repeat:"none"},
  {id:"done",kind:"activity",title:"Completed",category:"work",date:"2026-12-09",time:"09:10",reminderEnabled:true,repeat:"none",completedDates:["2026-12-09"]},
  {id:"skipped",kind:"activity",title:"Skipped",category:"work",date:"2026-12-09",time:"09:10",reminderEnabled:true,repeat:"none",skippedDates:["2026-12-09"]},
  {id:"late",kind:"activity",title:"Outside window",category:"work",date:"2026-12-09",time:"11:00",reminderEnabled:true,repeat:"none"},
  {id:"no-time",kind:"activity",title:"No time",category:"work",date:"2026-12-09",reminderEnabled:true,repeat:"none"}
 ];
 const active=buildInAppScheduleReminders(records,"active",now,60);
 assert.deepEqual(active.map(x=>x.id),["work","workout","personal"]);
 assert.equal(active[0].minutesUntil,15);
 const paused=buildInAppScheduleReminders(records,"paused",now,60);
 assert.deepEqual(paused.map(x=>x.id),["work","personal"]);
 assert.deepEqual(buildInAppScheduleReminders(records,"active",now,10).map(x=>x.id),[]);
 const completed=buildInAppScheduleReminders([{...records[0],completedDates:["2026-12-09"]}],"active",now,60);
 assert.deepEqual(completed,[]);
});

test("Home and Dashboard show a helpful fallback if local data cannot be loaded", async () => {
 const app=await read("../src/app.js");
 assert.ok(app.includes('renderHomeReminders(root).catch(error=>{if(root)root.innerHTML='));
 assert.ok(app.includes("renderHomeMuscleRecoveryWidget"));
 assert.ok(app.includes('then(()=>applyPageLayout(main,"home"))'));
 assert.ok(app.includes('renderDashboard(root).then(()=>applyPageLayout(root,"dashboard")).catch(error=>{if(root)root.innerHTML='));
 assert.ok(app.includes("Reminders could not be loaded. Open your Schedule to review activities."));
 assert.ok(app.includes("Your dashboard could not be loaded. Please try opening it again."));
});

test("Home and Dashboard refresh local schedule reminders when the app returns to the foreground", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 assert.ok(app.includes("function refreshVisibleHomeAndDashboard()"));
 assert.ok(app.includes("async function renderHomeReminders(root)"));
 assert.ok(app.includes('if(name==="home"){')&&app.includes('renderHomeReminders(root).catch(error=>'));
 assert.ok(html.includes('id="home-reminders-root"'));
 assert.ok(app.includes('document.addEventListener("visibilitychange",refreshVisibleHomeAndDashboard)'));
 assert.ok(app.includes('window.addEventListener("pageshow",refreshVisibleHomeAndDashboard)'));
 assert.ok(app.includes('if(document.visibilityState!=="visible")return'));
 assert.ok(app.includes("if(root)renderHomeReminders(root)"));
 assert.ok(app.includes("if(root)renderDashboard(root)"));
});

test("Schedule reminders stay local and in-app only, with no push service or permission flow", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const schedule=await read("../src/modules/schedule.js");
 const worker=await read("../service-worker.js");
 assert.ok(app.includes("buildInAppScheduleReminders"));
 assert.ok(app.includes("preference-schedule-reminders"));
 assert.ok(app.includes("scheduleReminders:false"));
 assert.ok(html.includes("These are not iPhone notifications"));
 assert.ok(html.includes("appear only while you use Optimum Form"));
 assert.ok(schedule.includes('name="reminderEnabled"'));
 assert.ok(schedule.includes("reminderEnabled:fields.reminderEnabled.checked"));
 assert.ok(worker.includes("./src/modules/reminders.js"));
 assert.ok(!worker.includes('self.addEventListener("push"'));
 assert.ok(!worker.includes('self.addEventListener("notificationclick"'));
 assert.ok(!app.includes("Notification.requestPermission"));
 assert.ok(!app.includes("PushManager"));
 assert.ok(!html.includes("push-readiness-status"));
});
test("Screen changes use concise accessible announcements without exposing private section names", async () => {
 const html=await read("../index.html");
 const app=await read("../src/app.js");
 const css=await read("../styles/app.css");
 assert.ok(html.includes('id="app-announcements" class="sr-only" role="status" aria-live="polite" aria-atomic="true"'));
 assert.ok(html.includes('<main id="main-content" tabindex="-1"></main>'));
 assert.ok(!html.includes('<main id="main-content" tabindex="-1" aria-live="polite"></main>'));
 assert.ok(app.includes('const announcement=document.querySelector("#app-announcements")'));
 assert.ok(app.includes('kegel:"Personal Training",edging:"Private training section opened"'));
 assert.ok(app.includes('if(announcement)announcement.textContent=screenLabels[name]||"Screen opened"'));
 assert.ok(css.includes(".sr-only{position:absolute!important"));
});

test("All interactive controls receive a consistent visible keyboard focus indicator", async () => {
 const css=await read("../styles/app.css");
 assert.ok(css.includes(":where(button,a,input,select,textarea,summary,[tabindex]):focus-visible"));
 assert.ok(css.includes("outline:2px solid #78bdff;outline-offset:3px"));
});

test("Navigation provides a skip-to-content link and explicit main-content relationships", async () => {
 const html=await read("../index.html");
 const css=await read("../styles/app.css");
 assert.ok(html.includes('<a class="skip-link" href="#main-content">Skip to main content</a>'));
 assert.equal((html.match(/aria-controls="main-content"/g)||[]).length,5);
 assert.equal((html.match(/class="nav-item[^"]*" type="button"/g)||[]).length,5);
 assert.ok(html.includes('class="nav-item selected" type="button" data-go="home" aria-controls="main-content" aria-current="page"'));
 assert.ok(css.includes(".skip-link:focus{transform:translateY(0)"));
});

test("feature sections recover with a clear message when local rendering or storage fails", async () => {
  const source = await read("../src/app.js");
  assert.ok(source.includes("function runSectionRenderer(renderer,root,label,page)"));
  assert.ok(source.includes('role="alert"'));
  assert.ok(source.includes("Your saved information has not been intentionally changed."));
  for (const section of ["renderWorkout", "renderEdging", "renderNutrition", "renderProgress"]) {
    assert.ok(source.includes("runSectionRenderer(" + section), section + " must use the safe renderer");
  }
  assert.ok(source.includes("runSectionRenderer(root=>renderSchedule(root,{resetView:true})"), "renderSchedule must use the safe renderer and reset its view on entry");
  assert.ok(source.includes("await renderKegel(root)"), "Kegel must render inside the safe async renderer");
  assert.ok(source.includes('runSectionRenderer(async()=>'));
  assert.ok(source.includes("await renderBackup"));
});


test("local database clears a stale connection after the browser closes it", async () => {
  const source = await read("../src/core/database.js");
  assert.ok(source.includes("db.onclose = () => {"));
  assert.ok(source.includes("db.onversionchange = () => {"));
  assert.ok(source.includes("databasePromise = undefined;"));
});


test("service worker keeps cache refresh alive and falls back to network on cache errors", async () => {
  const source = await read("../service-worker.js");
  assert.ok(source.includes("event.waitUntil(networkFetch.then(() => undefined).catch(() => undefined))"));
  assert.ok(source.includes(".catch(() => networkFetch)"));
  assert.ok(source.includes("if (cached) return cached;"));
  assert.ok(source.includes("return networkFetch;"));
});


test("Edging privacy credential verification safely rejects malformed local records", async () => {
  assert.equal(await verifyPrivacyCredential("123456", {salt:"not-hex",hash:"bad",version:1,iterations:210000}), false);
  assert.equal(await verifyPrivacyCredential("123456", {salt:"00".repeat(16),hash:"00".repeat(32),version:1,iterations:1}), false);
  assert.equal(await verifyPrivacyCredential("12345", {salt:"00".repeat(16),hash:"00".repeat(32),version:1,iterations:210000}), false);
});

test("Edging privacy credentials verify a valid PIN and reject an incorrect PIN", async () => {
  const credential = await createPrivacyCredential("482615");
  assert.equal(await verifyPrivacyCredential("482615", credential), true);
  assert.equal(await verifyPrivacyCredential("482614", credential), false);
});

test("optional training cues cannot reject a timer transition when local preferences fail", async () => {
  const source = await read("../src/modules/training-cues.js");
  assert.ok(source.includes("Optional cues must never interrupt a workout or timed session"));
  assert.ok(source.includes("preferences={audioCues:false,spokenCoaching:false,vibration:false}"));
});


test("Audio output test starts directly from the Settings tap and recovers interrupted contexts", async () => {
 const cues=await read("../src/modules/training-cues.js");
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 assert.ok(cues.includes('audioContext.state==="closed"'));
 assert.ok(cues.includes('context.state!=="running"'));
 assert.ok(cues.includes("export function playTrainingTestTone()"));
 assert.ok(cues.includes("emitTrainingTone(660,0.14,0.24)"));
 assert.ok(app.includes('testAudio?.addEventListener("click"'));
 assert.ok(app.includes("playTrainingTestTone()"));
 assert.ok(html.includes('id="test-audio-cue"'));
 assert.ok(html.includes('id="test-audio-status"'));
});

test("Timed training cues prepare iOS Safari audio during a user gesture", async () => {
 const cues=await read("../src/modules/training-cues.js");
 const workout=await read("../src/modules/workout.js");
 const kegel=await read("../src/modules/kegel.js");
 const edging=await read("../src/modules/edging.js");
 assert.ok(cues.includes("export function prepareTrainingAudio()"));
 assert.ok(cues.includes("context.resume()"));
 assert.ok(workout.includes("prepareTrainingAudio();\n const entries="));
 assert.ok(kegel.includes("prepareTrainingAudio();\n const now="));
 assert.ok(edging.includes('addEventListener("click",()=>{prepareTrainingAudio();session='));
 assert.ok(!edging.includes("audio and vibration playback integration is still in development"));
 assert.ok(edging.includes("stopTrainingSpeech();"),"Private spoken coaching should stop when Edging is concealed or locked");
});


test("Setup and settings surface local-storage save failures instead of leaving unhandled promises", async () => {
 const app=await read("../src/app.js");
 assert.ok(app.includes('id="setup-save-status"'));
 assert.ok(app.includes("Setup draft save:"));
 assert.ok(app.includes("Setup completion:"));
 assert.ok(app.includes("Settings save:"));
 assert.ok(app.includes("Your preference could not be saved"));
});


test("local database detects unavailable IndexedDB without relying on the window property existing", async () => {
 const source = await read("../src/core/database.js");
 assert.ok(source.includes('typeof indexedDB === "undefined" || !indexedDB'));
 assert.ok(source.includes("This browser does not support local app storage."));
});


test("offline shell pre-caches every local JavaScript module imported by the app", async () => {
 const worker=await read("../service-worker.js");
 const files=await readdir(new URL("../src/",import.meta.url),{recursive:true});
 const modules=files.filter(file=>file.endsWith(".js"));
 const missing=[];
 for(const file of modules){
  const source=await read("../src/"+file);
  const imports=source.matchAll(/(?:\bfrom\s*|\bimport\s*)["'](\.{1,2}\/[^"']+)["']/g);
  for(const match of imports){
   const resolved=path.normalize(path.join("src",path.dirname(file),match[1]));
   if(!worker.includes('"./'+resolved+'"'))missing.push(resolved);
  }
 }
 assert.deepEqual(missing,[],"Every local module dependency must be included in the offline app shell");
});


test("exercise library filters and labels exercises by their saved training library", async () => {
 const source=await read("../src/modules/workout.js");
 assert.ok(source.includes('const TRAINING_LIBRARIES=["Calisthenics","Gym Equipment","Mobility & Recovery"]'));
 assert.ok(source.includes('const libraryCategories=["All",...TRAINING_LIBRARIES]'));
 assert.ok(source.includes("libraryCategories.map(x=>"));
 assert.ok(source.includes("orderedLibraryExercises().filter(x=>category===\"All\"||exerciseTrainingLibrary(x)===category)"));
 assert.ok(source.includes('const library=exerciseTrainingLibrary(ex)'));
 assert.ok(source.includes('data-exercise-library'));
});

test("exercise library opens illustrated movement guidance for every listed exercise", async () => {
 const source=await read("../src/modules/workout.js");
 for(const id of ["push-up","squat","reverse-lunge","pull-up","dead-bug","band-row","dumbbell-row","glute-bridge","hip-hinge","cat-cow","underhand-inverted-row","bench-dip","close-grip-push-up","diamond-push-up","pike-push-up","elevated-pike-push-up","abdominal-crunch","tuck-crunch","reverse-crunch","bent-knee-leg-raise","side-plank","bicycle-crunch","bird-dog","walking-lunge","split-squat","single-leg-glute-bridge","donkey-kick","hamstring-walkout","single-leg-hip-hinge","standing-calf-raise","single-leg-calf-raise","feet-elevated-push-up","wide-grip-push-up","incline-push-up","chest-dip","wide-grip-pull-up","chin-up","inverted-row","scapular-pull-up","reverse-snow-angel","modified-superman-hold","hanging-knee-raise"]) assert.ok(source.includes('"'+id+'"'),`missing illustrated exercise guide: ${id}`);
 for(const feature of ["EXERCISE_POSES","EXERCISE_MOTION","exercisePoseSvg","exerciseGuideMarkup","Start in a straight plank","HOW TO DO IT","guide-arrow","Muscles worked","Common mistakes","showExerciseDetail"]) assert.ok(source.includes(feature),`exercise guidance is missing: ${feature}`);
});


test("calendar training entries open the matching workout, Kegel or Personal Training screen", async () => {
 const scheduleImport=await read("../src/modules/schedule.js");
 const appDashboard=await read("../src/app.js");
 assert.ok(scheduleImport.includes("getAllRecords, getRecord, putRecord, deleteRecord"),"Schedule must import getRecord for daily targets");
 assert.ok(appDashboard.includes("data-dashboard-open-training"),"Dashboard scheduled training entries need direct launch controls");
 assert.ok(appDashboard.includes("data-dashboard-training=\"kegel\""),"Dashboard needs a direct Kegel launch");
 assert.ok(appDashboard.includes("data-dashboard-training=\"personal\""),"Dashboard needs a direct Personal Training launch");
 const schedule=await read("../src/modules/schedule.js");
 const app=await read("../src/app.js");
 const workout=await read("../src/modules/workout.js");
 const kegel=await read("../src/modules/kegel.js");
 for(const feature of ['data-open-training','data-open-target','onOpenTraining({...record,date:button.dataset.date})','schedule-open-training']) assert.ok(schedule.includes(feature),feature);
 assert.ok(app.includes('trainingLaunch?.planId'));
 assert.ok(app.includes('trainingLaunch?.startMode'));
 assert.ok(workout.includes('if(planId){'));
 assert.ok(kegel.includes('if(startMode==="strength"||startMode==="relax"){startSession(startMode);return;}'));
});


test("weekly training recommendations create an approval-only recurring calendar plan", async () => {
 const source=await read("../src/modules/recommendations.js");
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const worker=await read("../service-worker.js");
 for(const feature of ["buildTrainingRecommendations","availableDays","workouts:workoutDays.length","kegel:kegelDays.length","personal:personalDays.length","repeat:\"weekly\"","recommendationBatchId","Accept and add to My Schedule & Dashboard","nothing is added until you accept","recommendationArchived:true"]) assert.ok(source.includes(feature),feature);
 assert.ok(app.includes('import { renderRecommendations } from "./modules/recommendations.js"'));
 assert.ok(app.includes('if(name==="recommendations") runSectionRenderer(renderRecommendations'));
 assert.ok(app.includes('data-go="recommendations"'));
 assert.ok(html.includes('data-template="recommendations"'));
 assert.ok(worker.includes('"./src/modules/recommendations.js"'));
});


test("personal goals screen provides an adult healthy-weight reference and editable performance goals", async () => {
 const source=await read("../src/modules/goals.js");
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const worker=await read("../service-worker.js");
 for(const feature of ["healthyRange","18.5*metres*metres","24.9*metres*metres","goalWeight","energyLevel","targetEnergyLevel","strengthLevel","targetStrengthLevel","enduranceLevel","targetEnduranceLevel","goalTracking","goal.paused","goalRowsMarkup","data-goal-current","data-goal-target","updateRange","Save my goals and statistics","BMI does not distinguish muscle from fat"]) assert.ok(source.includes(feature),feature);
 assert.ok(app.includes('import { renderGoals } from "./modules/goals.js"'));
 assert.ok(app.includes('if(name==="goals") runSectionRenderer(renderGoals'));
 assert.ok(html.includes('data-template="goals"'));
 assert.ok(worker.includes('"./src/modules/goals.js"'));
});

// Keep both training tools covered within the renamed portal.
test("Personal Training portal contains separate Kegel and Edging sections and home tiles follow the requested order", async () => {
 const app=await read("../src/app.js");
 const html=await read("../index.html");
 const homeStart=html.indexOf('<template data-template="home">');
 const homeEnd=html.indexOf("</template>",homeStart)+11;
 const home=html.slice(homeStart,homeEnd);
 const kegelStart=html.indexOf('<template data-template="kegel">');
 const kegelEnd=html.indexOf("</template>",kegelStart)+11;
 const kegel=html.slice(kegelStart,kegelEnd);
 for(const tile of ['data-go="workout"','data-go="kegel"','data-go="schedule"','data-go="dashboard"','data-go="goals"','data-go="progress"','data-go="settings"','data-go="nutrition"']) assert.ok(home.includes(tile),tile);
 assert.ok(home.includes("Personal Training"));
 assert.ok(!home.includes("Kegel Training"));
 assert.ok(!home.includes('data-go="edging"'));
 assert.ok(kegel.includes("<h2>Personal Training</h2>"));
 assert.ok(kegel.includes("<h3>Kegel Training</h3>"));
 assert.ok(kegel.includes("<h3>Edging Training</h3>"));
 assert.ok(kegel.includes('id="kegel-root"'));
 assert.ok(kegel.includes('id="personal-training-root"'));
 assert.ok(app.includes('await renderEdging(personalRoot)'));
 assert.ok(app.includes('personalTraining:category==="personal"'));
 assert.ok(app.includes('category==="workout"?"workout":"kegel"'));
 assert.ok(app.includes('if((currentScreen==="kegel"||currentScreen==="edging")&&name!==currentScreen)lockEdgingPrivacy()'));
});


test("Goals support selecting multiple main goals and save the chosen activity level", async () => {
 const source=await read("../src/modules/goals.js");
 const css=await read("../styles/app.css");
 for(const feature of ["data-main-goal-choice","Select one or more main goals","Add selected goals","forEach(input=>addGoal(input.value))",'name="activityLevel"','"activityLevel"']) assert.ok(source.includes(feature),feature);
 assert.ok(css.includes(".goal-choice-grid{"));
});

test("Nutrition shows personalized daily recommendations from profile stats and selected goals", async () => {
 const source=await read("../src/modules/nutrition.js");
 const goals=await read("../src/modules/goals.js");
 const css=await read("../styles/app.css");
 for(const feature of ["nutritionRecommendations","nutrition-recommendations","6.25*height*100","activityLevel","protein","carbs","calorieNote","nutrition-use-recommendations","daily-targets","getRecord(\"settings\",\"profile\")"]) assert.ok(source.includes(feature),feature);
 assert.ok(goals.includes('name="activityLevel"'));
 assert.ok(css.includes(".nutrition-recommendation-grid{"));
});


test("dashboard separates outstanding today activities from the next day", async () => {
  const app = await read("../src/app.js");
  const css = await read("../styles/app.css");
  assert.match(app, /data-dashboard-activity-tab="today"/);
  assert.match(app, /data-dashboard-activity-tab="tomorrow"/);
  assert.match(app, /outstandingToday=todayActivities\.filter\(item=>!isCompleted\(item,today\)&&!isSkipped\(item,today\)\)/);
  assert.match(app, /occurrence\(item,date\)/);
  assert.match(css, /\.dashboard-activity-tabs/);
});


test("Progress Timeline is contained inside the closed-by-default Photo Library", async () => {
 const source=await read("../src/modules/progress.js");
 const libraryStart=source.indexOf('id="progress-photo-library-panel"');
 const timeline=source.indexOf('section("Progress Timeline"');
 const recovery=source.indexOf('section("Recovery & Readiness"');
 assert.ok(libraryStart>=0 && timeline>libraryStart && timeline<recovery,"Timeline must be rendered inside the Photo Library before its closing panel markup");
 assert.equal((source.match(/section\("Progress Timeline"/g)||[]).length,1,"There must be only one Progress Timeline");
});

test("Progress photo deletion requires explicit confirmation before permanent removal", async () => {
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes('window.confirm("Are you sure you want to permanently delete this progress photo? This action cannot be undone.")'));
 assert.ok(source.includes('if(!confirmed)return;'));
 assert.ok(source.includes('await deleteRecord("progress",id);'));
 assert.ok(source.includes('Progress photo permanently deleted from this device.'));
});

test("Progress photo save accepts a normal YYYY-MM-DD date before writing the record", async () => {
 const source=await read("../src/modules/progress.js");
 assert.ok(source.includes('!/^\\d{4}-\\d{2}-\\d{2}$/.test(photoDate)'));
 assert.ok(!source.includes('!/^\\\\d{4}-\\\\d{2}-\\\\d{2}$/.test(photoDate)'));
 assert.ok(source.includes('await putRecord("progress",record);'));
 assert.ok(source.includes('const savedRecord=await getRecord("progress",record.id)'));
 assert.ok(source.includes('savedRecord.dataUrl!==record.dataUrl'));
 assert.ok(source.includes('could not verify that the photo was stored'));
});

test("Photo Library has a separate six-digit PIN gate and locks when the app is backgrounded", async () => {
 const source=await read("../src/modules/progress.js");
 const app=await read("../src/app.js");
 const db=await read("../src/core/database.js");
 const backup=await read("../src/modules/backup.js");
 for(const feature of ["photo-library-privacy","createPrivacyCredential(pin)","verifyPrivacyCredential(pin,credential)","photoLibraryUnlocked","lockProgressPhotoLibrary","photo-library-pin-form",'inputmode="numeric"']) assert.ok(source.includes(feature),`Photo Library PIN is missing: ${feature}`);
 assert.ok(app.includes('currentScreen==="progress"&&name!=="progress"'));
 assert.ok(source.includes('document.visibilityState==="hidden"'));
 assert.ok(db.includes('["edging-privacy","photo-library-privacy"]'));
 assert.ok(backup.includes('["edging-privacy","photo-library-privacy"]'));
});


test("Photo Library shows a browser-reported storage percentage and explains its limits", async () => {
 const source=await read("../src/modules/progress.js");
 const css=await read("../styles/app.css");
 for(const feature of ["navigator?.storage","storage.estimate()","photo-storage-value","photo-storage-bar","estimated website storage allowance","not a measure of all free space on your iPhone"]) assert.ok(source.includes(feature),feature);
 assert.ok(css.includes(".photo-storage-meter{"));
 assert.ok(css.includes(".photo-storage-track span.near-limit{"));
});

test("local database turns storage quota failures into a clear photo cleanup warning", async () => {
 const source=await read("../src/core/database.js");
 assert.ok(source.includes('error?.name==="QuotaExceededError"'));
 assert.ok(source.includes("browser storage allowance appears to be full"));
 assert.ok(source.includes("Delete a few old progress photos"));
});


test("barcode product lookup displays available nutrition facts before adding food", async () => {
  const source = await read("../src/modules/nutrition.js");
  assert.ok(source.includes('const nutritionRows=fields.filter(key=>per100[key]!==null&&Number.isFinite(per100[key]))'));
  assert.ok(source.includes('Nutrition facts (per 100 g)'));
  assert.ok(source.includes('This product is listed, but the food database has no nutrition values'));
  assert.ok(source.includes('energyKj!==null?energyKj/4.184:null'));
});


test("universal layout editor supports every main page and saves per-page arrangements locally", async () => {
  const layout = await read("../src/modules/layout.js");
  const app = await read("../src/app.js");
  const worker = await read("../service-worker.js");
  for (const page of ["home", "dashboard", "workout", "kegel", "edging", "nutrition", "schedule", "goals", "progress", "settings", "recommendations"]) {
    assert.match(layout, new RegExp("\\b" + page + ":"));
  }
  assert.match(layout, /id: recordId, value/);
  assert.ok(layout.includes('const recordId = "layout:" + page'));
  assert.match(layout, /pointerdown/);
  assert.match(layout, /pointermove/);
  assert.ok(layout.includes('doc.addEventListener("pointermove", moveToPointer, true)'),"Pointer movement must be tracked at the document capture phase during a drag");
  assert.ok(layout.includes('doc.addEventListener("pointerup", finishDrag, true)'),"Pointer release must be tracked at the document capture phase during a drag");
  assert.ok(layout.includes('handle.setPointerCapture?.(event.pointerId)'),"The selected drag handle must capture its own pointer");
  assert.ok(layout.includes('handle.addEventListener("lostpointercapture", finishDrag'),"A cancelled or interrupted handle capture must finish the drag cleanly");
  assert.ok(layout.includes("event.pointerId !== dragPointerId"),"Only the active drag pointer may move the widget");
  assert.ok(layout.includes('widgets.addEventListener("touchstart"'),"iOS must have a native touch-start drag path");
  assert.ok(layout.includes('doc.addEventListener("touchmove", moveToTouch, { capture: true, passive: false })'),"iOS touch movement must be observed without passive scrolling");
  assert.ok(layout.includes('event.pointerType === "touch"'),"Touch pointers must not start a duplicate pointer drag");
  assert.match(layout, /layout-reset/);
  assert.match(layout, /layout-toggle/);
  assert.match(layout, /ArrowUp.*ArrowDown/);
  assert.match(app, /applyPageLayout/);
  assert.ok(app.includes("main.dataset.currentScreen=name"));
  assert.ok(worker.includes('"./src/modules/layout.js"'));
  assert.match(worker, /optimum-form-shell-v254/);
});


import { createAiPrivacyController, AI_DATA_SCOPES, AI_PROTECTED_AREAS } from "../src/modules/ai-privacy.js";

test("AI privacy denies all data and protected areas by default", () => {
  const controller = createAiPrivacyController({ documentRef: null, windowRef: null });
  for (const scope of AI_DATA_SCOPES) assert.equal(controller.canShare(scope), false);
  for (const area of AI_PROTECTED_AREAS) assert.equal(controller.canAccessProtected(area), false);
  assert.deepEqual(controller.getConsent(), []);
  controller.dispose();
});

test("AI privacy consent accepts only explicitly approved ordinary data scopes", () => {
  const controller = createAiPrivacyController({ documentRef: null, windowRef: null });
  assert.deepEqual(controller.setConsent(["profile", "workouts"]), ["profile", "workouts"]);
  assert.equal(controller.canShare("profile"), true);
  assert.equal(controller.canShare("workouts"), true);
  assert.equal(controller.canShare("nutrition"), false);
  assert.throws(() => controller.setConsent(["photo-library"]), /not supported/);
  assert.throws(() => controller.setConsent(["credentials"]), /not supported/);
  controller.dispose();
});

test("AI protected-area access requires successful verification by the existing lock", async () => {
  const controller = createAiPrivacyController({ documentRef: null, windowRef: null });
  assert.equal(await controller.requestProtectedAccess("photo-library"), false);
  assert.equal(await controller.requestProtectedAccess("photo-library", async () => false), false);
  assert.equal(controller.canAccessProtected("photo-library"), false);
  assert.equal(await controller.requestProtectedAccess("photo-library", async () => true), true);
  assert.equal(controller.canAccessProtected("photo-library"), true);
  controller.dispose();
  assert.equal(controller.canAccessProtected("photo-library"), false);
});

test("AI temporary protected grants are revoked when the app is backgrounded or closed", async () => {
  const listeners = new Map();
  const fakeDocument = {
    visibilityState: "visible",
    addEventListener: (name, callback) => listeners.set("document:" + name, callback),
    removeEventListener: name => listeners.delete("document:" + name)
  };
  const fakeWindow = {
    addEventListener: (name, callback) => listeners.set("window:" + name, callback),
    removeEventListener: name => listeners.delete("window:" + name)
  };
  const controller = createAiPrivacyController({ documentRef: fakeDocument, windowRef: fakeWindow });
  assert.equal(await controller.requestProtectedAccess("private-files", async () => true), true);
  assert.equal(controller.canAccessProtected("private-files"), true);
  fakeDocument.visibilityState = "hidden";
  listeners.get("document:visibilitychange")();
  assert.equal(controller.canAccessProtected("private-files"), false);
  assert.equal(await controller.requestProtectedAccess("backups", async () => true), true);
  listeners.get("window:pagehide")();
  assert.equal(controller.canAccessProtected("backups"), false);
  controller.dispose();
  assert.equal(listeners.size, 0);
});

test("AI permission controller never persists a protected-area grant", async () => {
  const controller = createAiPrivacyController({ documentRef: null, windowRef: null });
  await controller.requestProtectedAccess("private-training", async () => true);
  assert.equal(controller.canAccessProtected("private-training"), true);
  controller.dispose();
  const reopenedController = createAiPrivacyController({ documentRef: null, windowRef: null });
  assert.equal(reopenedController.canAccessProtected("private-training"), false);
  reopenedController.dispose();
});


test("AI Personal Coach provides a private one-way Coach Plan import", async () => {
  const html = await read("../index.html");
  const app = await read("../src/app.js");
  const coach = await read("../src/modules/ai-coach.js");
  const importer = await read("../src/modules/coach-plan-import.js");
  const layout = await read("../src/modules/layout.js");
  const worker = await read("../service-worker.js");
  assert.ok(html.includes('data-go="ai-coach"'));
  assert.ok(html.includes('data-template="ai-coach"'));
  assert.ok(app.includes('import { renderAiCoach } from "./modules/ai-coach.js"'));
  assert.ok(app.includes('runSectionRenderer(renderAiCoach,main,"ChatGPT Coach Plan","ai-coach")'));
  assert.ok(layout.includes('"ai-coach": ".ai-coach-screen > .ai-coach-panel"'));
  assert.ok(coach.includes('type="file" accept=".json,application/json"'));
  assert.ok(coach.includes("readCoachPlanFile"));
  assert.ok(coach.includes("saveApprovedCoachPlan"));
  assert.ok(coach.includes("approve.disabled=true"));
  for (const protectedArea of ["Photo Library", "Personal Training (Kegel and Edging)", "Private files", "Backups", "PINs, passwords and credentials"]) assert.ok(coach.includes(protectedArea));
  assert.ok(coach.includes("Manual one-way import"));
  assert.ok(coach.includes("No account linking, API key, subscription or network transfer"));
  assert.doesNotMatch(coach, /\bfetch\s*\(/);
  assert.ok(importer.includes('format !== COACH_PLAN_FORMAT'));
  assert.ok(importer.includes("not in this version of the Optimum Form exercise library"));
  assert.ok(importer.includes("addRecords(entries)"));
  assert.ok(worker.includes("optimum-form-shell-v254"));
  assert.ok(worker.includes('"./src/modules/coach-plan-import.js"'));
});


test("layout editor provides accessible tap controls to move sections and saves the new order", async () => {
  const layout = await read("../src/modules/layout.js");
  const css = await read("../styles/app.css");
  assert.ok(layout.includes('up.dataset.layoutMove = "up"'));
  assert.ok(layout.includes('down.dataset.layoutMove = "down"'));
  assert.ok(layout.includes('widgets.addEventListener("click", async event => {'));
  assert.ok(layout.includes("updateMoveButtons();"));
  assert.ok(layout.includes("await save();"));
  assert.ok(layout.includes('announce("Moved "'));
  assert.ok(css.includes(".layout-move-controls{"));
  assert.ok(css.includes(".layout-move-button{"));
});


test("layout widgets can collapse independently while Start and Begin actions remain visible", async () => {
  const layout = await read("../src/modules/layout.js");
  const css = await read("../styles/app.css");
  assert.ok(layout.includes('header.className = "layout-widget-header"'));
  assert.ok(layout.includes('toggle.dataset.layoutCollapse = id'));
  assert.ok(layout.includes('const collapsed = new Set(Array.isArray(saved.collapsed)'));
  assert.ok(layout.includes('collapsed: [...collapsed]'));
  assert.ok(layout.includes('entry.node.hidden = collapsed.has(entry.id)'));
  assert.ok(layout.includes('const collapseButton = event.target.closest("[data-layout-collapse]")'));
  assert.ok(layout.includes(`querySelectorAll(\"[data-layout-primary-action='true']\")`));
  assert.ok(layout.includes("querySelectorAll(\"button, a, [role='button']\")"));
  assert.ok(layout.includes('toggle.setAttribute("aria-expanded"'));
  assert.ok(css.includes(".layout-widget-header{"));
  assert.ok(css.includes(".layout-widget-content[hidden]{display:none!important}"));
  assert.ok(css.includes(".layout-widget-primary-actions{"));
});

test("alternating schedule rotation uses calendar weeks across daylight-saving transitions", () => {
 assert.equal(calendarWeeksBetween("2026-03-02","2026-03-09"),1);
 assert.equal(calendarWeeksBetween("2026-10-26","2026-11-02"),1);
 assert.equal(calendarWeeksBetween("2026-03-09","2026-03-02"),-1);
 assert.equal(calendarWeeksBetween("2026-03-02","2026-03-16"),2);
});

test("Guided routines pause on app background and preserve remaining phase time", () => {
 const working={stage:"working",stageEndsAt:15000,repIndex:2,phaseIndex:1};
 assert.equal(pauseGuidedStateForBackground(working,10000),true);
 assert.equal(working.stage,"paused");
 assert.equal(working.pausedFromStage,"working");
 assert.equal(working.pausedRemainingMs,5000);
 assert.equal(working.repIndex,2);
 assert.equal(working.phaseIndex,1);
 const resting={stage:"resting",stageEndsAt:7000};
 assert.equal(pauseGuidedStateForBackground(resting,10000),true);
 assert.equal(resting.pausedRemainingMs,0,"An expired phase should resume at zero rather than gain extra time");
 const alreadyPaused={stage:"paused",pausedRemainingMs:3000};
 assert.equal(pauseGuidedStateForBackground(alreadyPaused,10000),false);
 assert.equal(alreadyPaused.pausedRemainingMs,3000);
 const complete={stage:"complete"};
 assert.equal(pauseGuidedStateForBackground(complete,10000),false);
});

test("general backup export validates every collected store before encryption",async()=>{
 const source=await read("../src/modules/backup.js");
 assert.ok(source.includes("return validateRestoreRecords(records)"),"Export must not create a backup that its own restore validator rejects");
});


test("active workout set-entry controls fit narrow iPhone screens without horizontal overflow", async () => {
 const css=await read("../styles/app.css");
 assert.match(css, /@media\(max-width:380px\)\{\.set-entry\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(css, /\.set-entry label\{min-width:0\}/);
 assert.match(css, /\.set-entry button\{grid-column:1\/-1\}/);
});

test("every built-in and owner-program exercise resolves to a dedicated three-stage body-style guide", async () => {
 const source=await read("../src/modules/workout.js");
 const baseStart=source.indexOf("const EXERCISES = [");
 const baseEnd=source.indexOf("];",baseStart);
 const expandedStart=source.indexOf("const EXPANDED_PROGRAM_EXERCISES = [");
 const expandedEnd=source.indexOf("];",expandedStart);
 assert.ok(baseStart>=0&&baseEnd>baseStart,"The base exercise library must remain present");
 assert.ok(expandedStart>=0&&expandedEnd>expandedStart,"The expanded owner program must remain present");
 const baseIds=[...source.slice(baseStart,baseEnd).matchAll(/id:"([^"]+)"/g)].map(match=>match[1]);
 const expandedIds=[...source.slice(expandedStart,expandedEnd).matchAll(/"id":\s*"([^"]+)"/g)].map(match=>match[1]);
 const poseBlock=source.match(/const EXERCISE_POSES = \{([\s\S]*?)\n\};/)?.[1]||"";
 const poseKeys=new Set([...poseBlock.matchAll(/^\s*"([^"]+)"\s*:/gm)].map(match=>match[1]));
 const familyBlock=source.match(/const EXERCISE_POSE_FAMILY = (\{[\s\S]*?\});/)?.[1]||"";
 const families=new Map([...familyBlock.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)].map(match=>[match[1],match[2]]));
 for(const id of baseIds)assert.ok(poseKeys.has(id),"Base exercise is missing its own pose guide: "+id);
 for(const id of expandedIds){
  const resolved=poseKeys.has(id)?id:families.get(id);
  assert.ok(resolved&&poseKeys.has(resolved),"Owner-program exercise is missing a valid pose guide: "+id);
 }
 assert.ok(source.includes("guide.poses.map((pose,index)=>"),"Every exercise guide must render three stages");
 assert.ok(source.includes("exercisePoseSvg(pose,ex.id,index)"),"Every stage must use the body-style SVG renderer");
});


test("Self-Defence & Martial Arts is available as a home-grid destination with safety-first beginner content", async () => {
 const html=await read("../index.html");
 const app=await read("../src/app.js");
 const module=await read("../src/modules/self-defence.js");
 assert.match(html,/<button class="feature-tile" data-go="self-defence">[\s\S]*?Self-Defence &amp; Martial Arts[\s\S]*?<\/button>/);
 assert.match(html,/<template data-template="self-defence">[\s\S]*?id="self-defence-root"[\s\S]*?<\/template>/);
 assert.ok(app.includes('import { renderSelfDefence } from "./modules/self-defence.js"'));
 assert.ok(app.includes('if(name==="self-defence")'));
 for(const phrase of ["Awareness & prevention","Boundaries & de-escalation","Escape & getting help","Train safely","Do not practise throws, joint techniques or sparring alone"]) assert.ok(module.includes(phrase),`missing safety-first content: ${phrase}`);
});
