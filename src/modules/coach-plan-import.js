import { getAllRecords, putRecord } from "../core/database.js";

export const COACH_PLAN_FORMAT = "optimum-form-coach-plan";
export const COACH_PLAN_VERSION = 1;
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const MAX_FILE_BYTES = 1024 * 1024;
const text = (value,max) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;
const boundedInt = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
const makeId = () => globalThis.crypto?.randomUUID?.() || "coach-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,10);

export function validateCoachPlan(payload, exerciseCatalog) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.format !== COACH_PLAN_FORMAT || payload.version !== COACH_PLAN_VERSION) throw new Error("This is not a supported Optimum Form Coach Plan file.");
  if (!payload.plan || typeof payload.plan !== "object" || Array.isArray(payload.plan)) throw new Error("The plan information is missing.");
  const plan=payload.plan;
  if (!text(plan.name,80)) throw new Error("The plan needs a name of 1–80 characters.");
  if (!text(plan.goal || "General fitness",100)) throw new Error("The plan goal is too long.");
  if (!Array.isArray(plan.days) || plan.days.length !== 7) throw new Error("A weekly plan must include all seven days.");
  const known = new Map((exerciseCatalog || []).map(item => [item.id,item]));
  const seenDays = new Set();
  const normalizedDays = plan.days.map(day => {
    if (!day || !DAYS.includes(day.day) || seenDays.has(day.day)) throw new Error("Each day of the week must appear exactly once.");
    seenDays.add(day.day);
    if (!["training","active-recovery","rest"].includes(day.type)) throw new Error("A day has an unsupported activity type.");
    if (day.type !== "training") return {day:day.day,type:day.type};
    if (!Array.isArray(day.exercises) || day.exercises.length < 1 || day.exercises.length > 20) throw new Error(day.day + " must contain 1–20 exercises.");
    const exercises = day.exercises.map(item => {
      const exercise=known.get(item?.exerciseId);
      if (!exercise) throw new Error("An exercise is not in this version of the Optimum Form exercise library: " + String(item?.exerciseId || "unknown") + ".");
      const mode=item.mode === "timed" ? "timed" : "reps";
      const sets=item.sets ?? 3, reps=item.reps ?? 10, restSeconds=item.restSeconds ?? 60, durationSeconds=item.durationSeconds ?? 30;
      if (!boundedInt(sets,1,10) || !boundedInt(restSeconds,0,600) || (mode==="reps" ? !boundedInt(reps,1,100) : !boundedInt(durationSeconds,5,600))) throw new Error("Exercise settings are outside the allowed limits.");
      return {exerciseId:exercise.id,mode,sets,reps:mode==="reps"?reps:null,durationSeconds:mode==="timed"?durationSeconds:null,restSeconds,tempo:text(item.tempo,20)?item.tempo:"2-0-2"};
    });
    const minutes=day.minutes ?? 45;
    if (!boundedInt(minutes,10,240)) throw new Error("Training day duration must be between 10 and 240 minutes.");
    return {day:day.day,type:"training",title:text(day.title,80)?day.title:day.day+" Training",minutes,exercises};
  });
  if (seenDays.size !== 7) throw new Error("The weekly plan must include Monday through Sunday.");
  const weekStart=plan.weekStart || nextMonday();
  if (typeof weekStart!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || Number.isNaN(new Date(weekStart+"T12:00:00").getTime()) || new Date(weekStart+"T12:00:00").getDay()!==1) throw new Error("The plan start date must be a valid Monday in YYYY-MM-DD format.");
  return {name:plan.name.trim(),goal:(plan.goal||"General fitness").trim(),weekStart,days:normalizedDays};
}
function nextMonday() {
  const date=new Date();const day=date.getDay();date.setDate(date.getDate()+(day===1?7:(8-day)%7));
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
function dateForDay(weekStart,day) {
  const [year,month,date]=weekStart.split("-").map(Number);const value=new Date(year,month-1,date,12);value.setDate(value.getDate()+DAYS.indexOf(day));
  return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");
}
export async function readCoachPlanFile(file, exerciseCatalog) {
  if (!file || !Number.isFinite(file.size) || file.size > MAX_FILE_BYTES) throw new Error("Choose a Coach Plan JSON file smaller than 1 MB.");
  let payload;try{payload=JSON.parse(await file.text());}catch{throw new Error("The selected file is not valid JSON.");}
  return validateCoachPlan(payload,exerciseCatalog);
}
export async function saveApprovedCoachPlan(plan) {
  const stamp=new Date().toISOString(),batchId=makeId(),existing=await getAllRecords("workouts");
  const existingIds=new Set(existing.map(record=>record.id));
  const scheduleExisting=await getAllRecords("schedule");
  const scheduleIds=new Set(scheduleExisting.map(record=>record.id));
  const created=[];
  for(const day of plan.days) {
    const date=dateForDay(plan.weekStart,day.day);
    if(day.type==="training") {
      const planId=makeId();
      const exerciseSettings=Object.fromEntries(day.exercises.map(item=>[item.exerciseId,{mode:item.mode,sets:item.sets,reps:item.reps??10,durationSeconds:item.durationSeconds??30,restSeconds:item.restSeconds,tempo:item.tempo}]));
      const workout={id:planId,kind:"plan",name:plan.name+" — "+day.day,goal:plan.goal,workoutFormat:"straight",equipment:"Varies",exerciseIds:day.exercises.map(item=>item.exerciseId),exerciseSettings,timeLimitMinutes:day.minutes,createdAt:stamp,updatedAt:stamp,coachPlanBatchId:batchId,source:"chatgpt-coach-import"};
      if(existingIds.has(planId))throw new Error("A plan ID collision occurred. Nothing was imported; please try again.");
      await putRecord("workouts",workout);created.push(workout);
      const schedule={id:makeId(),kind:"activity",title:day.title,category:"workout",date,time:"",duration:day.minutes,repeat:"none",notes:"Imported Coach Plan: "+plan.name+". Review your exercise instructions and use controlled, pain-free technique.",planId,coachPlanBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp};
      if(scheduleIds.has(schedule.id))throw new Error("A schedule ID collision occurred. Please try importing again.");
      await putRecord("schedule",schedule);created.push(schedule);
    } else {
      const recovery=day.type==="active-recovery";
      const schedule={id:makeId(),kind:"activity",title:recovery?"Active Recovery":"Complete Rest Day",category:"recovery",date,time:"",duration:recovery?20:null,repeat:"none",notes:recovery?"Keep effort light: easy walking and gentle, comfortable mobility. This is not another workout.":"No scheduled training today. Prioritize rest and recovery.",coachPlanBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp};
      await putRecord("schedule",schedule);created.push(schedule);
    }
  }
  return {batchId,createdCount:created.length,weekStart:plan.weekStart};
}
export function downloadCoachPlanTemplate() {
  return {format:COACH_PLAN_FORMAT,version:COACH_PLAN_VERSION,plan:{name:"My weekly plan",goal:"General fitness",weekStart:"YYYY-MM-DD",days:DAYS.map(day=>({day,type:"rest"}))}};
}
