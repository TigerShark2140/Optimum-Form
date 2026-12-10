import { getRecord, putRecord } from "../core/database.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const goalChoices=["Build muscle","Strength","Endurance","Agility","Flexibility","Balance","General fitness","Weight management","Recovery","Exercise abilities","Nutrition"];
const id=()=>globalThis.crypto?.randomUUID?.()||"goal-"+Date.now()+"-"+Math.random().toString(16).slice(2);
function heightInMetres(value){
 const raw=String(value??"").trim().toLowerCase();
 if(!raw)return null;
 const cm=raw.match(/(\d+(?:\.\d+)?)\s*cm/);
 if(cm)return Number(cm[1])/100;
 const metres=raw.match(/(\d+(?:\.\d+)?)\s*m(?:etres?)?$/);
 if(metres)return Number(metres[1]);
 const feet=raw.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s*(\d+(?:\.\d+)?)?\s*(?:in|inches|")?/);
 if(feet)return (Number(feet[1])*12+Number(feet[2]||0))*0.0254;
 const inches=raw.match(/(\d+(?:\.\d+)?)\s*(?:in|inches|")/);
 if(inches)return Number(inches[1])*0.0254;
 const number=Number(raw);
 return Number.isFinite(number)&&number>0?number/100:null;
}
function weightInKg(value,unit){
 const raw=String(value??"").trim().toLowerCase();
 if(!raw)return null;
 const number=Number(raw.replace(/[^\d.\-]/g,""));
 if(!Number.isFinite(number)||number<=0)return null;
 if(/lb|lbs|pound/.test(raw)||(!/kg/.test(raw)&&unit==="lb"))return number*0.45359237;
 return number;
}
function formatWeight(kg,unit){
 const value=unit==="lb"?kg/0.45359237:kg;
 return Math.round(value*10)/10+" "+(unit==="lb"?"lb":"kg");
}
function healthyRange(profile){
 const age=Number(profile.age),metres=heightInMetres(profile.height);
 if(!Number.isFinite(age)||age<18||age>120||!metres||metres<1.2||metres>2.3)return null;
 return {low:18.5*metres*metres,high:24.9*metres*metres};
}
function goalRowsMarkup(goals){
 return goals.map((goal,index)=>'<article class="tracked-goal" data-goal-row="'+esc(goal.id)+'"><div class="tracked-goal-title"><strong>'+esc(goal.name)+'</strong><span class="muted small-copy">Priority '+esc(goal.priority||index+1)+'</span></div><label>Current<input type="text" maxlength="80" data-goal-current="'+esc(goal.id)+'" value="'+esc(goal.current||"")+'" placeholder="Current level"></label><label>Target<input type="text" maxlength="80" data-goal-target="'+esc(goal.id)+'" value="'+esc(goal.target||"")+'" placeholder="Target"></label><label>Priority<select data-goal-priority="'+esc(goal.id)+'">'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(goal.priority||index+1)===n?"selected":"")+'>'+n+(n===1?" · Highest":n===5?" · Lowest":"")+'</option>').join("")+'</select></label><label class="toggle-option"><input type="checkbox" data-goal-paused="'+esc(goal.id)+'" '+(goal.paused?"checked":"")+'><span>Paused</span></label><button class="text-button" type="button" data-goal-remove="'+esc(goal.id)+'">Remove</button></article>').join("");
}
function seededGoals(profile){
 if(Array.isArray(profile.goalTracking))return profile.goalTracking;
 return (Array.isArray(profile.goals)?profile.goals:[]).map((name,index)=>({id:id(),name,priority:index+1,paused:false,target:"",current:""}));
}
export async function renderGoals(root){
 const saved=await getRecord("settings","profile");
 const profile={...(saved?.value||{})};
 let goals=seededGoals(profile);
 const unit=profile.goalWeightUnit||(/lb/i.test(profile.weight||"")?"lb":"kg");
 const range=healthyRange(profile);
 const currentWeight=weightInKg(profile.weight,unit);
 const rangeMarkup=range?'<div class="goal-weight-range"><strong>'+formatWeight(range.low,unit)+' – '+formatWeight(range.high,unit)+'</strong><span>General adult BMI reference range (18.5–24.9)</span></div>':'<p class="muted small-copy">Enter a valid height and an age of 18 or older to see the general adult reference range.</p>';
 const goalRows=goalRowsMarkup(goals);
 root.innerHTML='<section class="screen-content goals-screen"><p class="eyebrow">YOUR PERSONAL TARGETS</p><h2>Goals</h2><p class="muted">Keep your measurements, health reference and performance targets together. You can update these at any time.</p><form id="goals-form"><section class="feature-panel"><h3>Personal statistics</h3><p class="muted small-copy">These details are optional. They are saved locally on this device.</p><div class="goals-form-grid"><label>Age (years)<input name="age" type="number" min="1" max="120" value="'+esc(profile.age||"")+'" placeholder="Age"></label><label>Height<input name="height" type="text" value="'+esc(profile.height||"")+'" placeholder="e.g. 178 cm or 5 ft 10 in"></label><label>Current weight<input name="weight" type="text" value="'+esc(profile.weight||"")+'" placeholder="e.g. 86 kg or 190 lb"></label><label>Sex for relevant calculations<select name="sex"><option value="">Not provided</option>'+["Male","Female","Other / self-describe","Prefer not to say"].map(x=>'<option '+(profile.sex===x?"selected":"")+'>'+x+'</option>').join("")+'</select></label><label>Daily activity level<select name="activityLevel"><option value="">Choose activity level</option>'+[["sedentary","Mostly sitting"],["light","Light activity"],["moderate","Moderately active"],["active","Very active"],["very-active","Extremely active / hard training"]].map(([value,label])=>'<option value="'+value+'" '+(profile.activityLevel===value?"selected":"")+'>'+label+'</option>').join("")+'</select></label></div><div class="goal-reference"><h4>Healthy-weight reference</h4><div id="goal-range-display">'+rangeMarkup+'</div><p class="muted small-copy">This is a broad screening estimate, not a personal prescription. BMI does not distinguish muscle from fat and can be misleading for muscular or athletic people. A clinician can help interpret it alongside body composition and health history.</p></div></section><section class="feature-panel"><h3>Weight goal</h3><div class="goals-form-grid"><label>Goal weight<input name="goalWeight" type="number" min="1" max="500" step="0.1" value="'+esc(profile.goalWeight||"")+'" placeholder="Your target"></label><label>Weight unit<select name="goalWeightUnit"><option value="kg" '+(unit==="kg"?"selected":"")+'>Kilograms (kg)</option><option value="lb" '+(unit==="lb"?"selected":"")+'>Pounds (lb)</option></select></label></div><p class="muted small-copy">'+(currentWeight?'Current weight is approximately '+formatWeight(currentWeight,unit)+'.':'Add your current weight above to compare it with your goal.')+'</p></section><section class="feature-panel"><h3>Performance and wellbeing</h3><p class="muted small-copy">Rate your current level and set a target. These are personal self-ratings, not medical or laboratory measurements.</p><div class="goal-rating-grid">'+[["energyLevel","targetEnergyLevel","Energy level"],["strengthLevel","targetStrengthLevel","Strength"],["enduranceLevel","targetEnduranceLevel","Endurance"],["agilityLevel","targetAgilityLevel","Agility"],["flexibilityLevel","targetFlexibilityLevel","Flexibility"]].map(([current,target,label])=>'<article><h4>'+label+'</h4><label>Current level (1–10)<input name="'+current+'" type="number" min="1" max="10" step="1" value="'+esc(profile[current]||"")+'" placeholder="1 to 10"></label><label>Goal level (1–10)<input name="'+target+'" type="number" min="1" max="10" step="1" value="'+esc(profile[target]||"")+'" placeholder="1 to 10"></label></article>').join("")+'</div><label class="goal-notes">Other goals or notes<textarea name="goalNotes" rows="3" maxlength="1500" placeholder="For example: improve agility, mobility, balance or daily energy.">'+esc(profile.goalNotes||"")+'</textarea></label></section><section class="feature-panel"><h3>Focus areas and priorities</h3><p class="muted small-copy">You can work toward several goals at once. Set priorities independently, or pause/remove a goal whenever your focus changes.</p><div id="tracked-goals-list">'+(goalRows||'<p class="muted">No focus areas added yet.</p>')+'</div><div class="goal-multi-select"><strong>Select one or more main goals</strong><p class="muted small-copy">Choose several goals together, then add them in one step.</p><div class="goal-choice-grid">'+goalChoices.map(x=>'<label><input type="checkbox" data-main-goal-choice value="'+esc(x)+'" '+(goals.some(goal=>goal.name.toLowerCase()===x.toLowerCase())?"checked":"")+'><span>'+esc(x)+'</span></label>').join("")+'</div><button class="button secondary" type="button" id="goal-add-button">Add selected goals</button></div><label class="goal-notes">Custom focus area<input id="goal-custom-input" type="text" maxlength="80" placeholder="Add another goal"></label><button class="button secondary" type="button" id="goal-add-custom">Add custom goal</button></section><button class="button primary" type="submit">Save my goals and statistics</button><p class="muted small-copy" id="goals-save-status" role="status" aria-live="polite">Changes are not saved until you tap Save.</p></form></section>';
 const list=root.querySelector("#tracked-goals-list");
 const drawGoals=()=>{list.innerHTML=goals.length?goalRowsMarkup(goals):'<p class="muted">No focus areas added yet.</p>';};
 const addGoal=name=>{const clean=String(name||"").trim();if(!clean||goals.some(g=>g.name.toLowerCase()===clean.toLowerCase()))return;goals.push({id:id(),name:clean,priority:goals.length+1,paused:false});drawGoals();};
 root.querySelector("#goal-add-button").addEventListener("click",()=>{root.querySelectorAll("[data-main-goal-choice]:checked").forEach(input=>addGoal(input.value));});
 root.querySelector("#goal-add-custom").addEventListener("click",()=>{const input=root.querySelector("#goal-custom-input");addGoal(input.value);input.value="";});
 list.addEventListener("input",event=>{const current=event.target.closest("[data-goal-current]");const target=event.target.closest("[data-goal-target]");if(current){const goal=goals.find(g=>g.id===current.dataset.goalCurrent);if(goal)goal.current=current.value;}if(target){const goal=goals.find(g=>g.id===target.dataset.goalTarget);if(goal)goal.target=target.value;}});
 list.addEventListener("change",event=>{const priority=event.target.closest("[data-goal-priority]");const paused=event.target.closest("[data-goal-paused]");if(priority){const goal=goals.find(g=>g.id===priority.dataset.goalPriority);if(goal)goal.priority=Number(priority.value);}if(paused){const goal=goals.find(g=>g.id===paused.dataset.goalPaused);if(goal)goal.paused=paused.checked;}});
 list.addEventListener("click",event=>{const button=event.target.closest("[data-goal-remove]");if(button){goals=goals.filter(g=>g.id!==button.dataset.goalRemove);drawGoals();}});
 const goalsForm=root.querySelector("#goals-form");
 const ageField=goalsForm.elements.age,heightField=goalsForm.elements.height,rangeNode=root.querySelector("#goal-range-display");
 const updateRange=()=>{const currentRange=healthyRange({age:ageField.value,height:heightField.value});const displayUnit=goalsForm.elements.goalWeightUnit.value;rangeNode.innerHTML=currentRange?'<div class="goal-weight-range"><strong>'+formatWeight(currentRange.low,displayUnit)+' – '+formatWeight(currentRange.high,displayUnit)+'</strong><span>General adult BMI reference range (18.5–24.9)</span></div>':'<p class="muted small-copy">Enter a valid height and an age of 18 or older to see the general adult reference range.</p>';};
 ageField.addEventListener("input",updateRange);heightField.addEventListener("input",updateRange);goalsForm.elements.goalWeightUnit.addEventListener("change",updateRange);
 goalsForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,status=root.querySelector("#goals-save-status"),button=form.querySelector('button[type="submit"]');
  const data=new FormData(form);
  const next={...profile};
  for(const key of ["age","height","weight","sex","activityLevel","goalWeight","goalWeightUnit","energyLevel","targetEnergyLevel","strengthLevel","targetStrengthLevel","enduranceLevel","targetEnduranceLevel","agilityLevel","targetAgilityLevel","flexibilityLevel","targetFlexibilityLevel","goalNotes"])next[key]=String(data.get(key)||"").trim();
  for(const key of ["age","goalWeight","energyLevel","targetEnergyLevel","strengthLevel","targetStrengthLevel","enduranceLevel","targetEnduranceLevel","agilityLevel","targetAgilityLevel","flexibilityLevel","targetFlexibilityLevel"]){if(next[key]!==""&&!Number.isFinite(Number(next[key]))){status.textContent="Please check the number entered for "+key+".";return;}}
  if(next.age!==""&&(Number(next.age)<1||Number(next.age)>120)){status.textContent="Age must be between 1 and 120.";return;}
  for(const key of ["energyLevel","targetEnergyLevel","strengthLevel","targetStrengthLevel","enduranceLevel","targetEnduranceLevel","agilityLevel","targetAgilityLevel","flexibilityLevel","targetFlexibilityLevel"])if(next[key]!==""&&(Number(next[key])<1||Number(next[key])>10)){status.textContent="Performance ratings must be between 1 and 10.";return;}
  next.goalTracking=goals.map((goal,index)=>({...goal,priority:Number(goal.priority)||index+1,current:String(goal.current||""),target:String(goal.target||"")}));
  next.goals=next.goalTracking.filter(goal=>!goal.paused).sort((a,b)=>a.priority-b.priority).map(goal=>goal.name);
  button.disabled=true;status.textContent="Saving your goals…";
  try{await putRecord("settings",{id:"profile",value:next,updatedAt:new Date().toISOString()});button.disabled=false;status.textContent="Your goals and statistics have been saved on this device.";window.dispatchEvent(new CustomEvent("optimum-form-goals-updated"));}
  catch(error){button.disabled=false;status.textContent="Your goals could not be saved. Your previous profile remains unchanged.";console.error("Goals save:",error);}
 });
}
