import { getAllRecords, getRecord, putRecord } from "../core/database.js";

const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const DAY_MINUTES = 30;
const id = () => globalThis.crypto?.randomUUID?.() || "weekly-"+Date.now()+"-"+Math.random().toString(16).slice(2);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const categoryOrder = ["Chest Development","Back Development","Legs & Glutes","Abs & Core","Arms & Shoulders","Calisthenics","Gym Equipment","Mobility & Recovery"];
const exerciseFocus = exercise => exercise.category || "Other";
const workSeconds = (exercise, settings) => settings.mode === "timed" ? settings.durationSeconds : Math.max(15, settings.reps * 3);
export function estimateWeeklyPlannerExerciseMinutes(exercise, settings) {
  const sets = Math.max(1, Number(settings.sets) || 1);
  const rest = Math.max(0, Number(settings.restSeconds) || 0);
  return (sets * workSeconds(exercise, settings) + Math.max(0, sets - 1) * rest + 60) / 60;
}
export function estimateWeeklyPlannerSessionMinutes(exercises, settingsById = {}) {
  return Math.ceil(10 + exercises.reduce((total, exercise) => total + estimateWeeklyPlannerExerciseMinutes(exercise, settingsById[exercise.id] || {sets:3,reps:10,mode:"reps",durationSeconds:30,restSeconds:60}), 0));
}
const defaultSettings = () => ({sets:3,mode:"reps",reps:10,durationSeconds:30,restSeconds:60,tempo:"2-0-2"});
export function generateWeeklyWorkoutPlan({exercises, selectedExerciseIds, days}) {
  const byId = new Map(exercises.map(exercise => [exercise.id, exercise]));
  const selected = [...new Set(selectedExerciseIds)].map(key => byId.get(key)).filter(Boolean);
  const availableDays = days.filter(day => day.enabled && Number(day.minutes) >= 15).map(day => ({...day, minutes:Math.max(15,Math.min(180,Number(day.minutes)||DAY_MINUTES))}));
  const grouped = new Map();
  for (const exercise of selected) {
    const focus = exerciseFocus(exercise);
    if (!grouped.has(focus)) grouped.set(focus, []);
    grouped.get(focus).push(exercise);
  }
  const groups = [...grouped.entries()].sort((a,b) => {
    const ai=categoryOrder.indexOf(a[0]),bi=categoryOrder.indexOf(b[0]);
    return (ai<0?99:ai)-(bi<0?99:bi) || a[0].localeCompare(b[0]);
  });
  const assignments = [];
  const unassigned = [];
  const count = Math.min(groups.length, availableDays.length);
  for (let index=0; index<count; index++) {
    const [focus, groupExercises] = groups[index];
    const day = availableDays[index];
    const chosen = [];
    const settingsById = {};
    let remaining = day.minutes - 10;
    for (const exercise of groupExercises) {
      let settings = defaultSettings();
      let estimate = estimateWeeklyPlannerExerciseMinutes(exercise, settings);
      while (settings.sets > 1 && estimate > remaining) {
        settings = {...settings,sets:settings.sets-1};
        estimate = estimateWeeklyPlannerExerciseMinutes(exercise, settings);
      }
      if (estimate <= remaining) {
        chosen.push(exercise);
        settingsById[exercise.id] = settings;
        remaining -= estimate;
      } else {
        unassigned.push({exercise,reason:"It would not fit within this day's time limit, even with one set."});
      }
    }
    if (chosen.length) {
      const minutes = estimateWeeklyPlannerSessionMinutes(chosen,settingsById);
      assignments.push({day:day.day,minutesAvailable:day.minutes,minutes,focus,exercises:chosen,settingsById,shortened:chosen.some(exercise=>settingsById[exercise.id].sets<3)});
    }
  }
  for (const [focus, groupExercises] of groups.slice(count)) {
    for (const exercise of groupExercises) unassigned.push({exercise,reason:"No additional training day was available for this muscle-group focus."});
  }
  return {assignments,unassigned,selectedCount:selected.length,scheduledCount:assignments.reduce((sum,item)=>sum+item.exercises.length,0)};
}
function nextMondayKey() {
  const date = new Date();
  const day = date.getDay();
  date.setDate(date.getDate() + (day===1?7:(8-day)%7));
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
function defaultDays(saved) {
  const stored = Array.isArray(saved?.days) ? saved.days : [];
  return DAYS.map((day,index) => {
    const found=stored.find(item=>item.day===day);
    return {day,enabled:Boolean(found?.enabled),minutes:Math.max(15,Math.min(180,Number(found?.minutes)||DAY_MINUTES))};
  });
}
function exerciseGroups(exercises, selectedIds) {
  const groups = new Map();
  for (const exercise of exercises) {
    const category = exerciseFocus(exercise);
    if (!groups.has(category)) groups.set(category,[]);
    groups.get(category).push(exercise);
  }
  return [...groups.entries()].sort((a,b)=>{
    const ai=categoryOrder.indexOf(a[0]),bi=categoryOrder.indexOf(b[0]);
    return (ai<0?99:ai)-(bi<0?99:bi) || a[0].localeCompare(b[0]);
  }).map(([category,items])=>'<fieldset class="field-group weekly-planner-exercise-group"><legend>'+esc(category)+'</legend>'+items.map(exercise=>'<label class="check-option weekly-planner-exercise"><input type="checkbox" name="weekly-exercise" value="'+esc(exercise.id)+'" '+(selectedIds.includes(exercise.id)?"checked":"")+'><span>'+esc(exercise.name)+' <small class="muted">'+esc(exercise.muscles||"")+'</small></span></label>').join("")+'</fieldset>').join("");
}
export async function renderWeeklyPlanner(root, exercises) {
  const saved=await getRecord("settings","weeklyPlannerPreferences");
  const selectedIds=Array.isArray(saved?.exerciseIds)?saved.exerciseIds.filter(key=>exercises.some(ex=>ex.id===key)):[];
  const days=defaultDays(saved);
  let preview=null;
  root.innerHTML='<div class="section-heading"><h3>Automatic Weekly Planner</h3><p class="muted small-copy">Choose the exercises you want to include, select your available training days and set a time limit for each day. Optimum Form will organize a suggested weekly split.</p></div>'+
    '<form id="weekly-planner-form" class="plan-builder"><h4>1. Choose your exercises</h4><p class="muted small-copy">Select the movements you want in your routine. The planner groups them by the muscle focus already listed in the Exercise Library.</p><div class="weekly-planner-exercise-groups">'+exerciseGroups(exercises,selectedIds)+'</div>'+
    '<label class="check-option weekly-planner-split-toggle"><input type="checkbox" id="weekly-planner-split-mode" name="split-mode"><span><strong>Flexible split sessions</strong><small class="muted">Create a separate plan for each exercise, so you can complete one in the morning, another at lunch, and continue later. Each exercise keeps its own sets, rest and completion history.</small></span></label><h4>2. Set your available days</h4><p class="muted small-copy">Only checked days will be used. Each time limit includes a 5-minute warm-up, working sets, rest, exercise transitions and a 5-minute cool-down.</p><div class="weekly-planner-days">'+days.map((day,index)=>'<div class="weekly-planner-day"><label class="check-option"><input type="checkbox" name="day-enabled" value="'+index+'" '+(day.enabled?"checked":"")+'><span>'+day.day+'</span></label><label>Minutes available<input type="number" name="day-minutes" min="15" max="180" step="5" value="'+day.minutes+'"></label></div>').join("")+'</div>'+
    '<div class="plan-actions"><button type="submit" class="button primary">Generate weekly routine</button></div><p class="muted small-copy" id="weekly-planner-status" role="status" aria-live="polite"></p></form><div id="weekly-planner-preview"></div>';
  const form=root.querySelector("#weekly-planner-form");
  const status=root.querySelector("#weekly-planner-status");
  const previewRoot=root.querySelector("#weekly-planner-preview");
  const readInput=()=>{
    const chosen=[...form.querySelectorAll('[name="weekly-exercise"]:checked')].map(input=>input.value);
    const enabled=[...form.querySelectorAll('[name="day-enabled"]')].map(input=>input.checked);
    const minutes=[...form.querySelectorAll('[name="day-minutes"]')].map(input=>Number(input.value));
    return {exerciseIds:chosen,days:DAYS.map((day,index)=>({day,enabled:enabled[index],minutes:minutes[index]}))};
  };
  const savePreferences=async value=>putRecord("settings",{id:"weeklyPlannerPreferences",value,exerciseIds:value.exerciseIds,days:value.days,updatedAt:new Date().toISOString()});
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const value=readInput();
    if(!value.exerciseIds.length){status.textContent="Choose at least one exercise before generating your routine.";return;}
    if(!value.days.some(day=>day.enabled)){status.textContent="Choose at least one available training day.";return;}
    if(value.days.some(day=>day.enabled&&(!Number.isFinite(day.minutes)||day.minutes<15||day.minutes>180))){status.textContent="Available time must be between 15 and 180 minutes.";return;}
    await savePreferences(value);
    preview=generateWeeklyWorkoutPlan({exercises,selectedExerciseIds:value.exerciseIds,days:value.days});
    const cards=preview.assignments.map(item=>'<article class="history-card weekly-planner-preview-card"><div class="progression-head"><h4>'+esc(item.day)+' · '+esc(item.focus)+'</h4><span class="pill">'+item.minutes+' / '+item.minutesAvailable+' min</span></div><p class="muted small-copy">'+item.exercises.length+' exercises'+(item.shortened?' · reduced sets to fit your time':'')+'</p><ol>'+item.exercises.map(exercise=>'<li>'+esc(exercise.name)+' · '+item.settingsById[exercise.id].sets+' set(s)</li>').join("")+'</ol></article>').join("");
    const unassigned=preview.unassigned.length?'<section class="feature-panel"><h4>Not included in this draft</h4><p class="muted small-copy">These selected exercises could not be fitted into the available days and time. Add another training day, increase a time limit, or deselect exercises and generate again.</p><ul>'+preview.unassigned.map(item=>'<li>'+esc(item.exercise.name)+' — '+esc(item.reason)+'</li>').join("")+'</ul></section>':'';
    preview.splitMode=form.querySelector("#weekly-planner-split-mode").checked;
    const splitCards=preview.splitMode?'<div class="weekly-planner-split-list">'+preview.assignments.flatMap(item=>item.exercises.map((exercise,index)=>'<article class="history-card weekly-planner-preview-card"><div class="progression-head"><h4>'+esc(item.day)+' · '+esc(exercise.name)+'</h4><span class="pill">'+Math.ceil(estimateWeeklyPlannerExerciseMinutes(exercise,item.settingsById[exercise.id])+10)+' min</span></div><p class="muted small-copy">'+item.focus+' · '+item.settingsById[exercise.id].sets+' set(s), '+(item.settingsById[exercise.id].mode==="timed"?item.settingsById[exercise.id].durationSeconds+' sec':item.settingsById[exercise.id].reps+' reps')+' each · '+item.settingsById[exercise.id].restSeconds+' sec rest</p><label>When would you like to do this exercise?<select class="weekly-planner-exercise-slot" data-exercise-id="'+esc(exercise.id)+'"><option value="07:00" '+((index%4)===0?'selected':'')+'>Morning</option><option value="12:00" '+((index%4)===1?'selected':'')+'>Lunch</option><option value="15:30" '+((index%4)===2?'selected':'')+'>Afternoon</option><option value="19:00" '+((index%4)===3?'selected':'')+'>Evening</option></select></label></article>')).join("")+'</div>':cards;
    previewRoot.innerHTML='<section class="feature-panel weekly-planner-results"><h3>Your suggested week</h3><p class="muted small-copy">'+preview.scheduledCount+' of '+preview.selectedCount+' selected exercises fitted. '+(preview.splitMode?'Each exercise will be saved as its own short workout, with a separate calendar reminder and completion record. You can choose a different time of day for each exercise.':'Review the days and durations before adding this routine to My Schedule.')+'</p>'+splitCards+unassigned+(preview.assignments.length?'<button type="button" class="button primary" id="weekly-planner-approve">Save plans and add to My Schedule</button>':'')+'<p class="muted small-copy">Nothing is added to My Schedule until you approve the draft.</p></section>';
    status.textContent="Your draft has been saved on this device. Review the suggested week below.";
  });
  previewRoot.addEventListener("click",async event=>{
    if(!event.target.closest("#weekly-planner-approve")||!preview)return;
    const button=event.target.closest("#weekly-planner-approve");
    button.disabled=true;
    try {
      const stamp=new Date().toISOString();
      const weekStart=nextMondayKey();
      const batchId=id();
      const scheduleRecords=[];
      for(const assignment of preview.assignments) {
        if(preview.splitMode) {
          for(const exercise of assignment.exercises) {
            const settings=assignment.settingsById[exercise.id];
            const planId=id();
            const planName=assignment.day+" "+exercise.name+" (Individual Session)";
            const duration=Math.ceil(estimateWeeklyPlannerExerciseMinutes(exercise,settings)+10);
            const plan={id:planId,kind:"plan",name:planName,goal:"General fitness",workoutFormat:"straight",equipment:"Varies",exerciseIds:[exercise.id],exerciseSettings:{[exercise.id]:settings},timeLimitMinutes:duration,createdAt:stamp,updatedAt:stamp,weeklyPlannerBatchId:batchId,individualExerciseSession:true};
            await putRecord("workouts",plan);
            const activityId=id();
            const selectedTime=previewRoot.querySelector('[data-exercise-id="'+CSS.escape(exercise.id)+'"]')?.value||"07:00";
            scheduleRecords.push({id:activityId,kind:"activity",title:assignment.day+" · "+exercise.name,category:"workout",date:weekStart,time:selectedTime,duration,repeat:"weekly",notes:"Individual exercise session generated by Automatic Weekly Planner. Complete all prescribed sets for this exercise. Saved workout plan: "+planName,planId,exerciseId:exercise.id,weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
          }
        } else {
          const planId=id();
          const plan={id:planId,kind:"plan",name:assignment.day+" "+assignment.focus+" (Weekly Planner)",goal:"General fitness",workoutFormat:"straight",equipment:"Varies",exerciseIds:assignment.exercises.map(ex=>ex.id),exerciseSettings:assignment.settingsById,timeLimitMinutes:assignment.minutes,createdAt:stamp,updatedAt:stamp,weeklyPlannerBatchId:batchId};
          await putRecord("workouts",plan);
          const activityId=id();
          scheduleRecords.push({id:activityId,kind:"activity",title:assignment.day+" · "+assignment.focus,category:"workout",date:weekStart,time:"",duration:assignment.minutes,repeat:"weekly",notes:"Generated by Automatic Weekly Planner. Saved workout plan: "+plan.name,planId,weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
        }
      }
      for(const activity of scheduleRecords) await putRecord("schedule",activity);
      status.textContent=(preview.splitMode?"Your individual exercise plans and separate reminders":"Your weekly workout plans")+" were saved and added to My Schedule, starting "+weekStart+". Existing activities and workout history were left unchanged.";
      button.textContent="Added to My Schedule";
      previewRoot.querySelectorAll("#weekly-planner-approve").forEach(node=>node.remove());
    } catch(error) {
      button.disabled=false;
      status.textContent="The routine could not be fully saved. Please try again; check My Schedule and your saved plans before repeating the action.";
      console.error("Weekly planner save:",error);
    }
  });
}
