import { getAllRecords, getRecord, putRecord, deleteRecord, putRecords } from "../core/database.js";
import { buildWorkoutRecoveryInsights } from "./workout.js";

const CATEGORIES = [
  ["work","Work"],["workout","Workout"],["recovery","Recovery"],
  ["kegel","Kegel"],["edging","Edging"],["nutrition","Nutrition"],["personal","Personal"]
];
let weekOffset = 0;
let notice = "";
let editingId = null;
let editingDate = null;
let editingMode = 'series';
let pendingDeleteId = null;
let calendarMode = 'week';
let monthOffset = 0;

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
const fromDate = value => { const [y,m,d]=value.split("-").map(Number); return new Date(y,m-1,d,12); };
const calendarDayNumber=value=>{const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));if(!match)throw new Error("A valid calendar date is required.");const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]),stamp=Date.UTC(year,month-1,day),date=new Date(stamp);if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)throw new Error("A valid calendar date is required.");return stamp/86400000;};
export const calendarWeeksBetween=(startDate,endDate)=>Math.floor((calendarDayNumber(endDate)-calendarDayNumber(startDate))/7);
const shiftDate = (date,days) => { const next=new Date(date);next.setDate(next.getDate()+days);return next; };
const startOfWeek = date => { const day=date.getDay();return shiftDate(new Date(date.getFullYear(),date.getMonth(),date.getDate(),12),-((day+6)%7)); };
const categoryName = key => CATEGORIES.find(x=>x[0]===key)?.[1] || "Personal";
const dateLabel = date => date.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"});
export const occurrence = (item,date) => {
  const day=localDate(date);
  if(day<item.date) return false;
  if(day===item.date) return true;
  const anchor=fromDate(item.date),candidate=fromDate(day);
  if(item.repeat==="daily") return true;
  if(item.repeat==="weekdays") return candidate.getDay()>=1&&candidate.getDay()<=5;
  if(item.repeat==="monthly") return candidate.getDate()===anchor.getDate();
  if(!["weekly","biweekly"].includes(item.repeat)) return false;
  const elapsedDays=Math.round((candidate-anchor)/86400000);
  const intervalWeeks=item.repeat==="biweekly"?2:1;
  return elapsedDays%7===0 && Math.floor(elapsedDays/7)%intervalWeeks===0;
};
const completed = (item,date) => (item.completedDates||[]).includes(localDate(date));
const skipped = (item,date) => (item.skippedDates||[]).includes(localDate(date));
const hasMatchingOccurrence = (records, candidate, date) => records.some(existing => {
  if(existing.kind!=="activity" || !occurrence(existing,date)) return false;
  const effective={...existing,...(existing.occurrenceOverrides?.[localDate(date)]||{})};
  return effective.title===candidate.title &&
    effective.category===candidate.category &&
    (effective.time||"")===(candidate.time||"") &&
    Number(effective.duration||0)===Number(candidate.duration||0);
});
export const buildTrainingStatusGuidance = (record=null) => {
 const status=["paused","gradual"].includes(record?.status)?record.status:"active";
 if(status==="paused") return {status,title:"Sick / Away mode is on",message:"Training is paused while you recover or are away. Your saved plans and scheduled activities are preserved.",actions:["resume","gradual"]};
 if(status==="gradual") return {status,title:"Gradual return is active",message:"Ease back in at a comfortable effort, allow extra recovery, and stop if symptoms or pain return. Your workout plans have not been changed.",actions:["resume"]};
 return {status,title:"Training is active",message:"Your normal training schedule is available. You can pause it whenever illness or time away calls for a break.",actions:["pause"]};
};
export const buildGradualReturnSettings = (record=null) => ({
 sessionsPerWeek:[1,2,3,4,5,6,7].includes(Number(record?.gradualSessionsPerWeek))?Number(record.gradualSessionsPerWeek):2,
 reviewDays:[7,14,21].includes(Number(record?.gradualReviewDays))?Number(record.gradualReviewDays):7,
 nextReviewDate:record?.gradualNextReviewDate||null
});
const TRAINING_TARGET_TYPES = [
 {key:"workout",label:"Workout Centre",records:"workouts"},
 {key:"kegel",label:"Kegel",records:"kegel"},
 {key:"personal",label:"Personal Training",records:"personal"}
];
export function buildScheduledWorkoutRoutine(activities=[],workoutRecords=[],dateKey=localDate(new Date())) {
 const plans=new Map((workoutRecords||[]).filter(item=>item?.kind==="plan").map(plan=>[plan.id,plan]));
 const eligible=(activities||[]).filter(item=>item?.kind==="activity"&&item.category==="workout"&&item.planId&&!(item.skippedDates||[]).includes(dateKey)&&!(item.completedDates||[]).includes(dateKey));
 const entries=[];
 const scheduleActivityIds=[];
 for(const activity of eligible){
  const plan=plans.get(activity.planId);
  if(!plan||!Array.isArray(plan.exerciseIds))continue;
  for(const exerciseId of plan.exerciseIds){
   entries.push({exerciseId,settings:{sets:3,reps:10,restSeconds:60,tempo:"2-0-2",...(plan.exerciseSettings?.[exerciseId]||{})},sourcePlanId:plan.id});
  }
  if(plan.exerciseIds.length)scheduleActivityIds.push(activity.id);
 }
 if(!entries.length)return null;
 return {id:"daily-routine-"+dateKey,name:"Today's Scheduled Routine",goal:"Scheduled daily routine",workoutFormat:"straight",entries,scheduleActivityIds,scheduledDate:dateKey};
}

export function normalizeDailyTrainingTargets(value={}) {
 const result={};
 for(let day=0;day<7;day++) {
  const saved=value?.[day]||{};
  result[day]={workout:Math.max(0,Math.min(5,Math.floor(Number(saved.workout)||0))),kegel:Math.max(0,Math.min(5,Math.floor(Number(saved.kegel)||0))),personal:Math.max(0,Math.min(5,Math.floor(Number(saved.personal)||0)))};
 }
 return result;
}
const completedOnDate=(record,dateKey)=>Boolean(record?.completedAt&&localDate(new Date(record.completedAt))===dateKey);
export function buildDailyTrainingTargetSummary(date,targets={},workouts=[],kegel=[],personal=[]) {
 const key=localDate(date),dayTargets=normalizeDailyTrainingTargets(targets)[date.getDay()];
 const sources={workout:(workouts||[]).filter(item=>item?.kind==="session"&&completedOnDate(item,key)),kegel:(kegel||[]).filter(item=>item?.kind==="session"&&completedOnDate(item,key)),personal:(personal||[]).filter(item=>["session","challenge-attempt","relaxation"].includes(item?.kind)&&completedOnDate(item,key))};
 return TRAINING_TARGET_TYPES.filter(type=>dayTargets[type.key]>0).map(type=>({key:type.key,label:type.label,target:dayTargets[type.key],completed:sources[type.key].length,remaining:Math.max(0,dayTargets[type.key]-sources[type.key].length)}));
}

export const recoveryScheduleSuggestion = (insights,dateKey,activities=[],choice="suggested") => {
 const recommendation=insights?.recommendation||"planned";
 const validChoice=["planned","light","rest"].includes(choice)?choice:"suggested";
 const effectiveChoice=validChoice==="suggested"?recommendation:validChoice;
 const title=effectiveChoice==="rest"?"Recovery day":effectiveChoice==="light"?"Gentle recovery and mobility":"";
 const duplicate=Boolean(title&&(activities||[]).some(item=>item?.kind==="activity"&&item.date===dateKey&&item.category==="recovery"&&item.title===title));
 return {recommendation,choice:validChoice,effectiveChoice,title,canAdd:Boolean(title)&&!duplicate,dateKey,duration:20,category:"recovery",repeat:"none",reason:insights?.reason||""};
};
export const findConflicts = items => {
  const timed=items.filter(item=>item.time&&Number(item.duration)>0).map(item=>{
    const [hours,minutes]=item.time.split(":").map(Number);
    const start=hours*60+minutes+Number(item.dayOffset||0)*1440;
    return {...item,start,end:start+Number(item.duration)};
  }).sort((a,b)=>a.start-b.start);
  const conflicts=[];
  for(let i=0;i<timed.length;i++) for(let j=i+1;j<timed.length;j++) {
    if(timed[j].start>=timed[i].end) break;
    conflicts.push([timed[i],timed[j]]);
  }
  return conflicts;
};
const id = () => crypto.randomUUID ? crypto.randomUUID() : "schedule-"+Date.now()+"-"+Math.random().toString(16).slice(2);

function activityForm(item=null, occurrenceDate=null) {
  const value=item||{};
  const dateOnly=Boolean(occurrenceDate);
  return '<form id="'+(dateOnly?'schedule-occurrence-edit-form':item?'schedule-edit-form':'schedule-add-form')+'" class="schedule-form schedule-edit-form" data-form-id="'+esc(value.id||"")+'" '+(dateOnly?'data-occurrence-date="'+esc(occurrenceDate)+'"':'')+'><h3>'+(dateOnly?'Edit this date only':item?"Edit activity":"Add an activity")+'</h3>'+
  (dateOnly?'<p class="muted small-copy">Only this occurrence will change. Other dates in the recurring series stay the same.</p>':item&&item.repeat!=="none"?'<p class="muted small-copy">Changes apply to this recurring activity and its future occurrences. Completion history is preserved.</p>':'')+
  '<div class="schedule-form-grid"><label>Activity name<input name="title" maxlength="70" required value="'+esc(value.title)+'" placeholder="e.g. Upper body workout"></label>'+
  '<label>Category<select name="category">'+CATEGORIES.map(([key,label])=>'<option value="'+key+'" '+(value.category===key?'selected':'')+'>'+label+'</option>').join("")+'</select></label>'+
  (dateOnly?'':'<label>Date<input name="date" type="date" required value="'+esc(value.date||localDate(new Date()))+'"></label>')+
  '<label>Start time (optional)<input name="time" type="time" value="'+esc(value.time)+'"></label>'+
  '<label>Duration in minutes (optional)<input name="duration" type="number" min="1" max="1440" value="'+esc(value.duration||"")+'" placeholder="e.g. 45"></label>'+
  (dateOnly?'':'<label>Repeat<select name="repeat"><option value="none" '+(!["daily","weekdays","weekly","biweekly","monthly"].includes(value.repeat)?'selected':'')+'>Does not repeat</option><option value="daily" '+(value.repeat==="daily"?'selected':'')+'>Every day</option><option value="weekdays" '+(value.repeat==="weekdays"?'selected':'')+'>Weekdays (Monday–Friday)</option><option value="weekly" '+(value.repeat==="weekly"?'selected':'')+'>Every week</option><option value="biweekly" '+(value.repeat==="biweekly"?'selected':'')+'>Every 2 weeks</option><option value="monthly" '+(value.repeat==="monthly"?'selected':'')+'>Every month (same date)</option></select></label>')+'</div>'+
  '<label>Notes (optional)<textarea name="notes" rows="2" maxlength="300" placeholder="Optional details">'+esc(value.notes)+'</textarea></label>'+
  '<label class="schedule-physical-opt-in"><input type="checkbox" name="countsAsPhysicalActivity" '+(value.countsAsPhysicalActivity?'checked':'')+'> Include completed time in My Progress physical-activity totals (optional)</label>'+
  '<label class="schedule-physical-opt-in"><input type="checkbox" name="reminderEnabled" '+(value.reminderEnabled?'checked':'')+'> Show an in-app reminder at the scheduled start time (requires a start time)</label>'+
  '<div class="plan-actions"><button class="button primary" type="submit">'+(item?"Save changes":"Save activity")+'</button>'+(item?'<button class="button secondary" type="button" data-cancel-edit>Cancel</button>':'')+'</div></form>';
}

export async function renderSchedule(root, options = {}) {
  if (options.resetView) {
    weekOffset = 0;
    calendarMode = "today";
    monthOffset = 0;
    editingId = null;
    editingDate = null;
    editingMode = "series";
    pendingDeleteId = null;
  }
  const onOpenTraining=options.onOpenTraining||root.__onOpenTraining||(()=>{});
  const allRecords=await getAllRecords("schedule");
  const [workoutRecords,progressRecords,kegelRecords,personalRecords,targetRecord]=await Promise.all([getAllRecords("workouts"),getAllRecords("progress"),getAllRecords("kegel"),getAllRecords("edging"),getRecord("settings","dailyTrainingTargets")]);
  const dailyTargets=normalizeDailyTrainingTargets(targetRecord?.value);
  const recoveryInsights=buildWorkoutRecoveryInsights(workoutRecords,progressRecords);
  const trainingStatusRecord=allRecords.find(item=>item?.kind==="training-status")||null;
  const trainingStatus=buildTrainingStatusGuidance(trainingStatusRecord);
  const recoveryDate=localDate(new Date());
  const savedRecoveryChoice=progressRecords.find(item=>item?.kind==="workout-recovery-choice"&&item.dateKey===recoveryDate)?.choice||"suggested";
  const recoverySuggestion=recoveryScheduleSuggestion(recoveryInsights,recoveryDate,allRecords,savedRecoveryChoice);
  const records=allRecords.filter(x=>x.kind==="activity");
  const today=new Date();
  const todayKey=localDate(today);
  const todayWorkoutActivities=records.filter(item=>item.category==="workout"&&occurrence(item,today)&&!skipped(item,today)&&!completed(item,today));
  const todayRoutine=buildScheduledWorkoutRoutine(todayWorkoutActivities,workoutRecords,todayKey);
  const templates=allRecords.filter(x=>x.kind==="template");
  const rotations=allRecords.filter(x=>x.kind==="rotation");
  const monthStart=new Date(today.getFullYear(),today.getMonth()+monthOffset,1,12);
  const monthGridStart=startOfWeek(monthStart);
  const monthDays=Array.from({length:42},(_,i)=>shiftDate(monthGridStart,i));
  const monthMarkup='<div class="schedule-month-grid" role="group" aria-label="Monthly calendar">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="schedule-month-weekday">'+d+'</span>').join('')+monthDays.map(date=>{const dayItems=records.filter(item=>occurrence(item,date));const skippedCount=dayItems.filter(item=>skipped(item,date)).length;const isCurrent=date.getMonth()===monthStart.getMonth();const targetSummary=buildDailyTrainingTargetSummary(date,dailyTargets,workoutRecords,kegelRecords,personalRecords);const targetCount=targetSummary.reduce((sum,item)=>sum+item.target,0);return '<button type="button" class="schedule-month-day '+(isCurrent?'':'is-outside')+' '+(localDate(date)===localDate(today)?'is-today':'')+' '+(skippedCount?'has-skipped':'')+'" data-month-day="'+localDate(date)+'" aria-label="'+esc(dateLabel(date))+', '+dayItems.length+' activities, '+skippedCount+' skipped'+(targetCount?', '+targetCount+' training sessions targeted':'')+'"><strong>'+date.getDate()+'</strong><span>'+dayItems.length+'</span>'+(targetCount?'<small class="schedule-month-target">'+targetCount+' training</small>':'')+(skippedCount?'<small class="schedule-month-skipped">'+skippedCount+' skipped</small>':'')+(dayItems.length?'<i aria-hidden="true"></i>':'')+'</button>';}).join('')+'</div>';
  const weekStart=shiftDate(startOfWeek(today),weekOffset*7);
  const days=calendarMode==="today"?[today]:Array.from({length:7},(_,i)=>shiftDate(weekStart,i));
  const weekEnd=days[days.length-1];
  const activities=days.map(date=>({date,items:records.filter(item=>occurrence(item,date)).map(item=>({...item,...(item.occurrenceOverrides?.[localDate(date)]||{}),id:item.id})).sort((a,b)=>(a.time||"").localeCompare(b.time||""))}));
  const total=activities.reduce((n,day)=>n+day.items.filter(x=>!skipped(x,day.date)).length,0);
  const done=activities.reduce((n,day)=>n+day.items.filter(x=>!skipped(x,day.date)&&completed(x,day.date)).length,0);
  const calendarMarkup=activities.map(({date,items},dayIndex)=>{
    const followingDate=activities[dayIndex+1]?.date||shiftDate(date,1);
    const following=activities[dayIndex+1]?.items||records.filter(item=>occurrence(item,followingDate)).map(item=>({...item,...(item.occurrenceOverrides?.[localDate(followingDate)]||{}),id:item.id}));
    const conflictItems=[...items.filter(item=>!skipped(item,date)),...following.filter(item=>!skipped(item,followingDate)).map(item=>({...item,dayOffset:1}))];
    const dayConflicts=findConflicts(calendarMode==="today"?items.filter(item=>!skipped(item,date)):conflictItems);
    const conflictMarkup=dayConflicts.length?'<p class="schedule-conflict" role="status"><strong>Time conflict:</strong> '+dayConflicts.map(pair=>esc(pair[0].title)+' overlaps '+esc(pair[1].title)).join('; ')+'. Check these activities before relying on this schedule.</p>':'';
    const eventMarkup=items.length?items.map(item=>{
      const isDone=completed(item,date),isSkipped=skipped(item,date);
      const override=item.occurrenceOverrides?.[localDate(date)]||{};
      const displayItem={...item,...override};
      const isEditing=editingId===item.id&&editingDate===localDate(date);
      return '<article class="schedule-event '+(isDone?'is-complete':'')+(isSkipped?' is-skipped':'')+'"><div class="schedule-event-top"><span class="schedule-category category-'+esc(displayItem.category)+'">'+esc(categoryName(displayItem.category))+'</span><div class="schedule-event-actions"><button class="text-button" type="button" data-edit="'+esc(item.id)+'" data-date="'+localDate(date)+'">Edit series</button>'+(item.repeat!=='none'?'<button class="text-button" type="button" data-edit-date="'+esc(item.id)+'" data-date="'+localDate(date)+'">Edit this date</button>'+(item.occurrenceOverrides?.[localDate(date)]?'<button class="text-button" type="button" data-reset-date="'+esc(item.id)+'" data-date="'+localDate(date)+'">Reset to series</button>':''):'')+'<button class="text-button schedule-delete" type="button" data-delete="'+esc(item.id)+'" aria-label="Delete '+esc(displayItem.title)+'">Delete</button></div></div>'+(pendingDeleteId===item.id?'<div class="schedule-delete-confirm" role="group" aria-label="Confirm deletion"><p class="muted small-copy">'+(item.repeat!=="none"?'Delete this recurring activity and all future occurrences?':'Delete this activity?')+' This cannot be undone.</p><button class="button primary" type="button" data-confirm-delete="'+esc(item.id)+'">Yes, delete</button><button class="button secondary" type="button" data-cancel-delete>Cancel</button></div>':'')+'<strong>'+esc(displayItem.title)+'</strong>'+(displayItem.planId||displayItem.category==="kegel"||displayItem.category==="edging"?'<button type="button" class="button secondary schedule-open-training" data-open-training="'+esc(item.id)+'" data-date="'+localDate(date)+'">Open training</button>':'')+'<p class="muted small-copy">'+(displayItem.time?esc(displayItem.time):'Time not set')+(displayItem.duration?' · '+displayItem.duration+' min':'')+(item.repeat==='daily'?' · Daily':item.repeat==='weekdays'?' · Weekdays':item.repeat==='biweekly'?' · Every 2 weeks':item.repeat==='weekly'?' · Weekly':item.repeat==='monthly'?' · Monthly':'')+(isSkipped?' · Skipped this date':'')+'</p>'+(displayItem.notes?'<p class="muted small-copy">'+esc(displayItem.notes)+'</p>':'')+(displayItem.countsAsPhysicalActivity?'<p class="muted small-copy">Included in opt-in physical-activity totals when completed.</p>':'')+'<div class="schedule-completion-row"><span class="muted small-copy">'+(isSkipped?'Occurrence skipped':isDone?'Completed':'Not completed')+'</span>'+(item.repeat!=='none'?'<button class="button secondary" type="button" data-skip="'+esc(item.id)+'" data-date="'+localDate(date)+'">'+(isSkipped?'Restore this date':'Skip this date')+'</button>':'')+(!isSkipped?'<button class="button '+(isDone?'secondary':'primary')+' schedule-complete" type="button" data-complete="'+esc(item.id)+'" data-date="'+localDate(date)+'">'+(isDone?'Mark not completed':'Mark complete')+'</button>':'')+'</div>'+(isEditing?activityForm(editingMode==='date'?displayItem:item,editingMode==='date'?localDate(date):null):'')+'</article>';
    }).join(""):'<p class="muted small-copy schedule-empty">Nothing planned.</p>';
    const targetSummary=buildDailyTrainingTargetSummary(date,dailyTargets,workoutRecords,kegelRecords,personalRecords);
    const targetMarkup=targetSummary.length?'<div class="schedule-training-targets" aria-label="Daily training targets">'+targetSummary.map(item=>'<div><strong>'+item.target+' '+esc(item.label)+' '+(item.target===1?'session':'sessions')+' due today</strong><span>'+item.completed+' / '+item.target+' completed'+(item.remaining?' · '+item.remaining+' remaining':' · Target reached')+'</span><div class="schedule-target-actions">'+Array.from({length:item.target},(_,index)=>'<button type="button" class="text-button" data-open-target="'+item.key+'" data-session-index="'+(index+1)+'">'+(item.key==="workout"?"Workout":item.key==="kegel"?"Kegel":"Personal Training")+' '+(index+1)+' · Open</button>').join('')+'</div></div>').join('')+'</div>':'';
    return '<section class="schedule-day '+(localDate(date)===localDate(today)?'is-today':'')+'"><div class="schedule-day-heading"><strong>'+esc(dateLabel(date))+'</strong><span>'+items.length+' '+(items.length===1?'activity':'activities')+'</span></div>'+targetMarkup+conflictMarkup+eventMarkup+'</section>';
  }).join("");
  const recoveryPanelMarkup='<section class="schedule-templates recovery-schedule-suggestion"><h3>Workout recovery suggestion</h3><p class="muted small-copy">Based on your recent completed workouts, effort ratings and recovery check-in.</p><strong>App suggestion: '+esc(({planned:"Train as planned",light:"Consider a lighter session",rest:"Consider a recovery day"}[recoverySuggestion.recommendation]))+'</strong>'+(recoverySuggestion.choice!=="suggested"?'<p class="muted small-copy">Your selected approach today: '+esc(({planned:"Train as planned",light:"Lighter session",rest:"Recovery day"}[recoverySuggestion.effectiveChoice]))+'</p>':'')+'<p>'+esc(recoverySuggestion.reason)+'</p>'+(recoverySuggestion.title?(recoverySuggestion.canAdd?'<button class="button primary" type="button" data-add-recovery-suggestion>Add one-time 20-minute recovery activity today</button>':'<p class="muted small-copy">A matching recovery activity is already on today\'s schedule.</p>'):'<p class="muted small-copy">No additional recovery activity is suggested right now.</p>')+'<p class="muted small-copy">Nothing is added or changed unless you choose the button. This will create a single activity for today only.</p></section>';
  const gradualSettings=buildGradualReturnSettings(trainingStatusRecord);
  const gradualReturnMarkup=trainingStatus.status==="gradual"?'<section class="schedule-templates gradual-return-settings"><h3>Gradual return schedule</h3><p class="muted small-copy">Choose a planning limit and review interval that feel manageable. These are personal planning preferences, not medical or exercise prescriptions. Your existing activities and workout plans are never changed automatically.</p><form id="gradual-return-settings-form"><div class="schedule-form-grid"><label>Maximum training days per week<select name="gradualSessionsPerWeek">'+[1,2,3,4,5,6,7].map(n=>'<option value="'+n+'" '+(gradualSettings.sessionsPerWeek===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label>Review your return plan every<select name="gradualReviewDays">'+[7,14,21].map(n=>'<option value="'+n+'" '+(gradualSettings.reviewDays===n?'selected':'')+'>'+n+' days</option>').join('')+'</select></label></div><p class="muted small-copy">'+gradualSettings.sessionsPerWeek+' planned training day(s) per week maximum · review every '+gradualSettings.reviewDays+' days'+(gradualSettings.nextReviewDate?' · next review '+esc(gradualSettings.nextReviewDate):'')+'</p><button class="button secondary" type="submit">Save gradual return preferences</button></form></section>':'';
  const trainingStatusMarkup='<section class="schedule-templates training-status-panel"><h3>'+esc(trainingStatus.title)+'</h3><p>'+esc(trainingStatus.message)+'</p>'+(trainingStatus.status==="paused"?'<p class="muted small-copy">This app does not currently send training notifications, so there are no reminder alerts to suppress. This mode records your pause and preserves your schedule.</p>':'')+(trainingStatus.status==="active"?'<button class="button secondary" type="button" data-training-status="pause">Start Sick / Away mode</button>':trainingStatus.status==="paused"?'<div class="plan-actions"><button class="button primary" type="button" data-training-status="gradual">Begin gradual return</button><button class="button secondary" type="button" data-training-status="resume">Resume normally</button></div>':'<button class="button secondary" type="button" data-training-status="resume">Finish gradual return / resume normally</button>')+'</section>';
  const weekMarkup='<div class="schedule-week-nav"><button class="button secondary" type="button" data-week="-1" aria-label="Previous week">‹ Previous</button><strong>'+weekStart.toLocaleDateString(undefined,{month:"short",day:"numeric"})+' – '+weekEnd.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})+'</strong><button class="button secondary" type="button" data-week="1" aria-label="Next week">Next ›</button></div>'+
    '<div class="schedule-week-summary"><strong>'+total+'</strong><span>'+done+' of '+total+' completed this week</span><button class="text-button" type="button" data-week="0">This week</button></div>'+
    '<section class="schedule-templates daily-training-target-panel"><h3>Daily training targets</h3><p class="muted small-copy">Choose how many sessions you want to complete in each area on each day. Your calendar will show a simple reminder and count completed sessions from your saved training history. Set a target to 0 for days you want to leave open.</p><form id="daily-training-target-form"><div class="daily-training-target-grid"><div class="daily-training-target-heading"><span>Day</span><span>Workout Centre</span><span>Kegel</span><span>Personal Training</span></div>'+["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((day,index)=>'<div class="daily-training-target-row"><strong>'+day+'</strong><label class="sr-only" for="training-target-workout-'+index+'">'+day+' Workout Centre sessions</label><input id="training-target-workout-'+index+'" name="workout-'+index+'" type="number" min="0" max="5" step="1" value="'+dailyTargets[index].workout+'"><label class="sr-only" for="training-target-kegel-'+index+'">'+day+' Kegel sessions</label><input id="training-target-kegel-'+index+'" name="kegel-'+index+'" type="number" min="0" max="5" step="1" value="'+dailyTargets[index].kegel+'"><label class="sr-only" for="training-target-personal-'+index+'">'+day+' Personal Training sessions</label><input id="training-target-personal-'+index+'" name="personal-'+index+'" type="number" min="0" max="5" step="1" value="'+dailyTargets[index].personal+'"></div>').join('')+'</div><button class="button secondary" type="submit">Save daily targets</button></form></section>'+
    trainingStatusMarkup+
    gradualReturnMarkup+
    recoveryPanelMarkup+
    activityForm()+
    '<section class="schedule-templates"><h3>Schedule templates</h3><p class="muted small-copy">Save this week as a reusable pattern, then apply it to another week. Applying creates dated activities and does not alter your recurring series.</p><form id="schedule-template-save" class="schedule-template-save"><label>Template name<input name="templateName" maxlength="50" required placeholder="e.g. Work and training week"></label><button class="button secondary" type="submit">Save this week</button></form>'+(templates.length?'<div class="schedule-template-apply"><label>Saved template<select name="templateChoice" id="schedule-template-choice">'+templates.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.title)+'</option>').join('')+'</select></label><button class="button primary" type="button" id="schedule-template-apply">Apply to this week</button><button class="text-button" type="button" id="schedule-template-delete">Delete selected template</button></div>':'<p class="muted small-copy">No saved templates yet.</p>')+'</section>'+
    (templates.length?'<section class="schedule-templates schedule-rotation"><h3>Alternating week rotation</h3><p class="muted small-copy">Pair two saved templates into a repeating Week A / Week B pattern. The start date anchors Week A; applying the rotation uses the correct pattern for the week you are viewing.</p><form id="schedule-rotation-save"><label>Week A template<select name="weekA">'+templates.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.title)+'</option>').join('')+'</select></label><label>Week B template<select name="weekB">'+templates.map((t,i)=>'<option value="'+esc(t.id)+'" '+(i===1?'selected':'')+'>'+esc(t.title)+'</option>').join('')+'</select></label><label>Rotation starts on (Monday)<input name="startDate" type="date" required value="'+localDate(weekStart)+'"></label><button class="button secondary" type="submit">Save A/B rotation</button></form>'+(rotations.length?'<div class="schedule-template-apply"><label>Saved rotation<select id="schedule-rotation-choice">'+rotations.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.title)+'</option>').join('')+'</select></label><button class="button primary" type="button" id="schedule-rotation-apply">Apply correct week</button><button class="text-button" type="button" id="schedule-rotation-delete">Delete rotation</button></div>':'')+'</section>':'')+
    '<div class="schedule-calendar"><h3>Week at a glance</h3>'+calendarMarkup+'</div><p class="privacy-note">Your schedule is stored locally on this device. Repeating activities have independent completion status for each date. Suggested plans will not be added automatically.</p>';
  const todayMarkup='<div class="schedule-week-summary"><strong>'+total+'</strong><span>'+done+' of '+total+' completed today</span></div><div class="schedule-calendar"><h3>'+esc(dateLabel(today))+'</h3>'+calendarMarkup+'</div>'+recoveryPanelMarkup+activityForm()+'<p class="privacy-note">This view shows only activities and training targets for today. Changes here update the same local schedule used by Week and Month.</p>';
  const monthViewMarkup='<div class="schedule-week-nav"><button class="button secondary" type="button" data-month="-1" aria-label="Previous month">‹ Previous</button><strong>'+monthStart.toLocaleDateString(undefined,{month:'long',year:'numeric'})+'</strong><button class="button secondary" type="button" data-month="1" aria-label="Next month">Next ›</button></div>'+monthMarkup+'<p class="muted small-copy">Select a day to open its week and manage individual activities.</p>';
  root.innerHTML='<section class="screen-content schedule-screen"><p class="eyebrow">PLANNING</p><h2>My Schedule</h2><p class="muted">One local calendar for work, training, recovery and personal activities.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<section class="schedule-daily-routine"><button type="button" class="button primary schedule-start-routine" id="start-day-routine" '+(todayRoutine?'':'disabled')+'>Start My Routine for Today</button><p class="muted small-copy">'+(todayRoutine?todayRoutine.entries.length+' scheduled exercise entries will run in one coached session.':'No unfinished Workout Centre plans are scheduled for today.')+'</p></section><div class="schedule-view-toggle"><button type="button" class="button '+(calendarMode==='today'?'primary':'secondary')+'" data-view="today">Today</button><button type="button" class="button '+(calendarMode==='week'?'primary':'secondary')+'" data-view="week">Week</button><button type="button" class="button '+(calendarMode==='month'?'primary':'secondary')+'" data-view="month">Month</button></div>'+(calendarMode==='month'?monthViewMarkup:calendarMode==='today'?todayMarkup:weekMarkup)+'<button class="button secondary" data-go="home">Back to Home</button></section>';

  const persistScheduleChange=async operation=>{try{await operation();return true;}catch(error){console.error("Schedule storage operation:",error);notice=error.message||"Could not save this schedule change. Your previous calendar data has been kept.";return false;}};
  root.querySelector("#daily-training-target-form")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget,targets={};
    for(let day=0;day<7;day++){
      targets[day]={};
      for(const area of ["workout","kegel","personal"]){
        const value=Number(form.elements[area+"-"+day].value);
        if(!Number.isInteger(value)||value<0||value>5){notice="Daily session targets must be whole numbers from 0 to 5.";await renderSchedule(root);return;}
        targets[day][area]=value;
      }
    }
    if(!await persistScheduleChange(()=>putRecord("settings",{id:"dailyTrainingTargets",kind:"daily-training-targets",value:targets,updatedAt:new Date().toISOString()}))){await renderSchedule(root);return;}
    notice="Daily training targets saved. Your calendar reminders have been updated.";
    await renderSchedule(root);
  });
  root.querySelector("#gradual-return-settings-form")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const current=(await getAllRecords("schedule")).find(item=>item?.kind==="training-status")||{id:"training-status",kind:"training-status",status:"gradual"};
    const reviewDays=[7,14,21].includes(Number(form.get("gradualReviewDays")))?Number(form.get("gradualReviewDays")):7;
    const sessionsPerWeek=Math.min(7,Math.max(1,Number(form.get("gradualSessionsPerWeek"))||2));
    const nextReview=new Date();
    nextReview.setDate(nextReview.getDate()+reviewDays);
    const updated={...current,status:"gradual",gradualSessionsPerWeek:sessionsPerWeek,gradualReviewDays:reviewDays,gradualNextReviewDate:localDate(nextReview),gradualPreferencesUpdatedAt:new Date().toISOString()};
    if(!await persistScheduleChange(()=>putRecord("schedule",updated))){await renderSchedule(root);return;}
    notice="Gradual return preferences saved. Your existing workout plans and activities were not changed.";
    await renderSchedule(root);
  });
  root.querySelectorAll("[data-training-status]").forEach(button=>button.addEventListener("click",async()=>{
    const action=button.dataset.trainingStatus;
    const current=allRecords.find(item=>item?.kind==="training-status")||{id:"training-status",kind:"training-status"};
    const updated=action==="pause"?{...current,status:"paused",updatedAt:new Date().toISOString(),startedAt:new Date().toISOString()}:
      action==="gradual"?{...current,status:"gradual",updatedAt:new Date().toISOString(),returnStartedAt:new Date().toISOString()}:
      {...current,status:"active",updatedAt:new Date().toISOString(),resumedAt:new Date().toISOString()};
    if(!await persistScheduleChange(()=>putRecord("schedule",updated))){await renderSchedule(root);return;}
    notice=action==="pause"?"Sick / Away mode is on. Your saved plans and activities were preserved.":
      action==="gradual"?"Gradual return is active. No workout plans or scheduled activities were changed.":
      "Normal training status restored. Your saved plans and activities remain unchanged.";
    await renderSchedule(root);
  }));
  root.querySelector("[data-add-recovery-suggestion]")?.addEventListener("click",async()=>{
    const current=await getAllRecords("schedule");
    const latest=await getAllRecords("workouts");
    const latestProgress=await getAllRecords("progress");
    const insight=buildWorkoutRecoveryInsights(latest,latestProgress);
    const today=localDate(new Date());
    const choice=latestProgress.find(item=>item?.kind==="workout-recovery-choice"&&item.dateKey===today)?.choice||"suggested";
    const suggestion=recoveryScheduleSuggestion(insight,today,current,choice);
    if(!suggestion.canAdd){notice="There is no new recovery activity to add. The suggestion may have changed or a matching activity already exists.";await renderSchedule(root);return;}
    if(!confirm("Add a one-time 20-minute "+suggestion.title.toLowerCase()+" activity to today's schedule? Existing activities will not be changed."))return;
    const created={id:id(),kind:"activity",title:suggestion.title,category:"recovery",date:today,time:"",duration:20,repeat:"none",notes:"Added from the Workout Recovery suggestion. Adjust or delete it any time.",createdAt:new Date().toISOString(),completedDates:[],skippedDates:[]};
    if(!await persistScheduleChange(()=>putRecord("schedule",created))){await renderSchedule(root);return;}
    notice="A one-time recovery activity was added to today's schedule. No other activities were changed.";
    await renderSchedule(root);
  });
  const rotationSave=root.querySelector("#schedule-rotation-save");
  rotationSave?.addEventListener("submit",async event=>{
    event.preventDefault();
    const fields=event.currentTarget.elements,weekA=fields.weekA.value,weekB=fields.weekB.value,startDate=fields.startDate.value;
    if(!weekA||!weekB||weekA===weekB||!startDate||fromDate(startDate).getDay()!==1){notice="Choose two different templates and a Monday start date.";await renderSchedule(root);return;}
    if(!await persistScheduleChange(()=>putRecord("schedule",{id:id(),kind:"rotation",title:"Week A / Week B",weekA,weekB,startDate,createdAt:new Date().toISOString()}))){await renderSchedule(root);return;}
    notice="Alternating week rotation saved.";await renderSchedule(root);
  });
  root.querySelector("#schedule-rotation-apply")?.addEventListener("click",async()=>{
    const rotation=rotations.find(item=>item.id===root.querySelector("#schedule-rotation-choice")?.value);if(!rotation)return;
    const weeks=calendarWeeksBetween(rotation.startDate,localDate(weekStart));
    const useA=((weeks%2)+2)%2===0,template=templates.find(item=>item.id===(useA?rotation.weekA:rotation.weekB));
    if(!template){notice="The template used by this rotation no longer exists.";await renderSchedule(root);return;}
    let duplicates=0;const createdRecords=[];
    for(const item of template.activities||[]){
      const date=localDate(shiftDate(weekStart,item.offset));
      if(hasMatchingOccurrence([...allRecords,...createdRecords],{...item},fromDate(date))){duplicates++;continue;}
      createdRecords.push({id:id(),kind:"activity",title:item.title,category:item.category,date,time:item.time||"",duration:item.duration||null,repeat:"none",notes:item.notes||"",createdAt:new Date().toISOString(),completedDates:[],skippedDates:[]});
    }
    try{
      if(createdRecords.length)await putRecords(createdRecords.map(record=>({storeName:"schedule",record})));
      allRecords.push(...createdRecords);
      notice=(useA?"Week A":"Week B")+" applied: "+template.title+". "+createdRecords.length+" added"+(duplicates?"; "+duplicates+" matching activities already existed and were left unchanged.":".");
    }catch(error){console.error("Schedule rotation apply:",error);notice=error.message||"Could not apply this rotation. No new activities were saved.";}
    await renderSchedule(root);
  });root.querySelector("#schedule-rotation-delete")?.addEventListener("click",async()=>{
    const rotation=rotations.find(item=>item.id===root.querySelector("#schedule-rotation-choice")?.value);if(!rotation)return;
    if(!await persistScheduleChange(()=>deleteRecord("schedule",rotation.id))){await renderSchedule(root);return;}notice="Rotation deleted; saved templates and scheduled activities were not changed.";await renderSchedule(root);
  });
  const templateSave=root.querySelector("#schedule-template-save");
  templateSave?.addEventListener("submit",async event=>{
    event.preventDefault();
    const name=event.currentTarget.elements.templateName.value.trim();
    const monday=localDate(weekStart);
    const items=days.flatMap(date=>records.filter(item=>occurrence(item,date)&&!skipped(item,date)).map(item=>{
      const effective={...item,...(item.occurrenceOverrides?.[localDate(date)]||{})};
      return {offset:Math.round((fromDate(localDate(date))-fromDate(monday))/86400000),title:effective.title,category:effective.category,time:effective.time||"",duration:effective.duration||null,notes:effective.notes||""};
    }));
    if(!items.length){notice="Add at least one activity to this week before saving a template.";await renderSchedule(root);return;}
    if(!await persistScheduleChange(()=>putRecord("schedule",{id:id(),kind:"template",title:name,activities:items,createdAt:new Date().toISOString()}))){await renderSchedule(root);return;}
    notice="Schedule template saved.";await renderSchedule(root);
  });
  root.querySelector("#schedule-template-apply")?.addEventListener("click",async()=>{
    const choice=root.querySelector("#schedule-template-choice")?.value;
    const template=templates.find(item=>item.id===choice);if(!template)return;
    let duplicates=0;const createdRecords=[];
    for(const item of template.activities||[]){
      const date=localDate(shiftDate(weekStart,item.offset));
      if(hasMatchingOccurrence([...allRecords,...createdRecords],{...item},fromDate(date))){duplicates++;continue;}
      createdRecords.push({id:id(),kind:"activity",title:item.title,category:item.category,date,time:item.time||"",duration:item.duration||null,repeat:"none",notes:item.notes||"",createdAt:new Date().toISOString(),completedDates:[],skippedDates:[]});
    }
    try{
      if(createdRecords.length)await putRecords(createdRecords.map(record=>({storeName:"schedule",record})));
      allRecords.push(...createdRecords);
      notice=createdRecords.length+" activities added from "+template.title+(duplicates?"; "+duplicates+" matching activities already existed and were left unchanged.":".");
    }catch(error){console.error("Schedule template apply:",error);notice=error.message||"Could not apply this template. No new activities were saved.";}
    await renderSchedule(root);
  });root.querySelector("#schedule-template-delete")?.addEventListener("click",async()=>{
    const choice=root.querySelector("#schedule-template-choice")?.value;
    const template=templates.find(item=>item.id===choice);if(!template)return;
    if(!await persistScheduleChange(()=>deleteRecord("schedule",template.id))){await renderSchedule(root);return;}notice="Template deleted; existing scheduled activities were not changed.";await renderSchedule(root);
  });
  root.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{calendarMode=button.dataset.view;editingId=null;editingDate=null;renderSchedule(root);}));
  root.querySelectorAll('[data-month]').forEach(button=>button.addEventListener('click',()=>{monthOffset+=Number(button.dataset.month);renderSchedule(root);}));
  root.querySelectorAll('[data-month-day]').forEach(button=>button.addEventListener('click',()=>{const date=fromDate(button.dataset.monthDay);weekOffset=Math.round((startOfWeek(date)-startOfWeek(today))/(7*86400000));calendarMode='week';renderSchedule(root);}));
  root.querySelectorAll("[data-week]").forEach(button=>button.addEventListener("click",()=>{weekOffset+=Number(button.dataset.week);editingId=null;renderSchedule(root);}));
  root.querySelectorAll(".schedule-edit-form").forEach(form=>form.addEventListener("submit",async event=>{
    event.preventDefault();
    const fields=event.currentTarget.elements;
    const title=fields.title.value.trim();
    const existing=records.find(x=>x.id===form.dataset.formId);
    const date=fields.date?.value||form.dataset.occurrenceDate||existing?.date||"";
    if(!title||(!form.dataset.occurrenceDate&&!date)){notice="Enter an activity name and date.";await renderSchedule(root);return;}
    if(existing&&form.dataset.occurrenceDate){
      const occurrenceDate=form.dataset.occurrenceDate;
      const values={title,category:fields.category.value,time:fields.time.value||"",duration:fields.duration.value?Number(fields.duration.value):null,notes:fields.notes.value.trim(),countsAsPhysicalActivity:fields.countsAsPhysicalActivity.checked,reminderEnabled:fields.reminderEnabled.checked};
      const base={title:existing.title,category:existing.category,time:existing.time||"",duration:existing.duration?Number(existing.duration):null,notes:existing.notes||"",countsAsPhysicalActivity:Boolean(existing.countsAsPhysicalActivity),reminderEnabled:Boolean(existing.reminderEnabled)};
      const dateOverride={...(existing.occurrenceOverrides?.[occurrenceDate]||{})};
      for(const key of Object.keys(values)){
        if(values[key]===base[key]) delete dateOverride[key];
        else dateOverride[key]=values[key];
      }
      const overrides={...(existing.occurrenceOverrides||{})};
      if(Object.keys(dateOverride).length) overrides[occurrenceDate]=dateOverride;
      else delete overrides[occurrenceDate];
      const updated={...existing};
      if(Object.keys(overrides).length) updated.occurrenceOverrides=overrides;
      else delete updated.occurrenceOverrides;
      if(!await persistScheduleChange(()=>putRecord("schedule",updated))){await renderSchedule(root);return;}
      editingId=null;editingDate=null;editingMode='series';notice="Only this occurrence was updated; unchanged details will continue following the recurring series.";await renderSchedule(root);return;
    }
    const record={...(existing||{}),id:existing?.id||id(),kind:"activity",title,category:fields.category.value,date,time:fields.time.value||"",duration:fields.duration.value?Number(fields.duration.value):null,repeat:fields.repeat.value,notes:fields.notes.value.trim(),countsAsPhysicalActivity:fields.countsAsPhysicalActivity.checked,reminderEnabled:fields.reminderEnabled.checked,createdAt:existing?.createdAt||new Date().toISOString(),completedDates:existing?.completedDates||[],skippedDates:existing?.skippedDates||[]};
    if(!await persistScheduleChange(()=>putRecord("schedule",record))){await renderSchedule(root);return;}
    if(!existing) weekOffset=Math.round((startOfWeek(fromDate(date))-startOfWeek(today))/(7*86400000));
    editingId=null;editingDate=null;notice=existing?"Activity updated.":"Activity saved to your schedule.";await renderSchedule(root);
  }));
  root.querySelector("#start-day-routine")?.addEventListener("click",()=>{
    if(todayRoutine)onOpenTraining({category:"workout",routinePlan:todayRoutine});
  });
  root.querySelectorAll("[data-open-training]").forEach(button=>button.addEventListener("click",()=>{
    const record=records.find(item=>item.id===button.dataset.openTraining);
    if(record)onOpenTraining({...record,date:button.dataset.date});
  }));
  root.querySelectorAll("[data-open-target]").forEach(button=>button.addEventListener("click",()=>{
    const key=button.dataset.openTarget;
    onOpenTraining({category:key==="workout"?"workout":key==="kegel"?"kegel":"edging",targetSession:true,sessionIndex:Number(button.dataset.sessionIndex)||1});
  }));
  root.querySelectorAll("[data-edit]").forEach(button=>button.addEventListener("click",()=>{editingId=editingId===button.dataset.edit?null:button.dataset.edit;editingDate=editingId?button.dataset.date:null;editingMode="series";renderSchedule(root);}));
  root.querySelectorAll("[data-edit-date]").forEach(button=>button.addEventListener("click",()=>{editingId=button.dataset.editDate;editingDate=button.dataset.date;editingMode="date";renderSchedule(root);}));
  root.querySelectorAll("[data-reset-date]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.resetDate);if(!record)return;
    const overrides={...(record.occurrenceOverrides||{})};
    delete overrides[button.dataset.date];
    const updated={...record};
    if(Object.keys(overrides).length) updated.occurrenceOverrides=overrides;
    else delete updated.occurrenceOverrides;
    if(!await persistScheduleChange(()=>putRecord("schedule",updated))){await renderSchedule(root);return;}
    notice="This date now follows the original recurring series again.";
    await renderSchedule(root);
  }));
  root.querySelectorAll("[data-cancel-edit]").forEach(button=>button.addEventListener("click",()=>{editingId=null;editingDate=null;editingMode="series";renderSchedule(root);}));
  root.querySelectorAll("[data-complete]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.complete);if(!record)return;
    const date=button.dataset.date,dates=new Set(record.completedDates||[]);
    if(dates.has(date)) dates.delete(date); else dates.add(date);
    if(!await persistScheduleChange(()=>putRecord("schedule",{...record,completedDates:[...dates].sort()}))){await renderSchedule(root);return;}
    notice=dates.has(date)?"Occurrence marked complete.":"Completion status reopened.";await renderSchedule(root);
  }));
  root.querySelectorAll("[data-skip]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.skip);if(!record)return;
    const date=button.dataset.date,dates=new Set(record.skippedDates||[]);
    if(dates.has(date)) dates.delete(date); else dates.add(date);
    if(!await persistScheduleChange(()=>putRecord("schedule",{...record,skippedDates:[...dates].sort()}))){await renderSchedule(root);return;}
    notice=dates.has(date)?"This occurrence was skipped. Future recurring activities remain scheduled.":"This date has been restored to your schedule.";await renderSchedule(root);
  }));
  root.querySelectorAll("[data-delete]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.delete);if(!record)return;
    pendingDeleteId=record.id;await renderSchedule(root);
  }));
  root.querySelectorAll("[data-cancel-delete]").forEach(button=>button.addEventListener("click",async()=>{
    pendingDeleteId=null;await renderSchedule(root);
  }));
  root.querySelectorAll("[data-confirm-delete]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.confirmDelete);if(!record)return;
    if(!await persistScheduleChange(()=>deleteRecord("schedule",record.id))){await renderSchedule(root);return;}pendingDeleteId=null;editingId=null;editingDate=null;
    notice=record.repeat!=="none"?"Recurring activity and its future occurrences deleted.":"Activity deleted.";await renderSchedule(root);
  }));
}
