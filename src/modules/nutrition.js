import { getAllRecords, getRecord, putRecord, deleteRecord } from "../core/database.js";
import { FOOD_DATABASE, FOOD_DATABASE_SOURCE, searchFoodDatabase } from "../data/foods.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const localDate = () => { const d=new Date(); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
const fields = ["calories","protein","carbs","fat","fibre","water","calcium","iron","potassium","sodium","magnesium","vitaminC","vitaminD","vitaminB12","folate"];
const labels = {calories:"Calories (kcal)",protein:"Protein (g)",carbs:"Carbohydrates (g)",fat:"Fat (g)",fibre:"Fibre (g)",water:"Water (ml)",calcium:"Calcium (mg)",iron:"Iron (mg)",potassium:"Potassium (mg)",sodium:"Sodium (mg)",magnesium:"Magnesium (mg)",vitaminC:"Vitamin C (mg)",vitaminD:"Vitamin D (µg)",vitaminB12:"Vitamin B12 (µg)",folate:"Folate (µg)"};
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;

export function summarizeNutritionPeriod(period) {
 const days=new Set(period.map(item=>item.date)).size;
 const values={},averageDays={},averages={};
 for(const key of fields){
  const known=period.filter(item=>item.values?.[key]!=null&&Number.isFinite(Number(item.values[key])));
  const total=known.reduce((sum,item)=>sum+Number(item.values[key]),0);
  const dates=new Set(known.map(item=>item.date)).size;
  values[key]=known.length?total:null;
  averageDays[key]=dates;
  averages[key]=dates?total/dates:null;
 }
 return {days,values,averageDays,averages};
}

function heightInMetres(value){
 const raw=String(value??"").trim().toLowerCase();if(!raw)return null;
 const cm=raw.match(/(\d+(?:\.\d+)?)\s*cm/);if(cm)return Number(cm[1])/100;
 const metres=raw.match(/(\d+(?:\.\d+)?)\s*m(?:etres?)?$/);if(metres)return Number(metres[1]);
 const feet=raw.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s*(\d+(?:\.\d+)?)?\s*(?:in|inches|")?/);if(feet)return (Number(feet[1])*12+Number(feet[2]||0))*0.0254;
 const inches=raw.match(/(\d+(?:\.\d+)?)\s*(?:in|inches|")/);if(inches)return Number(inches[1])*0.0254;
 const n=Number(raw);return Number.isFinite(n)&&n>0?n/100:null;
}
function weightInKg(value,unit){
 const raw=String(value??"").trim().toLowerCase();if(!raw)return null;
 const amount=Number(raw.replace(/[^\d.\-]/g,""));if(!Number.isFinite(amount)||amount<=0)return null;
 return /lb|lbs|pound/.test(raw)||(!/kg/.test(raw)&&unit==="lb")?amount*0.45359237:amount;
}
function nutritionRecommendations(profile){
 const age=Number(profile.age),height=heightInMetres(profile.height),weight=weightInKg(profile.weight,profile.goalWeightUnit||(/lb/i.test(profile.weight||"")?"lb":"kg"));
 const sex=profile.sex,activity={sedentary:1.2,light:1.375,moderate:1.55,active:1.725,"very-active":1.9}[profile.activityLevel];
 const goals=(Array.isArray(profile.goals)?profile.goals:[]).map(x=>String(x).toLowerCase());
 const muscle=goals.some(x=>x.includes("muscle")),strength=goals.some(x=>x.includes("strength")),endurance=goals.some(x=>x.includes("endurance")),weightManagement=goals.some(x=>x.includes("weight management"));
 if(!weight)return {ready:false,message:"Add your current weight in Goals to calculate personalized nutrient ranges."};
 const protein=[Math.round(weight*(muscle||strength||weightManagement?1.6:endurance?1.4:1.2)),Math.round(weight*(muscle||strength?2:endurance?1.8:1.6))];
 const carbs=(endurance?[4.5,6]:muscle||strength?[3.5,5]:weightManagement?[2.5,4]:[3,4.5]).map(x=>Math.round(weight*x));
 const fat=[Math.round(weight*.8),Math.round(weight)];
 const water=[Math.round(weight*.03*100)/100,Math.round(weight*.035*100)/100].map(x=>Math.round(x*1000/50)*50);
 let calories=null,calorieNote="Add age, height, sex used for the estimate, and activity level in Goals for an energy estimate.";
 if(Number.isFinite(age)&&age>=18&&age<=100&&height&&height>=1.2&&height<=2.3&&activity&&(sex==="Male"||sex==="Female")){
  const bmr=10*weight+6.25*height*100-5*age+(sex==="Male"?5:-161);
  const adjustment=muscle&&!weightManagement?150:weightManagement&&!muscle?-250:0;
  calories=Math.round((bmr*activity+adjustment)/50)*50;
  calorieNote=muscle&&weightManagement?"Estimated maintenance intake as a starting point for body recomposition.":muscle?"A small estimated surplus to support muscle gain.":weightManagement?"A modest estimated deficit for gradual weight change.":"Estimated maintenance energy.";
 }
 return {ready:true,protein,carbs,fat,water,calories,fibre:calories?Math.round(calories/1000*14):null,calorieNote,goalSummary:goals.length?goals.join(", "):"General fitness (no main goals selected)"};
}
function recommendationMarkup(result){
 if(!result.ready)return '<section class="nutrition-recommendations feature-panel"><h3>Recommended daily nutrition intake</h3><p class="muted small-copy">'+esc(result.message)+'</p><p class="small-copy">Complete your personal statistics and select your goals in Goals to unlock tailored recommendations.</p></section>';
 const item=(label,value,unit)=>'<article><span>'+label+'</span><strong>'+value+' '+unit+'</strong></article>';
 return '<section class="nutrition-recommendations feature-panel"><p class="eyebrow">BASED ON YOUR GOALS & CURRENT STATS</p><h3>Recommended daily nutrition intake</h3><p class="muted small-copy">Main goals: '+esc(result.goalSummary)+'. Ranges are starting estimates, not strict limits.</p><div class="nutrition-recommendation-grid">'+(result.calories?item("Energy",result.calories,"kcal"):'<article><span>Energy</span><strong>Not enough data</strong></article>')+item("Protein",result.protein[0]+"–"+result.protein[1],"g")+item("Carbohydrates",result.carbs[0]+"–"+result.carbs[1],"g")+item("Fat",result.fat[0]+"–"+result.fat[1],"g")+(result.fibre?item("Fibre",result.fibre,"g"):"")+item("Water / fluids",result.water[0]+"–"+result.water[1],"ml")+'</div><p class="muted small-copy">'+esc(result.calorieNote)+' Fluid needs rise with heat and sweating; food also contributes to total water intake.</p><button class="button secondary" type="button" id="nutrition-use-recommendations">Use these as my daily tracker targets</button><p class="muted small-copy">Estimates use your entered weight, age, height, sex selection and activity level. Protein and carbohydrate ranges respond to your selected goals. These are not medical prescriptions.</p></section>';
}

let selectedDate=localDate(), notice="";

export async function renderNutrition(root) {
 const [records,targetRecord]=await Promise.all([getAllRecords("nutrition"),getRecord("nutrition","daily-targets")]);
 const profileRecord=await getRecord("settings","profile"),profile=profileRecord?.value||{},recommendations=nutritionRecommendations(profile);
 const meals=records.filter(x=>x.kind==="meal"&&x.date===selectedDate).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
 const savedFoods=records.filter(x=>x.kind==="saved-food").sort((a,b)=>a.name.localeCompare(b.name));
 const selected=new Date(selectedDate+"T12:00:00"),monday=new Date(selected);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
 const weekStart=monday.toISOString().slice(0,10),weekEnd=new Date(monday.getTime()+6*86400000).toISOString().slice(0,10);
 const monthStart=selectedDate.slice(0,7)+"-01",monthEnd=new Date(selected.getFullYear(),selected.getMonth()+1,0,12).toISOString().slice(0,10);
 const aggregate=(start,end)=>summarizeNutritionPeriod(records.filter(x=>x.kind==="meal"&&x.date>=start&&x.date<=end));
 const weekly=aggregate(weekStart,weekEnd),monthly=aggregate(monthStart,monthEnd);
 const periodSummary=(label,data)=>'<details class="nutrition-period"><summary>'+label+' · '+data.days+' day(s) logged</summary><div class="nutrition-period-grid">'+fields.map(key=>'<div><span>'+esc(labels[key])+'</span><strong>'+(data.values[key]==null?"—":Math.round(data.values[key]*10)/10)+'</strong><small class="muted">'+(data.averages[key]==null?"No recorded values":Math.round(data.averages[key]*10)/10+" avg / day · "+data.averageDays[key]+" day(s)")+'</small></div>').join("")+'</div><p class="muted small-copy">Totals are for the full period. Each average uses only days where that nutrient was recorded.</p></details>';
 const targets=targetRecord?.values||{};
 const totals=Object.fromEntries(fields.map(key=>{const known=meals.map(meal=>meal.values?.[key]).filter(value=>value!=null&&Number.isFinite(Number(value)));return [key,known.length?known.reduce((sum,value)=>sum+Number(value),0):null];}));
 const summary=fields.map(key=>{const goal=number(targets[key]),total=totals[key],remaining=goal>0&&total!=null?goal-total:null;return '<div class="nutrition-total"><span>'+esc(labels[key])+'</span><strong>'+(total==null?'—':Math.round(total*10)/10)+(goal>0?' / '+goal:'')+'</strong>'+(remaining!==null?'<small class="muted">'+(remaining>=0?Math.round(remaining*10)/10+' remaining':Math.abs(Math.round(remaining*10)/10)+' over target')+'</small>':'<small class="muted">No target set</small>')+'</div>';}).join("");
 const nutrientInputs=fields.map(key=>'<label>'+esc(labels[key])+'<input name="'+key+'" type="number" min="0" step="any" placeholder="Unknown / not entered"></label>').join("");
 root.innerHTML='<section class="nutrition-centre"><div class="section-heading"><h3>Daily nutrient tracker</h3><p class="muted small-copy">Record nutrients by meal. Unknown values can be left blank; estimates are never filled in automatically.</p></div>'+recommendationMarkup(recommendations)+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="nutrition-date"><label for="nutrition-date">Day</label><input id="nutrition-date" type="date" value="'+selectedDate+'"></div><h4>Daily totals</h4><div class="nutrition-summary">'+summary+'</div>'+periodSummary("This week",weekly)+periodSummary("This month",monthly)+'<form id="nutrition-targets-form" class="nutrition-form"><h4>Daily targets (optional)</h4><p class="muted small-copy">Set only the targets you want to track. These are personal reference goals, not medical prescriptions.</p><div class="nutrition-fields">'+fields.map(key=>'<label>'+esc(labels[key])+'<input name="'+key+'" type="number" min="0" step="any" value="'+(targets[key]??"")+'" placeholder="No target"></label>').join("")+'</div><button class="button secondary" type="submit">Save daily targets</button></form><section class="nutrition-form nutrition-food-search"><h4>Offline food search</h4><p class="muted small-copy">Search generic reference foods. Values are per 100 g; match the raw or cooked state shown. Packaged-food labels may differ.</p><label>Find a food<input id="nutrition-food-query" type="search" placeholder="Search foods (e.g. banana, oats)"></label><label>Food<select id="nutrition-food-select"><option value="">Choose a food</option>'+FOOD_DATABASE.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("")+'</select></label><label>Amount (g)<input id="nutrition-food-grams" type="number" min="1" max="5000" step="1" value="100"></label><label class="nutrition-save-choice"><input id="nutrition-food-save" type="checkbox"> Save this amount as a reusable food</label><button id="nutrition-add-catalogue" class="button secondary" type="button" disabled>Add selected food</button><p class="muted small-copy">Source: '+esc(FOOD_DATABASE_SOURCE)+'. Unavailable nutrients remain blank.</p></section><form id="nutrition-meal-form" class="nutrition-form"><h4>Add a meal or food</h4>'+(savedFoods.length?'<label>Use a saved food or meal<select id="nutrition-saved-select"><option value="">Enter new details</option>'+savedFoods.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("")+'</select></label>':'')+'<label>Meal / food name<input name="name" maxlength="70" required placeholder="e.g. Breakfast, chicken and rice"></label><label>Food details (optional)<textarea name="description" rows="2" maxlength="300" placeholder="Foods and serving details"></textarea></label><label>Number of servings<input name="servings" type="number" min="0.01" max="100" step="any" value="1" required></label><p class="muted small-copy">Enter nutrient values for one serving. The serving amount is applied when this meal is logged.</p><div class="nutrition-fields">'+nutrientInputs+'</div><label class="nutrition-save-choice"><input name="saveFood" type="checkbox"> Save this as a reusable food / meal</label><button class="button primary" type="submit">Save meal to this day</button></form><section class="nutrition-saved"><h4>Saved foods and meals</h4>'+(savedFoods.length?'<div class="nutrition-meal-list">'+savedFoods.map(food=>'<article class="nutrition-meal"><div><strong>'+esc(food.name)+'</strong><p class="muted small-copy">Per serving · '+fields.filter(key=>food.values?.[key]!=null).map(key=>esc(labels[key].split(" (")[0])+': '+esc(food.values[key])).join(' · ')+'</p></div><button class="button text-button" type="button" data-delete-food="'+esc(food.id)+'" aria-label="Delete saved '+esc(food.name)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">Save a food or meal above to reuse its nutrient values.</p>')+'</section><h4>Meals for this day</h4>'+(meals.length?'<div class="nutrition-meal-list">'+meals.map(meal=>'<article class="nutrition-meal"><div><strong>'+esc(meal.name)+'</strong>'+(meal.description?'<p class="muted small-copy">'+esc(meal.description)+'</p>':'')+'<p class="muted small-copy">'+esc(meal.servings||1)+' serving(s) · '+fields.filter(key=>meal.values?.[key]!=null).map(key=>esc(labels[key].split(" (")[0])+': '+esc(meal.values[key])).join(' · ')+'</p></div><button class="button text-button" type="button" data-delete-meal="'+esc(meal.id)+'" aria-label="Delete '+esc(meal.name)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">No meals recorded for this day yet.</p>')+'<p class="privacy-note">Nutrition entries and saved foods are stored locally on this device.</p></section>';
 const useRecommendations=root.querySelector("#nutrition-use-recommendations");
 useRecommendations?.addEventListener("click",async()=>{
  const midpoint=range=>Math.round((range[0]+range[1])/2);
  const nextTargets={...targets,protein:midpoint(recommendations.protein),carbs:midpoint(recommendations.carbs),fat:midpoint(recommendations.fat),water:midpoint(recommendations.water)};
  if(recommendations.calories)nextTargets.calories=recommendations.calories;
  if(recommendations.fibre)nextTargets.fibre=recommendations.fibre;
  await putRecord("nutrition",{id:"daily-targets",kind:"targets",values:nextTargets,updatedAt:new Date().toISOString()});
  notice="Recommended nutrition values have been added to your daily tracker targets.";
  await renderNutrition(root);
 });
 root.querySelector("#nutrition-date").addEventListener("change",event=>{selectedDate=event.target.value||localDate();notice="";renderNutrition(root);});
 root.querySelector("#nutrition-targets-form").addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,values={};for(const key of fields){const raw=form.elements[key].value;values[key]=raw===""?null:Number(raw);}await putRecord("nutrition",{id:"daily-targets",kind:"targets",values,updatedAt:new Date().toISOString()});notice="Daily targets saved on this device.";await renderNutrition(root);});
 const foodQuery=root.querySelector("#nutrition-food-query"),foodSelect=root.querySelector("#nutrition-food-select"),foodGrams=root.querySelector("#nutrition-food-grams"),foodSave=root.querySelector("#nutrition-food-save"),foodAdd=root.querySelector("#nutrition-add-catalogue");
 foodQuery.addEventListener("input",()=>{const matches=searchFoodDatabase(foodQuery.value);foodSelect.innerHTML='<option value="">Choose a food</option>'+matches.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("");foodAdd.disabled=true;});
 foodSelect.addEventListener("change",()=>{foodAdd.disabled=!foodSelect.value;});
 foodAdd.addEventListener("click",async()=>{const food=FOOD_DATABASE.find(item=>item.id===foodSelect.value),grams=Number(foodGrams.value);if(!food||!Number.isFinite(grams)||grams<1||grams>5000){notice="Choose a food and enter an amount from 1 to 5000 g.";await renderNutrition(root);return;}const values=Object.fromEntries(fields.map(key=>[key,food.values[key]==null?null:Math.round(food.values[key]*grams/100*100)/100]));if(foodSave.checked)await putRecord("nutrition",{id:"food-"+crypto.randomUUID(),kind:"saved-food",name:food.name+" ("+grams+" g)",description:"Reference serving · "+grams+" g · USDA FDC #"+food.fdcId,servingUnit:"g",servingAmount:grams,source:"offline-food-database",fdcId:food.fdcId,values,createdAt:new Date().toISOString()});await putRecord("nutrition",{id:"meal-"+crypto.randomUUID(),kind:"meal",date:selectedDate,name:food.name,description:grams+" g · USDA FDC #"+food.fdcId,servings:grams/100,servingUnit:"g",source:"offline-food-database",fdcId:food.fdcId,values,createdAt:new Date().toISOString()});notice=food.name+" ("+grams+" g) added."+(foodSave.checked?" Saved for reuse.":"")+" Unavailable nutrients were left blank.";await renderNutrition(root);});
 const mealForm=root.querySelector("#nutrition-meal-form");
 const savedSelect=root.querySelector("#nutrition-saved-select");
 savedSelect?.addEventListener("change",()=>{const food=savedFoods.find(item=>item.id===savedSelect.value);if(!food)return;mealForm.elements.name.value=food.name;mealForm.elements.description.value=food.description||"";for(const key of fields)mealForm.elements[key].value=food.values?.[key]??"";mealForm.elements.servings.value="1";mealForm.elements.saveFood.checked=false;});
 mealForm.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,servings=Number(form.elements.servings.value),baseValues={};for(const key of fields){const raw=form.elements[key].value;baseValues[key]=raw===""?null:Number(raw);}if(!Number.isFinite(servings)||servings<=0||servings>100){notice="Enter a serving amount greater than zero and no more than 100.";await renderNutrition(root);return;}if(fields.every(key=>baseValues[key]===null)){notice="Enter at least one nutrient value before saving.";await renderNutrition(root);return;}const name=form.elements.name.value.trim(),description=form.elements.description.value.trim();if(form.elements.saveFood.checked){await putRecord("nutrition",{id:"food-"+crypto.randomUUID(),kind:"saved-food",name,description,values:baseValues,createdAt:new Date().toISOString()});}const values=Object.fromEntries(fields.map(key=>[key,baseValues[key]===null?null:Math.round(baseValues[key]*servings*100)/100]));await putRecord("nutrition",{id:"meal-"+crypto.randomUUID(),kind:"meal",date:selectedDate,name,description,servings,values,createdAt:new Date().toISOString()});notice="Meal saved on this device.";await renderNutrition(root);});
 root.querySelectorAll("[data-delete-meal]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("nutrition",button.dataset.deleteMeal);notice="Meal deleted.";await renderNutrition(root);}));
 root.querySelectorAll("[data-delete-food]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("nutrition",button.dataset.deleteFood);notice="Saved food deleted. Existing meal history is unchanged.";await renderNutrition(root);}));
}
