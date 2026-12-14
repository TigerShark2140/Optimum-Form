import { getAllRecords, getRecord, putRecord } from "../core/database.js";

const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const DAY_MINUTES = 30;
const id = () => globalThis.crypto?.randomUUID?.() || "weekly-"+Date.now()+"-"+Math.random().toString(16).slice(2);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const focusOrder = ["Upper push","Upper pull","Lower body","Core","Other"];
const workSeconds = (exercise, settings) => settings.mode === "timed" ? settings.durationSeconds : Math.max(15, settings.reps * 3);

export function estimateWeeklyPlannerExerciseMinutes(exercise, settings) {
  const sets = Math.max(1, Number(settings.sets) || 1);
  const rest = Math.max(0, Number(settings.restSeconds) || 0);
  return (sets * workSeconds(exercise, settings) + Math.max(0, sets - 1) * rest + 60) / 60;
}
export function estimateWeeklyPlannerSessionMinutes(exercises, settingsById = {}) {
  return Math.ceil(10 + exercises.reduce((total, exercise) => total + estimateWeeklyPlannerExerciseMinutes(exercise, settingsById[exercise.id] || {sets:2,reps:8,mode:"reps",durationSeconds:30,restSeconds:60}), 0));
}
const defaultSettings = (sets=2) => ({sets,mode:"reps",reps:8,durationSeconds:30,restSeconds:75,tempo:"2-0-2"});

function exerciseFocus(exercise) {
  const category = String(exercise?.category || "").toLowerCase();
  const muscles = String(exercise?.muscles || "").toLowerCase();
  if (category.includes("mobility") || category.includes("recovery") || /mobility|stretch|flexibility|gentle spinal/.test(muscles)) return "Mobility";
  if (/chest|pector|triceps|front deltoid|shoulder/.test(muscles) || category.includes("chest")) return "Upper push";
  if (/back|lat|biceps|rhomboid|grip/.test(muscles) || category.includes("back")) return "Upper pull";
  if (/quadriceps|quads|glute|hamstring|calf|calves|legs/.test(muscles) || category.includes("legs")) return "Lower body";
  if (/abdominal|abs|core|trunk|oblique/.test(muscles) || category.includes("core")) return "Core";
  if (category.includes("arms") || category.includes("shoulder")) return "Upper push";
  return "Other";
}
function latestByDate(items, field) {
  return (Array.isArray(items) ? items : []).filter(item => item?.[field] && Number.isFinite(new Date(item[field]).getTime())).sort((a,b)=>new Date(b[field])-new Date(a[field]))[0] || null;
}
export function buildWeeklyPlannerReadiness({profile={},sessions=[],checkins=[],assessments=[],now=Date.now()}={}) {
  const end=Number(now),start=end-7*86400000;
  const recent=(Array.isArray(sessions)?sessions:[]).filter(item=>item?.kind==="session"&&Number.isFinite(new Date(item.completedAt).getTime())&&new Date(item.completedAt).getTime()>=start&&new Date(item.completedAt).getTime()<=end);
  const hardSessions=recent.filter(item=>Number(item.effortRating)>=8&&Number(item.effortRating)<=10).length;
  const totalSets=recent.reduce((sum,item)=>sum+(Number(item.totalSets)||item.entries?.reduce((n,entry)=>n+(entry.sets?.length||0),0)||0),0);
  const latestCheckin=latestByDate((checkins||[]).filter(item=>item?.kind==="workout-recovery-checkin"&&(!item.dateKey||new Date(item.recordedAt||0).getTime()>=end-48*3600000)),"recordedAt");
  const latestAssessment=latestByDate(assessments,"recordedAt");
  const assessmentValues=latestAssessment?.values||{};
  const assessmentNeedsGradualStart=
    (assessmentValues.pushUps!=null&&Number(assessmentValues.pushUps)<=5)||
    (assessmentValues.squats!=null&&Number(assessmentValues.squats)<=8)||
    (assessmentValues.plankSeconds!=null&&Number(assessmentValues.plankSeconds)<=20);
  const age=Number(profile.age);
  const strength=Number(profile.strengthLevel);
  const energy=Number(profile.energyLevel);
  let load="normal";
  let reason="Your recent workout history and check-ins do not currently indicate an unusually high recovery need. Keep effort controlled and adjust if you feel unusually tired or sore.";
  if(latestCheckin?.recovery==="need-rest") {
    load="high";
    reason="Your latest recovery check-in says you need more rest, so this draft limits demanding training and includes extra recovery.";
  } else if(latestCheckin?.soreness==="high"||latestCheckin?.energy==="low") {
    load="high";
    reason="Your latest check-in reports high soreness or low energy, so this draft reduces demanding training and adds recovery time.";
  } else if(hardSessions>=3||recent.length>=5) {
    load="high";
    reason="Your last seven days show several hard or frequent sessions, so this draft reduces training frequency and adds recovery.";
  } else if(hardSessions>=2||recent.length>=4) {
    load="moderate";
    reason="Your recent training load is elevated, so this draft uses a conservative number of training days and more recovery.";
  }
  const lowBaseline=(Number.isFinite(strength)&&strength>0&&strength<=3)||(Number.isFinite(energy)&&energy>0&&energy<=3)||profile.activityLevel==="sedentary";
  if((lowBaseline||assessmentNeedsGradualStart)&&load==="normal") {
    load="moderate";
    reason=assessmentNeedsGradualStart
      ?"Your latest comfortable fitness assessment suggests starting with a manageable workload and building gradually."
      :"Your saved current performance or activity information suggests starting with a manageable workload and building gradually.";
  }
  if(Number.isFinite(age)&&age>=60&&load==="normal") {
    load="moderate";
    reason="This draft uses a more conservative training frequency and extra recovery based on your saved age and current training information.";
  }
  const baseSets=load==="high"?1:(load==="moderate"?2:(Number.isFinite(strength)&&strength>=7&&recent.length>=3?3:2));
  const goals=(Array.isArray(profile.goalTracking)?profile.goalTracking.filter(item=>!item.paused).sort((a,b)=>(Number(a.priority)||99)-(Number(b.priority)||99)).map(item=>item.name):Array.isArray(profile.goals)?profile.goals:[]);
  return {
    load,reason,recentSessions:recent.length,hardSessions,totalSets,
    latestCheckin,latestAssessment,assessmentNeedsGradualStart,baseSets,goals,
    profileSummary:{
      age:Number.isFinite(age)&&age>0?age:null,
      currentWeight:profile.weight||latestAssessment?.values?.bodyweight||null,
      goalWeight:profile.goalWeight||null,
      strengthLevel:profile.strengthLevel||null,
      targetStrengthLevel:profile.targetStrengthLevel||null,
      energyLevel:profile.energyLevel||null,
      targetEnergyLevel:profile.targetEnergyLevel||null
    }
  };
}
function chooseSpread(items,count) {
  if(count<=0)return [];
  if(count>=items.length)return [...items];
  if(count===1)return [items[Math.floor((items.length-1)/2)]];
  const indices=new Set();
  for(let i=0;i<count;i++)indices.add(Math.round(i*(items.length-1)/(count-1)));
  return [...indices].sort((a,b)=>a-b).map(index=>items[index]);
}
function spacedDayCombination(items,count) {
  let best=null,bestScore=Infinity;
  const visit=(start,chosen)=>{
    if(chosen.length===count) {
      const indexes=chosen.map(item=>DAYS.indexOf(item.day)).sort((a,b)=>a-b);
      const gaps=indexes.map((value,index)=>index===indexes.length-1?indexes[0]+7-value:indexes[index+1]-value);
      if(gaps.some(gap=>gap<2))return;
      const ideal=7/count;
      const score=gaps.reduce((sum,gap)=>sum+(gap-ideal)*(gap-ideal),0);
      if(score<bestScore){bestScore=score;best=[...chosen];}
      return;
    }
    for(let i=start;i<items.length;i++)visit(i+1,[...chosen,items[i]]);
  };
  visit(0,[]);
  return best;
}
function chooseTrainingDays(available,groupCount,readiness) {
  if(!available.length||!groupCount)return [];
  const limit=readiness.load==="normal"?3:2;
  const target=Math.min(available.length,groupCount,limit);
  for(let count=target;count>=1;count--) {
    const choice=spacedDayCombination(available,count);
    if(choice)return choice;
  }
  return [];
}
function allocateRecoveryDays(trainingDays, mobilityCount=0) {
  const training=new Set(trainingDays.map(item=>item.day));
  const active=new Set();
  for(const day of trainingDays) {
    const index=DAYS.indexOf(day.day);
    const next=DAYS[(index+1)%7];
    if(!training.has(next)&&active.size<2)active.add(next);
  }
  if(!active.size&&mobilityCount) {
    const candidate=DAYS.find(day=>!training.has(day));
    if(candidate)active.add(candidate);
  }
  if(!active.size&&trainingDays.length) {
    const candidate=DAYS.find(day=>!training.has(day));
    if(candidate)active.add(candidate);
  }
  return DAYS.map(day=>({day,type:training.has(day)?"training":active.has(day)?"active-recovery":"rest"}));
}
export function generateWeeklyWorkoutPlan({exercises,selectedExerciseIds,days,profile={},sessions=[],checkins=[],assessments=[],includeRecoveryDays=true,now=Date.now()}) {
  const byId = new Map((exercises||[]).map(exercise => [exercise.id, exercise]));
  const selected = [...new Set(selectedExerciseIds||[])].map(key => byId.get(key)).filter(Boolean);
  const availableDays = (days||[]).filter(day => day.enabled && Number(day.minutes) >= 15).map(day => ({...day,minutes:Math.max(15,Math.min(180,Number(day.minutes)||DAY_MINUTES))}));
  const readiness=buildWeeklyPlannerReadiness({profile,sessions,checkins,assessments,now});
  const groups = new Map();
  const mobility = [];
  for (const exercise of selected) {
    const focus=exerciseFocus(exercise);
    if(focus==="Mobility"){mobility.push(exercise);continue;}
    if(!groups.has(focus))groups.set(focus,[]);
    groups.get(focus).push(exercise);
  }
  const orderedGroups=[...groups.entries()].sort((a,b)=>{
    const ai=focusOrder.indexOf(a[0]),bi=focusOrder.indexOf(b[0]);
    return (ai<0?99:ai)-(bi<0?99:bi)||a[0].localeCompare(b[0]);
  });
  const trainingDays=chooseTrainingDays(availableDays,orderedGroups.length,readiness);
  const buckets=trainingDays.map(day=>({day,groups:[],exercises:[]}));
  orderedGroups.forEach((group,index)=>{if(buckets.length)buckets[index%buckets.length].groups.push(group);});
  const assignments=[],unassigned=[];
  for(const bucket of buckets) {
    const focus=bucket.groups.map(group=>group[0]).join(" + ");
    const settingsById={};
    let remaining=bucket.day.minutes-10;
    for(const [,groupExercises] of bucket.groups) {
      for(const exercise of groupExercises) {
        let settings=defaultSettings(readiness.baseSets);
        let estimate=estimateWeeklyPlannerExerciseMinutes(exercise,settings);
        while(settings.sets>1&&estimate>remaining) {
          settings={...settings,sets:settings.sets-1};
          estimate=estimateWeeklyPlannerExerciseMinutes(exercise,settings);
        }
        if(estimate<=remaining) {
          bucket.exercises.push(exercise);
          settingsById[exercise.id]=settings;
          remaining-=estimate;
        } else {
          unassigned.push({exercise,reason:"It would not fit within this day's time limit at the conservative set target. Add time or another training day, or leave it out of this week's plan."});
        }
      }
    }
    if(bucket.exercises.length) {
      const minutes=estimateWeeklyPlannerSessionMinutes(bucket.exercises,settingsById);
      assignments.push({day:bucket.day.day,minutesAvailable:bucket.day.minutes,minutes,focus,exercises:bucket.exercises,settingsById,shortened:bucket.exercises.some(exercise=>settingsById[exercise.id].sets<readiness.baseSets)});
    }
  }
  const scheduledIds=new Set(assignments.flatMap(item=>item.exercises.map(exercise=>exercise.id)));
  const mobilityNames=mobility.map(item=>item.name);
  const dayTypes=allocateRecoveryDays(assignments.map(item=>({day:item.day})),mobility.length);
  const week=dayTypes.map(item=>{
    if(!includeRecoveryDays&&item.type!=="training")return {...item,type:"not-scheduled",minutes:0,mobilityExercises:[]};
    if(item.type==="training") {
      const assignment=assignments.find(value=>value.day===item.day);
      return {...item,assignment,focus:assignment?.focus||"Training",minutes:assignment?.minutes||0};
    }
    if(item.type==="active-recovery")return {...item,minutes:20,mobilityExercises:mobilityNames};
    return {...item,minutes:0,mobilityExercises:[]};
  });
  const activeCount=week.filter(item=>item.type==="active-recovery").length;
  const restCount=week.filter(item=>item.type==="rest").length;
  const notes=[];
  if(readiness.load!=="normal")notes.push(readiness.reason);
  if(availableDays.length>trainingDays.length)notes.push(includeRecoveryDays?"Your selected days are treated as availability, not a requirement to train every available day. The remaining days are deliberately used for recovery.":"Your selected days are treated as availability, not a requirement to train every available day. Unassigned days are left unscheduled because recovery recommendations are off.");
  if(mobility.length)notes.push(includeRecoveryDays?"Selected mobility exercises are placed on active recovery days rather than added to demanding strength sessions.":"Selected mobility exercises are not scheduled because active-recovery recommendations are off.");
  if(!orderedGroups.length)notes.push(includeRecoveryDays?"No strength or resistance exercises were selected. The draft uses your selected mobility movements for active recovery and schedules complete rest days.":"No strength or resistance exercises were selected. Recovery recommendations are switched off.");
  if(!includeRecoveryDays)notes.push("Rest-day and active-recovery recommendations are off. Unassigned days will be left for you to decide and will not be added to My Schedule.");
  return {
    assignments,week,unassigned,selectedCount:selected.length,scheduledCount:assignments.reduce((sum,item)=>sum+item.exercises.length,0),
    readiness,trainingDayCount:assignments.length,activeRecoveryDays:activeCount,restDays:restCount,
    mobilityExercises:mobility,mobilityNames,notes,scheduledExerciseIds:[...scheduledIds]
  };
}
function nextMondayKey() {
  const date=new Date(),day=date.getDay();
  date.setDate(date.getDate()+(day===1?7:(8-day)%7));
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
function dateForDay(weekStart,dayName) {
  const [year,month,date]=weekStart.split("-").map(Number);
  const value=new Date(year,month-1,date,12);
  value.setDate(value.getDate()+DAYS.indexOf(dayName));
  return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");
}
function defaultDays(saved) {
  const stored=Array.isArray(saved?.days)?saved.days:[];
  return DAYS.map(day=>{
    const found=stored.find(item=>item.day===day);
    return {day,enabled:Boolean(found?.enabled),minutes:Math.max(15,Math.min(180,Number(found?.minutes)||DAY_MINUTES))};
  });
}
function exerciseGroups(exercises,selectedIds) {
  const groups=new Map();
  for(const exercise of exercises) {
    const category=exercise.category||"Other";
    if(!groups.has(category))groups.set(category,[]);
    groups.get(category).push(exercise);
  }
  return [...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([category,items])=>'<fieldset class="field-group weekly-planner-exercise-group"><legend>'+esc(category)+'</legend>'+items.map(exercise=>'<label class="check-option weekly-planner-exercise"><input type="checkbox" name="weekly-exercise" value="'+esc(exercise.id)+'" '+(selectedIds.includes(exercise.id)?"checked":"")+'><span>'+esc(exercise.name)+' <small class="muted">'+esc(exercise.muscles||"")+'</small></span></label>').join("")+'</fieldset>').join("");
}
function profileSummaryMarkup(readiness) {
  const p=readiness.profileSummary;
  const fields=[];
  if(p.age)fields.push("Age "+p.age);
  if(p.currentWeight)fields.push("Current weight "+p.currentWeight);
  if(p.goalWeight)fields.push("Goal weight "+p.goalWeight);
  if(p.strengthLevel)fields.push("Strength "+p.strengthLevel+"/10"+(p.targetStrengthLevel?" → "+p.targetStrengthLevel+"/10":""));
  if(p.energyLevel)fields.push("Energy "+p.energyLevel+"/10"+(p.targetEnergyLevel?" → "+p.targetEnergyLevel+"/10":""));
  const assessment=readiness.latestAssessment;
  const assessmentText=assessment?"Latest fitness assessment: "+new Date(assessment.recordedAt).toLocaleDateString():"No fitness assessment recorded yet";
  const workload=readiness.recentSessions+" workout(s) in the last 7 days · "+readiness.hardSessions+" hard session(s) · "+readiness.totalSets+" recorded sets";
  return '<section class="feature-panel weekly-planner-intelligence"><h4>What this plan considers</h4><p class="muted small-copy">'+(fields.length?esc(fields.join(" · ")):"No current/goal statistics saved yet. Add them in Goals for more tailored planning.")+'</p><p class="muted small-copy">'+esc(assessmentText)+' · '+esc(workload)+'</p><p class="muted small-copy">'+esc(readiness.reason)+'</p>'+(readiness.goals.length?'<p class="muted small-copy">Current priorities: '+esc(readiness.goals.join(", "))+'</p>':'')+'</section>';
}
function dayCardMarkup(day) {
  if(day.type==="not-scheduled")return '<article class="history-card weekly-planner-day-card"><div class="progression-head"><h4>'+esc(day.day)+' · No recommendation</h4><span class="pill">Your choice</span></div><p class="muted small-copy">Rest and active-recovery suggestions are switched off. Decide how you want to use this day.</p></article>';
  if(day.type==="training") {
    const item=day.assignment;
    return '<article class="history-card weekly-planner-day-card training"><div class="progression-head"><h4>'+esc(day.day)+' · Training</h4><span class="pill">'+item.minutes+' / '+item.minutesAvailable+' min</span></div><p class="muted small-copy">'+esc(item.focus)+' · '+item.exercises.length+' exercise(s)'+(item.shortened?' · sets reduced to fit':'')+'</p><ol>'+item.exercises.map(exercise=>'<li>'+esc(exercise.name)+' · '+item.settingsById[exercise.id].sets+' set(s)</li>').join("")+'</ol></article>';
  }
  if(day.type==="active-recovery") {
    const exercises=day.mobilityExercises.length?'<p class="muted small-copy">Optional selected mobility: '+esc(day.mobilityExercises.join(", "))+'</p>':"";
    return '<article class="history-card weekly-planner-day-card active-recovery"><div class="progression-head"><h4>'+esc(day.day)+' · Active recovery</h4><span class="pill">About 20 min</span></div><p class="muted small-copy">Easy walking and gentle, comfortable mobility. Keep the effort light; this is not another workout.</p>'+exercises+'</article>';
  }
  return '<article class="history-card weekly-planner-day-card rest"><div class="progression-head"><h4>'+esc(day.day)+' · Complete rest</h4><span class="pill">No workout</span></div><p class="muted small-copy">No scheduled training. Prioritize sleep, food and hydration; ordinary daily movement is fine.</p></article>';
}
export async function renderWeeklyPlanner(root,exercises) {
  const [saved,profileRecord,workoutRecords,progressRecords]=await Promise.all([
    getRecord("settings","weeklyPlannerPreferences"),getRecord("settings","profile"),getAllRecords("workouts"),getAllRecords("progress")
  ]);
  const profile=profileRecord?.value||{};
  const sessions=workoutRecords.filter(item=>item.kind==="session");
  const checkins=progressRecords.filter(item=>item.kind==="workout-recovery-checkin");
  const assessments=progressRecords.filter(item=>item.kind==="fitness-assessment");
  const selectedIds=Array.isArray(saved?.exerciseIds)?saved.exerciseIds.filter(key=>exercises.some(ex=>ex.id===key)):[];
  const days=defaultDays(saved);
  const includeRecoveryDays=saved?.recoveryDaysEnabled!==false;
  let preview=null;
  root.innerHTML='<div class="section-heading"><h3>Automatic Weekly Planner</h3><p class="muted small-copy">Build a weekly routine. Turn rest-day and active-recovery recommendations on or off below the exercise selection.</p></div>'+
    profileSummaryMarkup(buildWeeklyPlannerReadiness({profile,sessions,checkins,assessments}))+
    '<form id="weekly-planner-form" class="plan-builder"><h4>1. Choose your exercises</h4><p class="muted small-copy">Select the exercises you want considered. The planner separates strength work from mobility movements and groups strength exercises by muscle focus.</p><div class="weekly-planner-exercise-groups">'+exerciseGroups(exercises,selectedIds)+'</div><label class="check-option weekly-planner-recovery-toggle"><input type="checkbox" name="include-recovery-days" '+(includeRecoveryDays?'checked':'')+'><span><strong>Include rest-day and active-recovery recommendations</strong><small class="muted">When on, the planner suggests active recovery and complete rest for the remaining days. When off, those days are left for you to decide and are not added to My Schedule.</small></span></label>'+ 
    '<label class="check-option weekly-planner-split-toggle"><input type="checkbox" id="weekly-planner-split-mode" name="split-mode"><span><strong>Flexible split sessions</strong><small class="muted">Create a separate plan for each exercise, so you can complete one in the morning, another at lunch, and continue later. Each exercise keeps its own sets, rest and completion history.</small></span></label><h4>2. Set your available training days</h4><p class="muted small-copy">Choose days when training could fit and set a time limit. When recovery recommendations are on, remaining days become active recovery or complete rest; when off, they are left unscheduled. Training estimates include warm-up, sets, rest, transitions and cool-down.</p><div class="weekly-planner-days">'+days.map((day,index)=>'<div class="weekly-planner-day"><label class="check-option"><input type="checkbox" name="day-enabled" value="'+index+'" '+(day.enabled?"checked":"")+'><span>'+day.day+'</span></label><label>Minutes available<input type="number" name="day-minutes" min="15" max="180" step="5" value="'+day.minutes+'"></label></div>').join("")+'</div>'+
    '<div class="plan-actions"><button type="submit" class="button primary">Generate weekly routine</button></div><p class="muted small-copy" id="weekly-planner-status" role="status" aria-live="polite"></p></form><div id="weekly-planner-preview"></div>';
  const form=root.querySelector("#weekly-planner-form"),status=root.querySelector("#weekly-planner-status"),previewRoot=root.querySelector("#weekly-planner-preview");
  const readInput=()=>{
    const chosen=[...form.querySelectorAll('[name="weekly-exercise"]:checked')].map(input=>input.value);
    const enabled=[...form.querySelectorAll('[name="day-enabled"]')].map(input=>input.checked);
    const minutes=[...form.querySelectorAll('[name="day-minutes"]')].map(input=>Number(input.value));
    return {exerciseIds:chosen,days:DAYS.map((day,index)=>({day,enabled:enabled[index],minutes:minutes[index]})),recoveryDaysEnabled:form.querySelector('[name="include-recovery-days"]').checked};
  };
  const savePreferences=async value=>putRecord("settings",{id:"weeklyPlannerPreferences",value,exerciseIds:value.exerciseIds,days:value.days,recoveryDaysEnabled:value.recoveryDaysEnabled,updatedAt:new Date().toISOString()});
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const value=readInput();
    if(!value.exerciseIds.length){status.textContent="Choose at least one exercise before generating your routine.";return;}
    if(!value.days.some(day=>day.enabled)){status.textContent="Choose at least one available training day.";return;}
    if(value.days.some(day=>day.enabled&&(!Number.isFinite(day.minutes)||day.minutes<15||day.minutes>180))){status.textContent="Available time must be between 15 and 180 minutes.";return;}
    await savePreferences(value);
    const latestWorkoutRecords=await getAllRecords("workouts");
    const latestProgressRecords=await getAllRecords("progress");
    preview=generateWeeklyWorkoutPlan({
      exercises,selectedExerciseIds:value.exerciseIds,days:value.days,profile,
      sessions:latestWorkoutRecords.filter(item=>item.kind==="session"),
      checkins:latestProgressRecords.filter(item=>item.kind==="workout-recovery-checkin"),
      assessments:latestProgressRecords.filter(item=>item.kind==="fitness-assessment"),
      includeRecoveryDays:value.recoveryDaysEnabled
    });
    preview.splitMode=form.querySelector("#weekly-planner-split-mode").checked;
    const cards=preview.week.map(dayCardMarkup).join("");
    const unassigned=preview.unassigned.length?'<section class="feature-panel"><h4>Not included in this draft</h4><p class="muted small-copy">These selected exercises could not be fitted into the available days and time. Add another available day, increase a time limit, or leave them out of this week&#39;s routine.</p><ul>'+preview.unassigned.map(item=>'<li>'+esc(item.exercise.name)+' — '+esc(item.reason)+'</li>').join("")+'</ul></section>':"";
    const splitCards=preview.splitMode?'<div class="weekly-planner-split-list">'+preview.assignments.flatMap(item=>item.exercises.map((exercise,index)=>'<article class="history-card weekly-planner-preview-card"><div class="progression-head"><h4>'+esc(item.day)+' · '+esc(exercise.name)+'</h4><span class="pill">'+Math.ceil(estimateWeeklyPlannerExerciseMinutes(exercise,item.settingsById[exercise.id])+10)+' min</span></div><p class="muted small-copy">'+esc(exerciseFocus(exercise))+' · '+item.settingsById[exercise.id].sets+' set(s), '+item.settingsById[exercise.id].reps+' reps each · '+item.settingsById[exercise.id].restSeconds+' sec rest</p><label>When would you like to do this exercise?<select class="weekly-planner-exercise-slot" data-exercise-id="'+esc(exercise.id)+'"><option value="07:00" '+((index%4)===0?"selected":"")+'>Morning</option><option value="12:00" '+((index%4)===1?"selected":"")+'>Lunch</option><option value="15:30" '+((index%4)===2?"selected":"")+'>Afternoon</option><option value="19:00" '+((index%4)===3?"selected":"")+'>Evening</option></select></label></article>')).join("")+'</div>':"";
    previewRoot.innerHTML='<section class="feature-panel weekly-planner-results"><h3>Your suggested week</h3><div class="weekly-planner-summary"><span><strong>'+preview.trainingDayCount+'</strong> training days</span><span><strong>'+preview.activeRecoveryDays+'</strong> active recovery</span><span><strong>'+preview.restDays+'</strong> complete rest</span></div>'+cards+unassigned+(preview.splitMode?'<h4>Flexible session times</h4>'+splitCards:"")+'<p class="muted small-copy">'+preview.scheduledCount+' of '+preview.selectedCount+' selected exercises fitted into the training sessions. '+esc(preview.readiness.reason)+'</p><button type="button" class="button primary" id="weekly-planner-approve">'+(preview.activeRecoveryDays+preview.restDays?'Save plans and add the full week to My Schedule':'Save training days to My Schedule')+'</button><p class="muted small-copy">Nothing is added to My Schedule until you approve. Existing schedule activities and workout history are preserved.</p></section>';
    status.textContent="Your weekly draft is ready. Review all seven days before saving.";
  });
  previewRoot.addEventListener("click",async event=>{
    if(!event.target.closest("#weekly-planner-approve")||!preview)return;
    const button=event.target.closest("#weekly-planner-approve");
    button.disabled=true;
    try {
      const stamp=new Date().toISOString(),weekStart=nextMondayKey(),batchId=id(),scheduleRecords=[];
      for(const day of preview.week) {
        const date=dateForDay(weekStart,day.day);
        if(day.type==="training"&&day.assignment) {
          const assignment=day.assignment;
          if(preview.splitMode) {
            for(const exercise of assignment.exercises) {
              const settings=assignment.settingsById[exercise.id],planId=id();
              const planName=assignment.day+" "+exercise.name+" (Individual Session)";
              const duration=Math.ceil(estimateWeeklyPlannerExerciseMinutes(exercise,settings)+10);
              const plan={id:planId,kind:"plan",name:planName,goal:"General fitness",workoutFormat:"straight",equipment:"Varies",exerciseIds:[exercise.id],exerciseSettings:{[exercise.id]:settings},timeLimitMinutes:duration,createdAt:stamp,updatedAt:stamp,weeklyPlannerBatchId:batchId,individualExerciseSession:true};
              await putRecord("workouts",plan);
              const selectedTime=previewRoot.querySelector('[data-exercise-id="'+CSS.escape(exercise.id)+'"]')?.value||"07:00";
              scheduleRecords.push({id:id(),kind:"activity",title:assignment.day+" · "+exercise.name,category:"workout",date,time:selectedTime,duration,repeat:"weekly",notes:"Individual exercise session generated by Automatic Weekly Planner. Complete all prescribed sets for this exercise. Saved workout plan: "+planName,planId,exerciseId:exercise.id,exerciseId:exercise.id,weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
            }
          } else {
            const planId=id(),planName=assignment.day+" "+assignment.focus+" (Weekly Planner)";
            const plan={id:planId,kind:"plan",name:planName,goal:preview.readiness.goals[0]||"General fitness",workoutFormat:"straight",equipment:"Varies",exerciseIds:assignment.exercises.map(ex=>ex.id),exerciseSettings:assignment.settingsById,timeLimitMinutes:assignment.minutes,createdAt:stamp,updatedAt:stamp,weeklyPlannerBatchId:batchId};
            await putRecord("workouts",plan);
            scheduleRecords.push({id:id(),kind:"activity",title:assignment.day+" · "+assignment.focus,category:"workout",date,time:"",duration:assignment.minutes,repeat:"weekly",notes:"Generated by Automatic Weekly Planner. Follow the prescribed sets and keep every movement controlled and pain-free. Saved workout plan: "+planName,planId,weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
          }
        } else if(day.type==="active-recovery") {
          const mobilityNote=day.mobilityExercises.length?" Optional selected mobility: "+day.mobilityExercises.join(", ")+".":"";
          scheduleRecords.push({id:id(),kind:"activity",title:"Active Recovery",category:"recovery",date,time:"",duration:20,repeat:"weekly",notes:"Keep this easy: relaxed walking and gentle, comfortable mobility. Do not turn this into another demanding workout."+mobilityNote,weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
        } else if(day.type==="rest") {
          scheduleRecords.push({id:id(),kind:"activity",title:"Complete Rest Day",category:"recovery",date,time:"",duration:null,repeat:"weekly",notes:"No scheduled training today. Prioritize sleep, adequate food and hydration. Normal everyday movement is fine; no workout is required.",weeklyPlannerBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp});
        }
      }
      for(const activity of scheduleRecords)await putRecord("schedule",activity);
      status.textContent="Your weekly program was saved to My Schedule starting "+weekStart+". "+(preview.activeRecoveryDays+preview.restDays?"Training, active recovery and complete rest days were added.":"Only training days were added; other days were left unscheduled.")+" Existing activities and workout history were left unchanged.";
      button.textContent="Full week added to My Schedule";
      button.disabled=true;
    } catch(error) {
      button.disabled=false;
      status.textContent="The routine could not be fully saved. Check My Schedule and your saved plans before trying again.";
      console.error("Weekly planner save:",error);
    }
  });
}
