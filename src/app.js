import { getRecord, getAllRecords, putRecord, putRecords, clearAllRecords } from "./core/database.js";
import { renderWorkout } from "./modules/workout.js";
import { renderSchedule, occurrence } from "./modules/schedule.js";
import { renderRecommendations } from "./modules/recommendations.js";
import { renderGoals } from "./modules/goals.js";
import { renderNutrition } from "./modules/nutrition.js";
import { renderKegel } from "./modules/kegel.js";
import { renderEdging, lockEdgingPrivacy } from "./modules/edging.js";
import { renderProgress, lockProgressPhotoLibrary } from "./modules/progress.js";
import { renderBackup } from "./modules/backup.js";
import { buildInAppScheduleReminders } from "./modules/reminders.js";
import { playTrainingTestTone } from "./modules/training-cues.js";
import { applyPageLayout } from "./modules/layout.js";
import { renderAiCoach } from "./modules/ai-coach.js";
import { renderSelfDefence } from "./modules/self-defence.js";
import { renderRecoveryReadiness } from "./modules/recovery-readiness.js";
import { renderMuscleRecovery, renderHomeMuscleRecoveryWidget } from "./modules/muscle-recovery.js";
import { renderRehabilitationCentre } from "./modules/rehabilitation-centre.js";
import { renderAnatomyCentre } from "./modules/anatomy-centre.js";

const main = document.querySelector("#main-content");
const nav = document.querySelector(".bottom-nav");
const screens = ["home", "dashboard", "workout", "self-defence", "kegel", "nutrition", "schedule", "recommendations", "goals", "progress", "settings", "ai-coach", "recovery-readiness", "muscle-recovery", "rehabilitation", "anatomy-atlas", "anatomy-centre"];

let dashboardActivityTab = "today";
let savedPreferences = {appearance:"dark",units:"metric",accentColor:"blue",audioCues:true,spokenCoaching:false,vibration:false,largeText:false,highContrast:false,reduceMotion:false,scheduleReminders:false};
function applyAppearance(value=savedPreferences.appearance) {
  const systemLight=window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const theme=value==="system"?(systemLight?"light":"dark"):value;
  document.documentElement.dataset.theme=theme;
  document.documentElement.dataset.accent=savedPreferences.accentColor||"blue";
  document.documentElement.dataset.textSize=savedPreferences.largeText?"large":"standard";
  document.documentElement.dataset.contrast=savedPreferences.highContrast?"high":"normal";
  document.documentElement.dataset.motion=savedPreferences.reduceMotion?"reduced":"full";
}
async function loadPreferences() {
  const saved=await getRecord("settings","preferences");
  savedPreferences={...savedPreferences,...(saved?.value||{})};
  applyAppearance();
}
async function savePreferences() {
  await putRecord("settings",{id:"preferences",value:savedPreferences,updatedAt:new Date().toISOString()});
  applyAppearance();
}
function wireSettings() {
  const appearance=document.querySelector("#preference-appearance");
  const units=document.querySelector("#preference-units");
  const accentColor=document.querySelector("#preference-accent-color");
  const largeText=document.querySelector("#preference-large-text");
  const highContrast=document.querySelector("#preference-high-contrast");
  const reduceMotion=document.querySelector("#preference-reduce-motion");
  const audioCues=document.querySelector("#preference-audio-cues");
  const spokenCoaching=document.querySelector("#preference-spoken-coaching");
  const vibration=document.querySelector("#preference-vibration");
  const scheduleReminders=document.querySelector("#preference-schedule-reminders");
  if(!appearance||!units||!accentColor||!largeText||!highContrast||!reduceMotion||!audioCues||!spokenCoaching||!vibration||!scheduleReminders)return;
  appearance.value=savedPreferences.appearance;
  units.value=savedPreferences.units;
  accentColor.value=savedPreferences.accentColor||"blue";
  largeText.checked=savedPreferences.largeText;
  highContrast.checked=savedPreferences.highContrast;
  reduceMotion.checked=savedPreferences.reduceMotion;
  audioCues.checked=savedPreferences.audioCues;
  spokenCoaching.checked=savedPreferences.spokenCoaching;
  vibration.checked=savedPreferences.vibration;
  scheduleReminders.checked=Boolean(savedPreferences.scheduleReminders);
  const status=document.querySelector("#settings-save-status");
  const save=async()=>{
    savedPreferences={...savedPreferences,appearance:appearance.value,units:units.value,accentColor:accentColor.value,audioCues:audioCues.checked,spokenCoaching:spokenCoaching.checked,vibration:vibration.checked,scheduleReminders:scheduleReminders.checked,largeText:largeText.checked,highContrast:highContrast.checked,reduceMotion:reduceMotion.checked};
    try {
      await savePreferences();
      if(status)status.textContent="Preferences saved on this device.";
    } catch(error) {
      if(status)status.textContent="Your preference could not be saved. Check available device storage and try again.";
      console.error("Settings save:",error);
    }
  };
  [appearance,units,accentColor,audioCues,spokenCoaching,vibration,scheduleReminders,largeText,highContrast,reduceMotion].forEach(control=>control.addEventListener("change",save));
  const testAudio=document.querySelector("#test-audio-cue");
  const testAudioStatus=document.querySelector("#test-audio-status");
  testAudio?.addEventListener("click",()=>{
    if(!audioCues.checked){
      if(testAudioStatus)testAudioStatus.textContent="Turn on Subtle audio cues first, then test again.";
      return;
    }
    const started=playTrainingTestTone();
    if(testAudioStatus)testAudioStatus.textContent=started?"Test tone requested. If you cannot hear it, the iPhone is not playing the app's audio output.":"This browser does not provide Web Audio support.";
  });
}
window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change",()=>{
  if(savedPreferences.appearance==="system")applyAppearance();
});
const choices = {
  goals: ["Build muscle", "Strength", "Endurance", "Agility", "Flexibility", "Balance", "General fitness", "Weight management", "Recovery", "Exercise abilities", "Nutrition"],
  experience: ["Beginner", "Intermediate", "Advanced"],
  equipment: ["Bodyweight", "Pull-up bar", "Resistance bands", "Dumbbells", "Barbell and weights", "Gym machines", "Bench", "Yoga mat", "Mobility tools", "Other"],
  location: ["Home", "Commercial gym", "Outdoors", "A mix"],
  days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  recovery: ["24 hours", "48 hours", "72 hours", "Custom"],
  nutrition: ["Build muscle", "Maintain weight", "Lose weight", "Improve general nutrition", "Manual targets"],
  appearance: ["Dark", "Light", "Follow iPhone system"],
  textSize: ["Standard", "Larger"],
  units: ["Metric", "Imperial"]
};
const steps = [
  { title: "Personal profile", intro: "These details are optional. They help calculate relevant training and nutrition guidance.", fields: [
    {id:"age",label:"Age",type:"number",placeholder:"Age in years"},
    {id:"height",label:"Height",type:"text",placeholder:"e.g. 178 cm or 5 ft 10 in"},
    {id:"weight",label:"Weight",type:"text",placeholder:"e.g. 86 kg or 190 lb"},
    {id:"sex",label:"Sex for relevant calculations",type:"select",options:["Prefer not to say","Male","Female","Other / self-describe"]}
  ]},
  { title: "Fitness goals", intro: "Choose any goals that matter to you. You can rank their priority after setup.", fields: [
    {id:"goals",label:"Your goals",type:"checks",options:choices.goals},
    {id:"customGoals",label:"Other goals (optional)",type:"textarea",placeholder:"Add a goal not listed above"},
    {id:"goalPriorities",label:"Priority notes (optional)",type:"textarea",placeholder:"For example: muscle and strength are high priority."}
  ]},
  { title: "Training experience", intro: "Experience can differ between training styles.", fields: [
    {id:"calisthenics",label:"Calisthenics",type:"select",options:choices.experience},
    {id:"gymExperience",label:"Gym equipment",type:"select",options:choices.experience},
    {id:"mobilityExperience",label:"Mobility and flexibility",type:"select",options:choices.experience},
    {id:"trainingHistory",label:"Training history or limitations (optional)",type:"textarea",placeholder:"Anything you'd like the app to consider"}
  ]},
  { title: "Available equipment", intro: "Select what you can use. You can change this list at any time.", fields: [
    {id:"equipment",label:"Equipment available",type:"checks",options:choices.equipment},
    {id:"trainingLocation",label:"Where you usually train",type:"select",options:choices.location},
    {id:"otherEquipment",label:"Other equipment (optional)",type:"text",placeholder:"Add equipment"}
  ]},
  { title: "Weekly availability", intro: "This helps the app suggest a schedule. Nothing is activated without your approval.", fields: [
    {id:"availableDays",label:"Available days",type:"checks",options:choices.days},
    {id:"workHours",label:"Work or regular commitments (optional)",type:"text",placeholder:"e.g. weekdays, 8:00 am–4:30 pm"},
    {id:"preferredTime",label:"Preferred training time (optional)",type:"select",options:["Early morning","Morning","Afternoon","Evening","Flexible"]},
    {id:"sessionLength",label:"Preferred session length (optional)",type:"select",options:["15–20 minutes","30 minutes","45 minutes","60 minutes","75–90 minutes","Flexible"]},
    {id:"restDays",label:"Preferred rest days (optional)",type:"checks",options:choices.days}
  ]},
  { title: "Recovery preferences", intro: "Recovery needs vary. The app will consider your preferences alongside fatigue and discomfort.", fields: [
    {id:"muscleRecovery",label:"Preferred recovery between training the same muscle groups",type:"select",options:choices.recovery},
    {id:"weeklyFrequency",label:"Preferred workouts per week",type:"select",options:["2","3","4","5","6","7","Flexible"]},
    {id:"recoveryOptions",label:"Recovery activities you like (optional)",type:"checks",options:["Walking","Gentle mobility","Stretching","Complete rest"]},
    {id:"recoveryLimits",label:"Recovery notes or limitations (optional)",type:"textarea",placeholder:"Anything that affects recovery"}
  ]},
  { title: "Nutrition preferences", intro: "Nutrition tracking is optional. You can use personalized targets or enter your own.", fields: [
    {id:"nutritionGoal",label:"Nutrition goal",type:"select",options:choices.nutrition},
    {id:"nutritionTargets",label:"Target preferences (optional)",type:"textarea",placeholder:"Calories, protein, carbohydrates, fats, fibre, water, vitamins or minerals"},
    {id:"dietaryNeeds",label:"Dietary restrictions or preferences (optional)",type:"textarea",placeholder:"Foods you avoid or dietary preferences"}
  ]},
  { title: "Appearance and accessibility", intro: "Choose how Optimum Form should look and feel.", fields: [
    {id:"appearance",label:"Appearance",type:"select",options:choices.appearance,default:"Dark"},
    {id:"textSize",label:"Text size",type:"select",options:choices.textSize,default:"Standard"},
    {id:"highContrast",label:"Use stronger contrast",type:"toggle"},
    {id:"reducedMotion",label:"Reduce motion and animation",type:"toggle"},
    {id:"screenReader",label:"I use a screen reader or other assistive technology",type:"toggle"}
  ]},
  { title: "Audio and training preferences", intro: "Audio settings can be adjusted separately in each training section.", fields: [
    {id:"globalVolume",label:"Preferred volume",type:"select",options:["Muted","Low","Medium","High"],default:"Low"},
    {id:"spokenCoaching",label:"Spoken coaching",type:"toggle"},
    {id:"soundCues",label:"Sound cues",type:"toggle",default:true},
    {id:"vibration",label:"Vibration cues",type:"toggle"},
    {id:"discreetAudio",label:"Use discreet audio mode",type:"toggle"}
  ]},
  { title: "Privacy and security", intro: "Your information stays on this device by default. Locks can be configured later in Settings.", fields: [
    {id:"appLock",label:"I may want an app lock",type:"toggle"},
    {id:"privateSectionLocks",label:"I may want separate private-section locks",type:"toggle"},
    {id:"discreetMode",label:"Use discreet mode for private sections",type:"toggle",default:true},
    {id:"concealPreviews",label:"Conceal sensitive previews",type:"toggle",default:true}
  ]}
];

let currentScreen = "home";
const screenHistory = [];
let stepIndex = 0;
let setupData = {};
let setupComplete = false;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function fieldMarkup(field) {
  const value = setupData[field.id] ?? field.default ?? "";
  const label = `<label for="field-${field.id}">${field.label}</label>`;
  if (field.type === "checks") {
    const selected = Array.isArray(value) ? value : [];
    return `<fieldset class="field-group"><legend>${field.label}</legend><div class="check-grid">${field.options.map(option => `<label class="check-option"><input type="checkbox" name="${field.id}" value="${escapeHtml(option)}" ${selected.includes(option)?"checked":""}><span>${escapeHtml(option)}</span></label>`).join("")}</div></fieldset>`;
  }
  if (field.type === "toggle") {
    return `<label class="toggle-option"><input id="field-${field.id}" type="checkbox" data-field="${field.id}" ${value===true?"checked":""}><span>${field.label}</span></label>`;
  }
  if (field.type === "select") {
    return `<div class="field">${label}<select id="field-${field.id}" data-field="${field.id}"><option value="">Choose if you wish</option>${field.options.map(option => `<option value="${escapeHtml(option)}" ${value===option?"selected":""}>${escapeHtml(option)}</option>`).join("")}</select></div>`;
  }
  if (field.type === "textarea") {
    return `<div class="field">${label}<textarea id="field-${field.id}" data-field="${field.id}" rows="3" placeholder="${escapeHtml(field.placeholder||"")}">${escapeHtml(value)}</textarea></div>`;
  }
  return `<div class="field">${label}<input id="field-${field.id}" data-field="${field.id}" type="${field.type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(field.placeholder||"")}" ${field.type==="number"?'min="1" max="120"':''}></div>`;
}
function captureStep() {
  const step = steps[stepIndex];
  for (const field of step.fields) {
    if (field.type === "checks") {
      setupData[field.id] = [...main.querySelectorAll(`input[name="${field.id}"]:checked`)].map(input => input.value);
    } else if (field.type === "toggle") {
      setupData[field.id] = main.querySelector(`[data-field="${field.id}"]`)?.checked ?? false;
    } else {
      setupData[field.id] = main.querySelector(`[data-field="${field.id}"]`)?.value ?? "";
    }
  }
}
async function saveDraft() {
  await putRecord("settings", {id:"setupDraft", value:setupData, updatedAt:new Date().toISOString()});
}
function renderOnboarding() {
  nav.hidden = true;
  const backButton=document.querySelector("#screen-back");if(backButton)backButton.hidden=true;
  const step = steps[stepIndex];
  const percent = Math.round(((stepIndex + 1) / (steps.length + 1)) * 100);
  main.innerHTML = `
    <section class="setup-wrap" aria-labelledby="setup-title">
      <div class="setup-top"><p class="eyebrow">PERSONAL SETUP · STEP ${stepIndex+1} OF ${steps.length}</p><div class="progress-track"><span style="width:${percent}%"></span></div></div>
      <h2 id="setup-title">${step.title}</h2><p class="muted">${step.intro}</p>
      <form id="setup-form" class="setup-form">${step.fields.map(fieldMarkup).join("")}
        <div class="setup-actions">
          <button class="button secondary" type="button" id="setup-back" ${stepIndex===0?"disabled":""}>Back</button>
          <button class="button primary" type="submit">${stepIndex===steps.length-1?"Review setup":"Continue"}</button>
        </div>
        <button class="text-button" type="button" id="setup-skip">Skip optional fields</button>
      </form>
      <p id="setup-save-status" class="muted small-copy" role="status" aria-live="polite"></p><p class="privacy-note"><span aria-hidden="true">●</span> Saved on this device. You can edit these choices later.</p>
    </section>`;
  document.querySelector("#setup-form").addEventListener("submit", async event => {
    event.preventDefault();
    captureStep();
    const submit=event.currentTarget.querySelector('[type="submit"]');
    const status=document.querySelector("#setup-save-status");
    submit.disabled=true;
    try {
      await saveDraft();
      if (stepIndex < steps.length-1) { stepIndex++; renderOnboarding(); }
      else renderReview();
    } catch(error) {
      submit.disabled=false;
      if(status)status.textContent="This step could not be saved. Your progress is still on screen; check device storage and try again.";
      console.error("Setup draft save:",error);
    }
  });
  document.querySelector("#setup-back").addEventListener("click", () => { if(stepIndex>0){captureStep();stepIndex--;renderOnboarding();} });
  document.querySelector("#setup-skip").addEventListener("click", async () => {
    captureStep();
    const skip=document.querySelector("#setup-skip"),status=document.querySelector("#setup-save-status");
    skip.disabled=true;
    try { await saveDraft(); if(stepIndex<steps.length-1){stepIndex++;renderOnboarding();}else renderReview(); }
    catch(error) { skip.disabled=false;if(status)status.textContent="This step could not be saved. Your choices remain on screen; check device storage and try again.";console.error("Setup draft save:",error); }
  });
}
function renderReview() {
  nav.hidden = true;
  const backButton=document.querySelector("#screen-back");if(backButton)backButton.hidden=true;
  const rows = steps.map(step => {
    const stepFields = step.fields.map(field => {
      const v = setupData[field.id];
      const display = Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v?"Yes":"No") : (v || "Not provided");
      return `<div class="review-row"><span>${escapeHtml(field.label)}</span><strong>${escapeHtml(display)}</strong></div>`;
    }).join("");
    return `<details class="review-group"><summary>${step.title}</summary>${stepFields}<button class="text-button edit-step" type="button" data-step="${steps.indexOf(step)}">Edit this section</button></details>`;
  }).join("");
  main.innerHTML = `<section class="setup-wrap"><p class="eyebrow">FINAL STEP</p><h2>Review your setup</h2><p class="muted">Check your choices before creating your personal configuration. You can change everything later.</p><div class="review-list">${rows}</div><div class="setup-actions"><button class="button secondary" id="review-back">Back</button><button class="button primary" id="finish-setup">Save and continue</button></div></section>`;
  document.querySelectorAll(".edit-step").forEach(button => button.addEventListener("click", () => { stepIndex=Number(button.dataset.step); renderOnboarding(); }));
  document.querySelector("#review-back").addEventListener("click", () => {stepIndex=steps.length-1;renderOnboarding();});
  document.querySelector("#finish-setup").addEventListener("click", async event => {
    const button=event.currentTarget;
    button.disabled=true;
    try {
      const completedAt=new Date().toISOString();
      await putRecords([
        {storeName:"settings",record:{id:"profile",value:setupData,updatedAt:completedAt}},
        {storeName:"settings",record:{id:"setupComplete",value:true,updatedAt:completedAt}}
      ]);
      setupComplete=true; showScreen("home");
    } catch(error) {
      button.disabled=false;
      let status=document.querySelector("#setup-save-status");
      if(!status){status=document.createElement("p");status.id="setup-save-status";status.className="muted small-copy";status.setAttribute("role","status");status.setAttribute("aria-live","polite");button.closest(".setup-wrap").append(status);}
      status.textContent="Your setup could not be completed. Your choices remain available; check device storage and try again.";
      console.error("Setup completion:",error);
    }
  });
}


function wireLocalDataControls() {
  const button=document.querySelector("#delete-all-app-data");
  const status=document.querySelector("#local-data-status");
  if(!button)return;
  button.addEventListener("click",async()=>{
    if(!window.confirm("Permanently delete all Optimum Form data on this device? This includes workouts, schedules, nutrition, progress, settings and all Personal Training records. Export a backup first if you may need this information."))return;
    if(!window.confirm("Final confirmation: this cannot be undone. Delete every local Optimum Form record now?"))return;
    button.disabled=true;
    if(status)status.textContent="Deleting local records…";
    try {
      await clearAllRecords();
      if(status)status.textContent="All local app records were deleted. Returning to initial setup…";
      window.location.reload();
    } catch(error) {
      button.disabled=false;
      if(status)status.textContent="Deletion could not be completed: "+error.message;
    }
  });
}


async function renderHomeReminders(root) {
 if(!root)return;
 if(!savedPreferences.scheduleReminders){root.innerHTML="";return;}
 const schedule=await getAllRecords("schedule");
 const trainingStatus=schedule.find(item=>item?.kind==="training-status")?.status||"active";
 const reminders=buildInAppScheduleReminders(schedule,trainingStatus,new Date(),60);
 const list=reminders.length?'<ul class="dashboard-agenda">'+reminders.map(item=>'<li><span><strong>'+escapeHtml(item.title)+'</strong><small>'+escapeHtml(item.category)+'</small></span><time>'+(item.minutesUntil===0?'Due now':'In '+item.minutesUntil+' min')+'</time></li>').join("")+'</ul>':'<p class="muted">No opted-in activities are due in the next hour.</p>';
 root.innerHTML='<section class="dashboard-panel home-reminder-panel"><div class="dashboard-panel-heading"><h3>Upcoming reminders</h3><span class="muted small-copy">In this app only</span></div>'+list+(trainingStatus==="paused"?'<p class="muted small-copy">Training reminders are paused by Sick / Away mode.</p>':'')+'<button class="text-button" type="button" data-go="schedule">Open schedule</button></section>';
}

function localDateKey(date=new Date()) {
  const year=date.getFullYear(),month=String(date.getMonth()+1).padStart(2,"0"),day=String(date.getDate()).padStart(2,"0");
  return year+"-"+month+"-"+day;
}
function dashboardNumber(value,digits=0) {
  return value==null||!Number.isFinite(Number(value))?"—":Number(value).toLocaleString(undefined,{maximumFractionDigits:digits});
}
async function renderDashboard(root) {
  const [schedule,workouts,nutrition]=await Promise.all([getAllRecords("schedule"),getAllRecords("workouts"),getAllRecords("nutrition")]);
  const today=localDateKey(),now=new Date(),weekAgo=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);
  const recentSessions=workouts.filter(item=>item.kind==="session"&&item.completedAt&&new Date(item.completedAt)>=weekAgo);
  const meals=nutrition.filter(item=>item.kind==="meal"&&item.date===today);
  const sumKnown=key=>{const values=meals.map(item=>item.values?.[key]).filter(value=>value!=null&&Number.isFinite(Number(value)));return values.length?values.reduce((sum,value)=>sum+Number(value),0):null;};
  const tomorrowDate=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1),tomorrow=localDateKey(tomorrowDate);
  const dayActivities=date=>schedule.filter(item=>item.kind==="activity"&&occurrence(item,date)).map(item=>({...item,...(item.occurrenceOverrides?.[localDateKey(date)]||{}),id:item.id})).sort((x,y)=>(x.time||"").localeCompare(y.time||""));
  const todayActivities=dayActivities(now),tomorrowActivities=dayActivities(tomorrowDate);
  const isCompleted=(item,dateKey)=>(item.completedDates||[]).includes(dateKey);
  const isSkipped=(item,dateKey)=>(item.skippedDates||[]).includes(dateKey);
  const outstandingToday=todayActivities.filter(item=>!isCompleted(item,today)&&!isSkipped(item,today));
  const renderDayActivities=(items,dateKey,emptyText)=>items.length?'<ul class="dashboard-agenda">'+items.map(item=>{const category=item.category==="kegel"?"kegel":item.category==="edging"||item.category==="personal"?"personal":item.category==="workout"||item.planId?"workout":"";const open=category?'<button type="button" class="text-button dashboard-open-training" data-dashboard-open-training="'+escapeHtml(item.id)+'" data-training-category="'+category+'" data-plan-id="'+escapeHtml(item.planId||"")+'">Open training</button>':"";const state=isCompleted(item,dateKey)?'<small class="dashboard-activity-state">Completed</small>':"";return '<li><span><strong>'+escapeHtml(item.title||"Scheduled activity")+'</strong><small>'+escapeHtml(item.category||"Personal")+'</small>'+state+open+'</span><time>'+(item.time?escapeHtml(item.time):"All day")+'</time></li>';}).join("")+'</ul>':'<p class="muted">'+emptyText+'</p>';
  const activityTabs='<section class="dashboard-panel dashboard-activities"><div class="dashboard-panel-heading"><h3>Daily activities</h3><button class="text-button" type="button" data-go="schedule">Open schedule</button></div><div class="schedule-view-toggle dashboard-activity-tabs" role="tablist" aria-label="Daily activities"><button type="button" class="button '+(dashboardActivityTab==="today"?"primary":"secondary")+'" role="tab" aria-selected="'+(dashboardActivityTab==="today")+'" data-dashboard-activity-tab="today">Today · Outstanding ('+outstandingToday.length+')</button><button type="button" class="button '+(dashboardActivityTab==="tomorrow"?"primary":"secondary")+'" role="tab" aria-selected="'+(dashboardActivityTab==="tomorrow")+'" data-dashboard-activity-tab="tomorrow">Upcoming day ('+tomorrowActivities.filter(item=>!isSkipped(item,tomorrow)).length+')</button></div><div role="tabpanel" class="dashboard-activity-panel">'+(dashboardActivityTab==="today"?renderDayActivities(outstandingToday,today,"You’re all caught up. No outstanding activities for today."):renderDayActivities(tomorrowActivities.filter(item=>!isSkipped(item,tomorrow)),tomorrow,"No activities are scheduled for tomorrow."))+'</div><p class="muted small-copy">'+(dashboardActivityTab==="today"?"Completed and skipped activities are hidden from this list.":tomorrowDate.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}))+'</p></section>';
  const trainingStatus=schedule.find(item=>item?.kind==="training-status")?.status||"active";
  const inAppReminders=savedPreferences.scheduleReminders?buildInAppScheduleReminders(schedule,trainingStatus,now,60):[];
  const remindersMarkup=savedPreferences.scheduleReminders?'<section class="dashboard-panel in-app-reminders"><div class="dashboard-panel-heading"><h3>Upcoming reminders</h3><span class="muted small-copy">In this app only</span></div>'+(inAppReminders.length?'<ul class="dashboard-agenda">'+inAppReminders.map(item=>'<li><span><strong>'+escapeHtml(item.title)+'</strong><small>'+escapeHtml(item.category)+'</small></span><time>'+(item.minutesUntil===0?'Due now':'In '+item.minutesUntil+' min')+'</time></li>').join('')+'</ul>':'<p class="muted">No enabled reminders are due in the next hour.</p>')+(trainingStatus==="paused"?'<p class="muted small-copy">Training reminders are paused by Sick / Away mode. Work, personal and nutrition reminders remain available.</p>':'')+'</section>':'';

  root.innerHTML='<section class="screen-content dashboard-screen"><p class="eyebrow">YOUR SNAPSHOT</p><h2>Dashboard</h2><p class="muted">A quick look at your saved activity. Your records stay on this device.</p><div class="dashboard-metrics"><article><span>Workouts · last 7 days</span><strong>'+recentSessions.length+'</strong></article><article><span>Meals logged today</span><strong>'+meals.length+'</strong></article><article><span>Calories today</span><strong>'+dashboardNumber(sumKnown("calories"))+'</strong><small>kcal</small></article><article><span>Protein today</span><strong>'+dashboardNumber(sumKnown("protein"),1)+'</strong><small>g</small></article></div>'+activityTabs+remindersMarkup+'<section class="dashboard-panel"><div class="dashboard-panel-heading"><h3>Weekly training recommendations</h3><button class="text-button" type="button" data-go="recommendations">View recommendations</button></div><p class="muted">Get a suggested weekly balance for workouts, Kegel training and Personal Training, then add it to your calendar when you are ready.</p></section><section class="dashboard-panel"><div class="dashboard-panel-heading"><h3>Today’s nutrition</h3><button class="text-button" type="button" data-go="nutrition">Open nutrition</button></div><p class="muted small-copy">'+(meals.length?meals.length+" meal entr"+(meals.length===1?"y":"ies")+" logged today.":"No meals logged today yet.")+' Unknown nutrient values are not estimated.</p></section><section class="dashboard-panel"><div class="dashboard-panel-heading"><h3>Training</h3><button class="text-button" type="button" data-go="workout">Open workout centre</button></div><p class="muted">'+(recentSessions.length?recentSessions.length+" completed workout session"+(recentSessions.length===1?"":"s")+" recorded in the last seven days.":"No completed workout sessions recorded in the last seven days.")+'</p><div class="dashboard-training-actions"><button class="button primary" type="button" data-dashboard-training="workout">Open Workout Centre</button><button class="button secondary" type="button" data-dashboard-training="kegel">Start Kegel session</button><button class="button secondary" type="button" data-dashboard-training="personal">Open Personal Training</button></div></section></section>';
  root.querySelectorAll("[data-dashboard-activity-tab]").forEach(button=>button.addEventListener("click",()=>{dashboardActivityTab=button.dataset.dashboardActivityTab==="tomorrow"?"tomorrow":"today";renderDashboard(root).then(()=>applyPageLayout(root,"dashboard")).catch(error=>console.error("Dashboard activity tab refresh:",error));}));
}

function runSectionRenderer(renderer,root,label,page) {
  if(!root)return;
  Promise.resolve().then(()=>renderer(root)).then(()=>page?applyPageLayout(page==="kegel"?main:root,page):undefined).catch(error=>{
    console.error(label+" failed to load:",error);
    root.innerHTML='<section class="feature-panel" role="alert"><h3>'+escapeHtml(label)+' could not be loaded</h3><p class="muted">Your saved information has not been intentionally changed. Return to Home and try again. If the problem continues, close and reopen Optimum Form.</p></section>';
  });
}

function showScreen(name, options={}) {
  if (["anatomy-atlas", "muscle-recovery", "rehabilitation"].includes(name)) {
    options = { ...options, initialTab: options.initialTab || (name === "muscle-recovery" ? "recovery" : name === "rehabilitation" ? "rehabilitation" : "atlas") };
    name = "anatomy-centre";
  }
  if(currentScreen&&currentScreen!==name)window.dispatchEvent(new CustomEvent("optimum-form-screen-change",{detail:{screen:name,previous:currentScreen}}));
  if(currentScreen==="progress"&&name!=="progress")lockProgressPhotoLibrary(main);
  if((currentScreen==="kegel"||currentScreen==="edging")&&name!==currentScreen)lockEdgingPrivacy();
  if(!options.fromBack&&currentScreen&&currentScreen!==name)screenHistory.push(currentScreen);
  currentScreen=name;
  main.dataset.currentScreen=name;
  const backButton=document.querySelector("#screen-back");if(backButton)backButton.hidden=name==="home";
  nav.hidden = ["workout","kegel"].includes(name);
  main.innerHTML = document.querySelector(`template[data-template="${name}"]`)?.innerHTML || "";
  main.focus({preventScroll:true});
  const announcement=document.querySelector("#app-announcements");
  const screenLabels={home:"Home",dashboard:"Dashboard",workout:"Workout Centre","recovery-readiness":"Recovery & Readiness Centre","muscle-recovery":"Muscle Recovery Map","rehabilitation":"Rehabilitation Centre","anatomy-atlas":"Anatomy Centre","anatomy-centre":"Anatomy Centre","self-defence":"Self-Defence & Martial Arts",kegel:"Personal Training",edging:"Private training section opened",goals:"Goals",nutrition:"Nutrition Centre",schedule:"My Schedule",progress:"My Progress",settings:"Settings", "ai-coach":"ChatGPT Coach Plan"};
  if(announcement)announcement.textContent=screenLabels[name]||"Screen opened";
  document.querySelectorAll(".nav-item").forEach(item => {
    const selected=item.dataset.go===name;
    item.classList.toggle("selected",selected);
    if(selected)item.setAttribute("aria-current","page");else item.removeAttribute("aria-current");
  });
  if(name==="home"){
    const root=main.querySelector("#home-reminders-root");
    renderHomeReminders(root).catch(error=>{if(root)root.innerHTML='<p class="muted">Reminders could not be loaded. Open your Schedule to review activities.</p>';console.error("Home reminders:",error);}).then(()=>renderHomeMuscleRecoveryWidget(main.querySelector("#home-muscle-recovery-widget-root"))).then(()=>applyPageLayout(main,"home"));
  }
  if(name==="dashboard"){
    const root=main.querySelector("#dashboard-root");
    renderDashboard(root).then(()=>applyPageLayout(root,"dashboard")).catch(error=>{if(root)root.innerHTML='<p class="muted">Your dashboard could not be loaded. Please try opening it again.</p>';console.error("Dashboard:",error);});
  }
  if(name==="workout") {const renderWorkoutWithLaunch=root=>renderWorkout(root,{planId:options.trainingLaunch?.planId,routinePlan:options.trainingLaunch?.routinePlan||null});runSectionRenderer(renderWorkoutWithLaunch,main.querySelector("#workout-root"),"Workout Centre","workout");}
  if(name==="self-defence") runSectionRenderer(renderSelfDefence,main.querySelector("#self-defence-root"),"Self-Defence & Martial Arts","self-defence");
  if(name==="recovery-readiness") runSectionRenderer(renderRecoveryReadiness,main.querySelector("#recovery-readiness-root"),"Recovery & Readiness Centre","recovery-readiness");
  if(name==="anatomy-centre") runSectionRenderer(root=>renderAnatomyCentre(root,options),main.querySelector("#anatomy-centre-root"),"Anatomy Centre");
  if(name==="kegel") {
    const kegelRoot=main.querySelector("#kegel-root"),personalRoot=main.querySelector("#personal-training-root");
    kegelRoot.__startMode=options.trainingLaunch?.startMode||null;
    runSectionRenderer(async root=>{await renderKegel(root);await renderEdging(personalRoot);if(options.trainingLaunch?.personalTraining)personalRoot?.scrollIntoView({behavior:"smooth",block:"start"});},kegelRoot,"Personal Training","kegel");
  }
  if(name==="edging") runSectionRenderer(renderEdging,main.querySelector("#edging-root"),"Personal Training");
  if(name==="recommendations") runSectionRenderer(renderRecommendations,main.querySelector("#recommendations-root"),"Recommendations","recommendations");
  if(name==="goals") runSectionRenderer(renderGoals,main.querySelector("#goals-root"),"Goals","goals");
  if(name==="schedule") {main.__onOpenTraining=activity=>{const category=activity.category==="kegel"?"kegel":activity.category==="edging"||activity.category==="personal"?"personal":"workout";const startMode=category==="kegel"?"strength":null;showScreen(category==="workout"?"workout":"kegel",{trainingLaunch:{planId:activity.planId||null,routinePlan:activity.routinePlan||null,startMode,personalTraining:category==="personal"}});};runSectionRenderer(root=>renderSchedule(root,{resetView:true}),main,"Schedule","schedule");}
  if(name==="nutrition") runSectionRenderer(renderNutrition,main.querySelector("#nutrition-root"),"Nutrition Centre","nutrition");
  if(name==="progress") runSectionRenderer(renderProgress,main,"My Progress","progress");
  if(name==="ai-coach") runSectionRenderer(renderAiCoach,main,"ChatGPT Coach Plan","ai-coach");
  if(name==="settings") runSectionRenderer(async()=>{
    wireSettings();
    await renderBackup(main.querySelector("#backup-root"));
    wireLocalDataControls();
    await applyPageLayout(main,"settings");
    document.querySelector("#edit-profile")?.addEventListener("click",async()=>{
      try{const saved=await getRecord("settings","profile");setupData=saved?.value||{};renderReview();}
      catch(error){console.error("Profile settings:",error);const status=document.querySelector("#settings-save-status");if(status)status.textContent="Your saved setup could not be loaded. Please try again.";}
    });
  },main,"Settings");
  main.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:"auto"});
}
document.addEventListener("click", event => {
  const back=event.target.closest("#screen-back");
  if(back){event.preventDefault();const previous=screenHistory.pop()||"home";showScreen(previous,{fromBack:true});return;}
  const trainingButton=event.target.closest("[data-dashboard-training]");
  if(trainingButton){event.preventDefault();const category=trainingButton.dataset.dashboardTraining;showScreen(category==="kegel"||category==="personal"?"kegel":"workout",{trainingLaunch:{startMode:category==="kegel"?"strength":null,personalTraining:category==="personal"}});return;}
  const scheduledTraining=event.target.closest("[data-dashboard-open-training]");
  if(scheduledTraining){event.preventDefault();const category=scheduledTraining.dataset.trainingCategory;showScreen(category==="workout"?"workout":"kegel",{trainingLaunch:{planId:scheduledTraining.dataset.planId||null,startMode:category==="kegel"?"strength":null,personalTraining:category==="personal"}});return;}
  const button=event.target.closest("[data-go]");
  if(button){event.preventDefault();showScreen(button.dataset.go);}
});

window.addEventListener("optimum-form-goals-updated",()=>{if(currentScreen==="recommendations"){const root=main.querySelector("#recommendations-root");if(root)renderRecommendations(root).catch(error=>console.error("Recommendations refresh after goals update:",error));}});
window.addEventListener("optimum-form-schedule-updated",()=>{if(currentScreen==="dashboard"){const root=main.querySelector("#dashboard-root");if(root)renderDashboard(root).catch(error=>console.error("Dashboard refresh after schedule update:",error));}});

function refreshVisibleHomeAndDashboard() {
 if(document.visibilityState!=="visible")return;
 if(currentScreen==="home"){
  const root=main.querySelector("#home-reminders-root");
  if(root)renderHomeReminders(root).catch(error=>{root.innerHTML='<p class="muted">Reminders could not be refreshed. Open your Schedule to review activities.</p>';console.error("Home reminder refresh:",error);});
  const recoveryRoot=main.querySelector("#home-muscle-recovery-widget-root");
  if(recoveryRoot)renderHomeMuscleRecoveryWidget(recoveryRoot);
 }
 if(currentScreen==="dashboard"){
  const root=main.querySelector("#dashboard-root");
  if(root)renderDashboard(root).then(()=>applyPageLayout(root,"dashboard")).catch(error=>{root.innerHTML='<p class="muted">Your dashboard could not be refreshed. Please try opening it again.</p>';console.error("Dashboard refresh:",error);});
 }
}
document.addEventListener("visibilitychange",refreshVisibleHomeAndDashboard);
window.addEventListener("pageshow",refreshVisibleHomeAndDashboard);


async function start() {
  try {
    const [complete,draft,profile]=await Promise.all([
      getRecord("settings","setupComplete"),getRecord("settings","setupDraft"),getRecord("settings","profile")
    ]);
    setupComplete=Boolean(complete?.value);
    await loadPreferences();
    setupData=draft?.value || profile?.value || {};
    if(!setupComplete){renderOnboarding();return;}
    showScreen("home");
  } catch(error) {
    main.innerHTML=`<section class="setup-wrap"><h2>Storage is unavailable</h2><p class="muted">${escapeHtml(error.message)} Please open Optimum Form in a supported browser and try again.</p></section>`;
  }
}
start();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.error("Offline setup:",error)));
}
