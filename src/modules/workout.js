import { getAllRecords, putRecord } from "../core/database.js";

const EXERCISES = [
{id:"push-up",name:"Push-up",category:"Calisthenics",muscles:"Chest, triceps, shoulders, core",technique:"Hands slightly wider than shoulders. Keep head, hips and heels aligned. Lower under control and press the floor away.",breathing:"Inhale lowering; exhale pressing up.",mistakes:"Sagging hips, flared elbows, shortened range.",safety:"Use a pain-free range. Stop for sharp wrist, shoulder or back pain.",easier:"Wall or elevated push-up.",harder:"Feet-elevated or slow-tempo push-up."},
{id:"squat",name:"Bodyweight squat",category:"Calisthenics",muscles:"Quadriceps, glutes, trunk",technique:"Stand about shoulder width. Sit hips down and back, keep knees tracking with toes, then stand smoothly.",breathing:"Inhale down; exhale standing.",mistakes:"Heels lifting, knees collapsing inward, forcing depth.",safety:"Use comfortable depth and stable footing.",easier:"Sit-to-stand from a chair.",harder:"Pause squat or split squat."},
{id:"reverse-lunge",name:"Reverse lunge",category:"Calisthenics",muscles:"Glutes, quadriceps, balance",technique:"Step one foot back, lower within a comfortable range, keep front foot planted, then return smoothly.",breathing:"Inhale lowering; exhale returning.",mistakes:"Narrow stance, unstable foot, dropping quickly.",safety:"Use support if needed; keep movement pain-free.",easier:"Supported shallow split squat.",harder:"Controlled longer range or pause."},
{id:"pull-up",name:"Pull-up",category:"Calisthenics",muscles:"Lats, upper back, biceps, grip",technique:"Use a secure bar and controlled grip. Pull until chin clears the bar, then lower smoothly.",breathing:"Exhale pulling; inhale lowering.",mistakes:"Kipping, shrugging excessively, dropping rapidly.",safety:"Verify bar security and avoid painful shoulder positions.",easier:"Foot-assisted or band-assisted pull-up.",harder:"Pause at top or slow eccentric."},
{id:"dead-bug",name:"Dead bug",category:"Calisthenics",muscles:"Deep abdominals, trunk stabilizers",technique:"Lie on your back with hips and knees bent. Brace gently and extend opposite arm and leg only as far as your back remains comfortable.",breathing:"Breathe steadily; exhale during extension.",mistakes:"Arching lower back or reaching beyond control.",safety:"Keep range small and pain-free.",easier:"Move one heel at a time.",harder:"Longer lever extension with control."},
{id:"band-row",name:"Resistance-band row",category:"Gym Equipment",muscles:"Mid-back, lats, biceps",technique:"Anchor band securely at chest height. Sit or stand tall, pull elbows toward ribs, then return with control.",breathing:"Exhale pulling; inhale returning.",mistakes:"Shrugging, leaning back, snapping band back.",safety:"Check band and anchor before each set.",easier:"Use a lighter band.",harder:"Increase resistance or slow return."},
{id:"dumbbell-row",name:"Dumbbell row",category:"Gym Equipment",muscles:"Lats, upper back, rear shoulders, biceps",technique:"Support one hand on a stable bench. Hinge with a neutral spine, row weight toward hip, lower slowly.",breathing:"Exhale rowing; inhale lowering.",mistakes:"Twisting, rounding back, jerking weight.",safety:"Choose a load you can control without back strain.",easier:"Lighter weight and stable support.",harder:"Pause at top or increase load gradually."},
{id:"glute-bridge",name:"Glute bridge",category:"Calisthenics",muscles:"Glutes, hamstrings",technique:"Lie with knees bent. Brace gently, press through feet and lift hips without arching the back.",breathing:"Exhale rising; inhale lowering.",mistakes:"Overarching back or pushing only through toes.",safety:"Use a comfortable range; stop if back pain occurs.",easier:"Short-range bridge.",harder:"Single-leg bridge when stable and pain-free."},
{id:"hip-hinge",name:"Hip-hinge drill",category:"Mobility & Recovery",muscles:"Hip extensors, trunk control",technique:"Stand with knees soft. Push hips back with a neutral spine, then return upright.",breathing:"Breathe naturally.",mistakes:"Turning it into a squat or rounding the back.",safety:"Keep range small and comfortable.",easier:"Practice facing a wall.",harder:"Use a dowel to check spine position."},
{id:"cat-cow",name:"Cat-cow mobility",category:"Mobility & Recovery",muscles:"Gentle spinal mobility",technique:"On hands and knees, slowly round your back, then gently move toward a comfortable extended position.",breathing:"Inhale into gentle extension; exhale rounding.",mistakes:"Forcing end ranges or moving quickly.",safety:"Keep it gentle and stop if symptoms worsen.",easier:"Smaller range or seated.",harder:"Pause briefly at each comfortable position."}
];
const STARTER = [
{id:"starter-full",name:"Bodyweight Full Body",goal:"General strength",equipment:"Bodyweight",exerciseIds:["push-up","squat","reverse-lunge","glute-bridge","dead-bug"],description:"A balanced starting template using simple bodyweight movements."},
{id:"starter-upper",name:"Upper Body Basics",goal:"Upper-body strength",equipment:"Bodyweight / pull-up bar",exerciseIds:["push-up","pull-up","band-row"],description:"A simple push-and-pull template. Use assisted variations when needed."},
{id:"starter-mobility",name:"Mobility & Recovery",goal:"Mobility",equipment:"Bodyweight",exerciseIds:["hip-hinge","cat-cow","glute-bridge"],description:"Gentle movement practice for lighter days; not a treatment for pain."}
];
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id = () => crypto.randomUUID ? crypto.randomUUID() : "wf-"+Date.now()+"-"+Math.random().toString(16).slice(2);
let notice = "";
let active = null;
let category = "All";

function planMarkup(p) {
 return '<article class="plan-card"><span class="pill">'+esc(p.goal || "Custom plan")+'</span><h3>'+esc(p.name)+'</h3><p class="muted small-copy">'+esc(p.description || p.exerciseIds.length+" exercises")+'</p><p class="muted small-copy">'+p.exerciseIds.length+' exercises · '+esc(p.equipment || "Flexible equipment")+'</p><div class="plan-actions"><button class="button secondary" data-plan-info="'+esc(p.id)+'">View plan</button><button class="button primary" data-plan-start="'+esc(p.id)+'">Start</button></div></article>';
}
function exerciseMarkup(ex) {
 return '<article class="exercise-card"><span class="pill">'+esc(ex.category)+'</span><h4>'+esc(ex.name)+'</h4><p class="muted small-copy">'+esc(ex.muscles)+'</p><button class="text-button" data-exercise-info="'+esc(ex.id)+'">View technique and safety</button></article>';
}
export async function renderWorkout(root) {
 const saved = await getAllRecords("workouts");
 const plans = STARTER.concat(saved.filter(x=>x.kind==="plan"));
 root.innerHTML = '<section class="screen-content workout-screen"><p class="eyebrow">TRAINING</p><h2>Workout Centre</h2><p class="muted">Choose a plan, explore exercise technique, or build a session of your own.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="workout-tabs"><button class="workout-tab selected" data-tab="plans">Plans</button><button class="workout-tab" data-tab="library">Exercise Library</button><button class="workout-tab" data-tab="builder">Create Plan</button></div><div id="workout-panel"></div><button class="button secondary workout-home" data-go="home">Back to Home</button></section>';
 const panel = root.querySelector("#workout-panel");
 const tabs = Array.from(root.querySelectorAll("[data-tab]"));
 function show(tab) {
  tabs.forEach(b=>b.classList.toggle("selected",b.dataset.tab===tab));
  if(tab==="plans") panel.innerHTML='<div class="section-heading"><h3>Recommended and saved plans</h3><p class="muted small-copy">Templates are starting points. Adjust them to your ability and equipment.</p></div><div class="plan-list">'+plans.map(planMarkup).join("")+'</div>';
  if(tab==="library") panel.innerHTML='<div class="section-heading"><h3>Exercise Library</h3><p class="muted small-copy">Technique, breathing, muscles, common mistakes and variations.</p></div><div class="filter-row">'+["All","Calisthenics","Gym Equipment","Mobility & Recovery"].map(x=>'<button class="filter-chip '+(category===x?"selected":"")+'" data-filter="'+esc(x)+'">'+esc(x)+'</button>').join("")+'</div><div class="exercise-list">'+EXERCISES.filter(x=>category==="All"||x.category===category).map(exerciseMarkup).join("")+'</div>';
  if(tab==="builder") panel.innerHTML='<div class="section-heading"><h3>Create a workout plan</h3><p class="muted small-copy">Choose exercises suited to your ability and equipment.</p></div><form id="plan-builder" class="plan-builder"><div class="field"><label for="plan-name">Plan name</label><input id="plan-name" maxlength="60" required placeholder="e.g. My upper body plan"></div><div class="field"><label for="plan-goal">Main goal</label><select id="plan-goal"><option>General fitness</option><option>Muscle development</option><option>Strength</option><option>Endurance</option><option>Agility</option><option>Mobility</option></select></div><fieldset class="field-group"><legend>Select exercises</legend><div class="builder-exercises">'+EXERCISES.map(x=>'<label class="check-option"><input type="checkbox" name="plan-exercise" value="'+esc(x.id)+'"><span>'+esc(x.name)+'</span></label>').join("")+'</div></fieldset><button class="button primary" type="submit">Save plan</button></form>';
 }
 show("plans");
 tabs.forEach(b=>b.addEventListener("click",()=>show(b.dataset.tab)));
 panel.addEventListener("click",async event=>{
  const f=event.target.closest("[data-filter]");
  if(f){category=f.dataset.filter;show("library");return;}
  const exButton=event.target.closest("[data-exercise-info]");
  if(exButton){const ex=EXERCISES.find(x=>x.id===exButton.dataset.exerciseInfo);if(ex)showDetail(root,ex.name,[["Muscles",ex.muscles],["Technique",ex.technique],["Breathing",ex.breathing],["Common mistakes",ex.mistakes],["Safety",ex.safety],["Easier variation",ex.easier],["Harder variation",ex.harder]]);return;}
  const pButton=event.target.closest("[data-plan-info]");
  if(pButton){const p=plans.find(x=>x.id===pButton.dataset.planInfo);if(p){const names=p.exerciseIds.map(x=>EXERCISES.find(e=>e.id===x)?.name).filter(Boolean);showDetail(root,p.name,[["Goal",p.goal],["Equipment",p.equipment],["Exercises",names.join(", ")],["About",p.description || "Custom workout plan"]]);}return;}
  const start=event.target.closest("[data-plan-start]");
  if(start){const p=plans.find(x=>x.id===start.dataset.planStart);if(p)startWorkout(root,p);}
 });
 panel.addEventListener("submit",async event=>{
  if(event.target.id!=="plan-builder")return;
  event.preventDefault();
  const name=root.querySelector("#plan-name").value.trim();
  const exerciseIds=Array.from(root.querySelectorAll('input[name="plan-exercise"]:checked')).map(x=>x.value);
  if(!name||!exerciseIds.length){notice="Enter a plan name and choose at least one exercise.";await renderWorkout(root);return;}
  await putRecord("workouts",{id:id(),kind:"plan",name:name,goal:root.querySelector("#plan-goal").value,equipment:"Varies",exerciseIds:exerciseIds,createdAt:new Date().toISOString()});
  notice="Your plan has been saved on this device.";await renderWorkout(root);
 });
}
function showDetail(root,title,rows){
 const overlay=document.createElement("div");overlay.className="detail-sheet";
 overlay.innerHTML='<div class="detail-sheet-inner" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><button class="detail-close" aria-label="Close">×</button><h3>'+esc(title)+'</h3>'+rows.map(x=>'<h4>'+esc(x[0])+'</h4><p>'+esc(x[1])+'</p>').join("")+'</div>';
 root.append(overlay);overlay.querySelector("button").addEventListener("click",()=>overlay.remove());overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
}
function startWorkout(root,plan){
 active={id:id(),kind:"session",planId:plan.id,planName:plan.name,startedAt:new Date().toISOString(),entries:plan.exerciseIds.map(x=>({exerciseId:x,sets:[]}))};
 renderSession(root);
}
function renderSession(root){
 const minutes=Math.floor((Date.now()-new Date(active.startedAt).getTime())/60000);
 root.innerHTML='<section class="screen-content active-workout"><p class="eyebrow">ACTIVE SESSION</p><h2>'+esc(active.planName)+'</h2><p class="muted">Elapsed time: '+minutes+' min · Record actual sets as you complete them.</p><div class="session-exercises">'+active.entries.map((entry,index)=>{
  const ex=EXERCISES.find(x=>x.id===entry.exerciseId);
  return '<article class="session-exercise"><h3>'+esc(ex?ex.name:"Exercise")+'</h3><div>'+entry.sets.map((s,i)=>'<p class="set-line">Set '+(i+1)+': '+s.reps+' reps'+(s.load?' · '+s.load+' '+esc(s.unit):"")+'</p>').join("")+'</div><form class="set-entry" data-entry="'+index+'"><label>Reps<input name="reps" type="number" min="0" max="999" required placeholder="Reps"></label><label>Load optional<input name="load" type="number" min="0" step="0.5" placeholder="Weight"></label><label>Unit<select name="unit"><option>kg</option><option>lb</option></select></label><button class="button secondary" type="submit">Log set</button></form></article>';
 }).join("")+'</div><div class="session-actions"><button class="button secondary" id="discard-session">Discard</button><button class="button primary" id="finish-session">Finish and save</button></div><p class="muted small-copy">Only completed sessions are saved. Leaving this screen before finishing discards this session.</p></section>';
 root.querySelectorAll(".set-entry").forEach(form=>form.addEventListener("submit",event=>{
  event.preventDefault();const data=new FormData(form),index=Number(form.dataset.entry);
  active.entries[index].sets.push({reps:Number(data.get("reps")),load:data.get("load")?Number(data.get("load")):null,unit:data.get("unit"),loggedAt:new Date().toISOString()});renderSession(root);
 }));
 root.querySelector("#discard-session").addEventListener("click",()=>{active=null;notice="Session discarded.";renderWorkout(root);});
 root.querySelector("#finish-session").addEventListener("click",async()=>{
  active.completedAt=new Date().toISOString();active.durationMinutes=Math.max(0,Math.round((new Date(active.completedAt)-new Date(active.startedAt))/60000));active.totalSets=active.entries.reduce((n,x)=>n+x.sets.length,0);active.notes="";
  await putRecord("workouts",active);active=null;notice="Workout saved to your local history.";await renderWorkout(root);
 });
}
