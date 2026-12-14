import { getAllRecords, getRecord, putRecord, putRecords, deleteRecord } from "../core/database.js";
import { FOOD_DATABASE, FOOD_DATABASE_SOURCE, searchFoodDatabase } from "../data/foods.js";
import { parseNutritionDate } from "./nutrition-date.js";
import { renderRecipeCentre } from "./recipe-centre.js";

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

let selectedDate=localDate(), notice="", stopActiveBarcodeCamera=null;

if (typeof window !== "undefined") window.addEventListener("optimum-form-screen-change", event => {
 if (event.detail?.previous === "nutrition" && event.detail?.screen !== "nutrition") {
  stopActiveBarcodeCamera?.();
  stopActiveBarcodeCamera = null;
 }
});
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
 if (document.hidden) {
  stopActiveBarcodeCamera?.();
  stopActiveBarcodeCamera = null;
 }
});

export async function renderNutrition(root) {
 stopActiveBarcodeCamera?.();
 stopActiveBarcodeCamera=null;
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
 root.innerHTML='<section class="nutrition-centre">'+"<section class=\"nutrition-form nutrition-barcode-panel\"><div class=\"nutrition-barcode-heading\"><div><p class=\"eyebrow\">PACKAGED FOOD</p><h4>Scan a food barcode</h4></div><span aria-hidden=\"true\">▥</span></div><p class=\"muted small-copy\">The barcode camera scanner and online product lookup need internet access. Manual food entry and offline food search still work without internet. Check the serving amount before adding it.</p><button id=\"nutrition-barcode-start\" class=\"button primary\" type=\"button\">Open barcode scanner</button><div id=\"nutrition-barcode-camera\" hidden><video id=\"nutrition-barcode-video\" playsinline muted></video><p id=\"nutrition-barcode-status\" class=\"muted small-copy\" role=\"status\">Starting camera…</p><button id=\"nutrition-barcode-stop\" class=\"button secondary\" type=\"button\">Close scanner</button></div><div class=\"nutrition-barcode-manual\"><label>Or enter barcode number<input id=\"nutrition-barcode-code\" type=\"text\" inputmode=\"numeric\" autocomplete=\"off\" placeholder=\"Enter barcode\"></label><button id=\"nutrition-barcode-lookup\" class=\"button secondary\" type=\"button\">Look up barcode</button></div><div id=\"nutrition-barcode-result\" aria-live=\"polite\"></div></section>"+'<div class="section-heading"><h3>Daily nutrient tracker</h3><p class="muted small-copy">Record nutrients by meal. Unknown values can be left blank; estimates are never filled in automatically.</p></div>'+recommendationMarkup(recommendations)+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="nutrition-date"><label for="nutrition-date">Day</label><input id="nutrition-date" type="date" value="'+selectedDate+'"></div><h4>Daily totals</h4><div class="nutrition-summary">'+summary+'</div>'+periodSummary("This week",weekly)+periodSummary("This month",monthly)+'<form id="nutrition-targets-form" class="nutrition-form"><h4>Daily targets (optional)</h4><p class="muted small-copy">Set only the targets you want to track. These are personal reference goals, not medical prescriptions.</p><div class="nutrition-fields">'+fields.map(key=>'<label>'+esc(labels[key])+'<input name="'+key+'" type="number" min="0" step="any" value="'+(targets[key]??"")+'" placeholder="No target"></label>').join("")+'</div><button class="button secondary" type="submit">Save daily targets</button></form><section class="nutrition-form nutrition-food-search"><h4>Offline food search</h4><p class="muted small-copy">Search generic reference foods. Values are per 100 g; match the raw or cooked state shown. Packaged-food labels may differ.</p><label>Find a food<input id="nutrition-food-query" type="search" placeholder="Search foods (e.g. banana, oats)"></label><label>Food<select id="nutrition-food-select"><option value="">Choose a food</option>'+FOOD_DATABASE.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("")+'</select></label><label>Amount (g)<input id="nutrition-food-grams" type="number" min="1" max="5000" step="1" value="100"></label><label class="nutrition-save-choice"><input id="nutrition-food-save" type="checkbox"> Save this amount as a reusable food</label><button id="nutrition-add-catalogue" class="button secondary" type="button" disabled>Add selected food</button><p class="muted small-copy">Source: '+esc(FOOD_DATABASE_SOURCE)+'. Unavailable nutrients remain blank.</p></section><form id="nutrition-meal-form" class="nutrition-form"><h4>Add a meal or food</h4>'+(savedFoods.length?'<label>Use a saved food or meal<select id="nutrition-saved-select"><option value="">Enter new details</option>'+savedFoods.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("")+'</select></label>':'')+'<label>Meal / food name<input name="name" maxlength="70" required placeholder="e.g. Breakfast, chicken and rice"></label><label>Food details (optional)<textarea name="description" rows="2" maxlength="300" placeholder="Foods and serving details"></textarea></label><label>Number of servings<input name="servings" type="number" min="0.01" max="100" step="any" value="1" required></label><p class="muted small-copy">Enter nutrient values for one serving. The serving amount is applied when this meal is logged.</p><div class="nutrition-fields">'+nutrientInputs+'</div><label class="nutrition-save-choice"><input name="saveFood" type="checkbox"> Save this as a reusable food / meal</label><button class="button primary" type="submit">Save meal to this day</button></form><section class="nutrition-saved"><h4>Saved foods and meals</h4>'+(savedFoods.length?'<div class="nutrition-meal-list">'+savedFoods.map(food=>'<article class="nutrition-meal"><div><strong>'+esc(food.name)+'</strong><p class="muted small-copy">Per serving · '+fields.filter(key=>food.values?.[key]!=null).map(key=>esc(labels[key].split(" (")[0])+': '+esc(food.values[key])).join(' · ')+'</p></div><button class="button text-button" type="button" data-delete-food="'+esc(food.id)+'" aria-label="Delete saved '+esc(food.name)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">Save a food or meal above to reuse its nutrient values.</p>')+'</section><h4>Meals for this day</h4>'+(meals.length?'<div class="nutrition-meal-list">'+meals.map(meal=>'<article class="nutrition-meal"><div><strong>'+esc(meal.name)+'</strong>'+(meal.description?'<p class="muted small-copy">'+esc(meal.description)+'</p>':'')+'<p class="muted small-copy">'+esc(meal.servings||1)+' serving(s) · '+fields.filter(key=>meal.values?.[key]!=null).map(key=>esc(labels[key].split(" (")[0])+': '+esc(meal.values[key])).join(' · ')+'</p></div><button class="button text-button" type="button" data-delete-meal="'+esc(meal.id)+'" aria-label="Delete '+esc(meal.name)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">No meals recorded for this day yet.</p>')+'<div id="recipe-centre-root"></div><p class="privacy-note">Nutrition entries and saved foods are stored locally on this device.</p></section>';
 
 const barcodeStart=root.querySelector("#nutrition-barcode-start"),barcodeCamera=root.querySelector("#nutrition-barcode-camera"),barcodeVideo=root.querySelector("#nutrition-barcode-video"),barcodeStatus=root.querySelector("#nutrition-barcode-status"),barcodeResult=root.querySelector("#nutrition-barcode-result"),barcodeCode=root.querySelector("#nutrition-barcode-code");
 let barcodeControls=null,barcodeReader=null,barcodeBusy=false,barcodeProduct=null,barcodeGeneration=0;
 const stopBarcodeCamera=()=>{barcodeGeneration++;try{barcodeControls?.stop();}catch{}barcodeControls=null;if(barcodeVideo.srcObject){barcodeVideo.srcObject.getTracks().forEach(track=>track.stop());barcodeVideo.srcObject=null;}barcodeCamera.hidden=true;};
 stopActiveBarcodeCamera=stopBarcodeCamera;
 const lookupBarcode=async code=>{
  const clean=String(code||"").replace(/[^0-9]/g,"");
  if(clean.length<8||clean.length>14){barcodeStatus.textContent="Enter a valid 8–14 digit product barcode.";return;}
  barcodeStatus.textContent="Looking up product…";barcodeResult.innerHTML="";
  try{
   const response=await fetch("https://world.openfoodfacts.org/api/v2/product/"+encodeURIComponent(clean)+".json?fields=code,product_name,product_name_en,brands,quantity,serving_size,nutriments",{headers:{"Accept":"application/json"}});
   if(!response.ok)throw new Error("Product lookup is temporarily unavailable.");
   const data=await response.json();
   if(data.status!==1||!data.product)throw new Error("That barcode was not found in the food database. You can enter its label values manually below.");
   barcodeProduct={...data.product,code:clean};
   const p=barcodeProduct,n=p.nutriments||{};
   const get=(...keys)=>{for(const key of keys){const value=n[key];if(value!==undefined&&value!==null&&Number.isFinite(Number(value)))return Number(value);}return null;};
   const energyKcal=get("energy-kcal_100g","energy-kcal_value"),energyKj=get("energy-kj_100g","energy-kj_value");
   const per100={calories:energyKcal!==null?energyKcal:(energyKj!==null?energyKj/4.184:null),protein:get("proteins_100g"),carbs:get("carbohydrates_100g"),fat:get("fat_100g"),fibre:get("fiber_100g","fibers_100g"),water:get("water_100g")===null?null:get("water_100g")*10,calcium:get("calcium_100g")===null?null:get("calcium_100g")*1000,iron:get("iron_100g")===null?null:get("iron_100g")*1000,potassium:get("potassium_100g")===null?null:get("potassium_100g")*1000,sodium:get("sodium_100g")===null?null:get("sodium_100g")*1000,magnesium:get("magnesium_100g")===null?null:get("magnesium_100g")*1000,vitaminC:get("vitamin-c_100g")===null?null:get("vitamin-c_100g")*1000,vitaminD:get("vitamin-d_100g"),vitaminB12:get("vitamin-b12_100g"),folate:get("folate_100g")};
   const defaultGrams=Number(String(p.serving_size||"").replace(",",".").match(/[0-9]+(?:\.[0-9]+)?/)?.[0])||100;
   const title=esc(p.product_name||p.product_name_en||"Packaged food"),brand=esc(p.brands||"Brand not listed");
   const nutritionRows=fields.filter(key=>per100[key]!==null&&Number.isFinite(per100[key])).map(key=>'<tr><th>'+esc(labels[key])+'</th><td>'+Number(per100[key].toFixed(2))+'</td></tr>').join("");
   const nutritionFacts=nutritionRows?'<div class="nutrition-barcode-facts"><h5>Nutrition facts (per 100 g)</h5><table><tbody>'+nutritionRows+'</tbody></table></div>':'<p class="inline-notice">This product is listed, but the food database has no nutrition values for it. You can enter the package values manually.</p>';
   barcodeResult.innerHTML='<div class="nutrition-barcode-product"><h4>'+title+'</h4><p class="muted small-copy">'+brand+' · Barcode '+clean+'</p><p class="small-copy">Package serving: '+esc(p.serving_size||"Not listed")+'</p>'+nutritionFacts+'<label>Amount to log (g)<input id="nutrition-barcode-grams" type="number" min="1" max="5000" step="1" value="'+defaultGrams+'"></label><p class="muted small-copy">Only nutrients supplied by the product database will be added. Values above are per 100 g; compare them with the package label before adding.</p><button id="nutrition-barcode-add" class="button primary" type="button">Add to today’s nutrition</button></div>';
   barcodeResult.querySelector("#nutrition-barcode-add").addEventListener("click",async()=>{
    if(!parseNutritionDate(selectedDate)){barcodeStatus.textContent="Choose a valid date before adding this food.";return;}
    const grams=Number(barcodeResult.querySelector("#nutrition-barcode-grams").value);
    if(!Number.isFinite(grams)||grams<1||grams>5000){barcodeStatus.textContent="Enter an amount from 1 to 5000 g.";return;}
    const values=Object.fromEntries(fields.map(key=>[key,per100[key]==null?null:Math.round(per100[key]*grams/100*100)/100]));
    if(fields.every(key=>values[key]===null)){barcodeStatus.textContent="No nutrition values were provided for this product.";return;}
    const name=p.product_name||p.product_name_en||"Packaged food";
    try{await putRecord("nutrition",{id:"meal-"+crypto.randomUUID(),kind:"meal",date:selectedDate,name,description:(p.brands?p.brands+" · ":"")+grams+" g · Barcode "+clean+" · Open Food Facts",servings:1,servingUnit:"g",source:"open-food-facts",barcode:clean,values,createdAt:new Date().toISOString()});notice=name+" ("+grams+" g) added to this day’s nutrition.";stopBarcodeCamera();await renderNutrition(root);}catch(error){console.error("Barcode meal save:",error);barcodeStatus.textContent=error.message||"Could not save this meal. No meal entry was added.";barcodeBusy=false;}
   });
   barcodeStatus.textContent="Product found. Review the serving amount, then add it to your daily totals.";
  }catch(error){barcodeStatus.textContent=error.message||"Could not look up this barcode. Try again or enter the food manually.";}
 };
 barcodeStart.addEventListener("click",async()=>{
  const requestId=++barcodeGeneration;
  barcodeCamera.hidden=false;barcodeStatus.textContent="Requesting camera access…";barcodeStart.disabled=true;
  try{
   const {BrowserMultiFormatReader}=await import("https://esm.sh/@zxing/browser@0.1.5?bundle");
   if(requestId!==barcodeGeneration||!root.isConnected)return;
   barcodeReader=new BrowserMultiFormatReader();
   barcodeControls=await barcodeReader.decodeFromVideoDevice(undefined,barcodeVideo,(result)=>{
    if(result&&!barcodeBusy){barcodeBusy=true;const code=result.getText();barcodeCode.value=code;stopBarcodeCamera();lookupBarcode(code).finally(()=>{barcodeBusy=false;});}
   });
   if(requestId!==barcodeGeneration||!root.isConnected){stopBarcodeCamera();return;}
   barcodeStatus.textContent="Point your rear camera at the product barcode.";
  }catch(error){if(requestId===barcodeGeneration&&root.isConnected)barcodeStatus.textContent="Camera scanning could not start. Allow camera access, or enter the barcode number below. "+(error?.message||"");}
  finally{barcodeStart.disabled=false;}
 });
 root.querySelector("#nutrition-barcode-stop").addEventListener("click",stopBarcodeCamera);
 root.querySelector("#nutrition-barcode-lookup").addEventListener("click",()=>lookupBarcode(barcodeCode.value));

 const useRecommendations=root.querySelector("#nutrition-use-recommendations");
 useRecommendations?.addEventListener("click",async()=>{
  const midpoint=range=>Math.round((range[0]+range[1])/2);
  const nextTargets={...targets,protein:midpoint(recommendations.protein),carbs:midpoint(recommendations.carbs),fat:midpoint(recommendations.fat),water:midpoint(recommendations.water)};
  if(recommendations.calories)nextTargets.calories=recommendations.calories;
  if(recommendations.fibre)nextTargets.fibre=recommendations.fibre;
  try{await putRecord("nutrition",{id:"daily-targets",kind:"targets",values:nextTargets,updatedAt:new Date().toISOString()});notice="Recommended nutrition values have been added to your daily tracker targets.";}catch(error){console.error("Recommended nutrition targets save:",error);notice=error.message||"Could not save the recommended targets. Your previous targets have been kept.";}
  await renderNutrition(root);
 });
 root.querySelector("#nutrition-date").addEventListener("change",event=>{const parsed=parseNutritionDate(event.target.value);selectedDate=parsed?event.target.value:localDate();notice=parsed?"":"Choose a valid calendar date.";renderNutrition(root);});
 root.querySelector("#nutrition-targets-form").addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,values={};for(const key of fields){const raw=form.elements[key].value;if(raw===""){values[key]=null;continue;}const value=Number(raw);if(!Number.isFinite(value)||value<0){notice="Targets must be valid non-negative numbers. Leave a field blank if you do not want to track it.";await renderNutrition(root);return;}values[key]=value;}try{await putRecord("nutrition",{id:"daily-targets",kind:"targets",values,updatedAt:new Date().toISOString()});notice="Daily targets saved on this device.";}catch(error){console.error("Nutrition targets save:",error);notice=error.message||"Could not save daily targets. Your previous targets have been kept.";}await renderNutrition(root);});
 const foodQuery=root.querySelector("#nutrition-food-query"),foodSelect=root.querySelector("#nutrition-food-select"),foodGrams=root.querySelector("#nutrition-food-grams"),foodSave=root.querySelector("#nutrition-food-save"),foodAdd=root.querySelector("#nutrition-add-catalogue");
 foodQuery.addEventListener("input",()=>{const matches=searchFoodDatabase(foodQuery.value);foodSelect.innerHTML='<option value="">Choose a food</option>'+matches.map(food=>'<option value="'+esc(food.id)+'">'+esc(food.name)+'</option>').join("");foodAdd.disabled=true;});
 foodSelect.addEventListener("change",()=>{foodAdd.disabled=!foodSelect.value;});
 foodAdd.addEventListener("click",async()=>{
   if(!parseNutritionDate(selectedDate)){notice="Choose a valid date before adding this food.";await renderNutrition(root);return;}
   const food=FOOD_DATABASE.find(item=>item.id===foodSelect.value),grams=Number(foodGrams.value);
   if(!food||!Number.isFinite(grams)||grams<1||grams>5000){notice="Choose a food and enter an amount from 1 to 5000 g.";await renderNutrition(root);return;}
   const values=Object.fromEntries(fields.map(key=>[key,food.values[key]==null?null:Math.round(food.values[key]*grams/100*100)/100]));
   const entries=[];
   if(foodSave.checked)entries.push({storeName:"nutrition",record:{id:"food-"+crypto.randomUUID(),kind:"saved-food",name:food.name+" ("+grams+" g)",description:"Reference serving · "+grams+" g · USDA FDC #"+food.fdcId,servingUnit:"g",servingAmount:grams,source:"offline-food-database",fdcId:food.fdcId,values,createdAt:new Date().toISOString()}});
   entries.push({storeName:"nutrition",record:{id:"meal-"+crypto.randomUUID(),kind:"meal",date:selectedDate,name:food.name,description:grams+" g · USDA FDC #"+food.fdcId,servings:grams/100,servingUnit:"g",source:"offline-food-database",fdcId:food.fdcId,values,createdAt:new Date().toISOString()}});
   try{await putRecords(entries);notice=food.name+" ("+grams+" g) added."+(foodSave.checked?" Saved for reuse.":"")+" Unavailable nutrients were left blank.";}
   catch(error){console.error("Nutrition food save:",error);notice=error.message||"Could not save this food and meal. No part of the operation was saved.";}
   await renderNutrition(root);
  });
 const mealForm=root.querySelector("#nutrition-meal-form");
 const savedSelect=root.querySelector("#nutrition-saved-select");
 savedSelect?.addEventListener("change",()=>{const food=savedFoods.find(item=>item.id===savedSelect.value);if(!food)return;mealForm.elements.name.value=food.name;mealForm.elements.description.value=food.description||"";for(const key of fields)mealForm.elements[key].value=food.values?.[key]??"";mealForm.elements.servings.value="1";mealForm.elements.saveFood.checked=false;});
 mealForm.addEventListener("submit",async event=>{
  event.preventDefault();
  if(!parseNutritionDate(selectedDate)){notice="Choose a valid date for this meal.";await renderNutrition(root);return;}
  const form=event.currentTarget,servings=Number(form.elements.servings.value),baseValues={};
  for(const key of fields){
   const raw=form.elements[key].value;
   if(raw===""){baseValues[key]=null;continue;}
   const value=Number(raw);
   if(!Number.isFinite(value)||value<0){notice="Enter valid non-negative nutrient amounts.";await renderNutrition(root);return;}
   baseValues[key]=value;
  }
  if(!Number.isFinite(servings)||servings<=0||servings>100){notice="Enter a serving amount greater than zero and no more than 100.";await renderNutrition(root);return;}
  if(fields.every(key=>baseValues[key]===null)){notice="Enter at least one nutrient value before saving.";await renderNutrition(root);return;}
  const name=form.elements.name.value.trim(),description=form.elements.description.value.trim();
  if(!name){notice="Enter a meal or food name before saving.";await renderNutrition(root);return;}
  
  const values=Object.fromEntries(fields.map(key=>[key,baseValues[key]===null?null:Math.round(baseValues[key]*servings*100)/100]));
  const entries=[];
  if(form.elements.saveFood.checked)entries.push({storeName:"nutrition",record:{id:"food-"+crypto.randomUUID(),kind:"saved-food",name,description,values:baseValues,createdAt:new Date().toISOString()}});
  entries.push({storeName:"nutrition",record:{id:"meal-"+crypto.randomUUID(),kind:"meal",date:selectedDate,name,description,servings,values,createdAt:new Date().toISOString()}});
  try{await putRecords(entries);notice="Meal saved on this device.";}
  catch(error){console.error("Nutrition meal save:",error);notice=error.message||"Could not save this meal. No part of the operation was saved.";}
  await renderNutrition(root);
 });
 root.querySelectorAll("[data-delete-meal]").forEach(button=>button.addEventListener("click",async()=>{try{await deleteRecord("nutrition",button.dataset.deleteMeal);notice="Meal deleted.";}catch(error){console.error("Nutrition meal deletion:",error);notice=error.message||"Could not delete this meal. It remains in your history.";}await renderNutrition(root);}));
 root.querySelectorAll("[data-delete-food]").forEach(button=>button.addEventListener("click",async()=>{try{await deleteRecord("nutrition",button.dataset.deleteFood);notice="Saved food deleted. Existing meal history is unchanged.";}catch(error){console.error("Saved food deletion:",error);notice=error.message||"Could not delete this saved food. It remains available.";}await renderNutrition(root);}));
 await renderRecipeCentre(root.querySelector("#recipe-centre-root"));
}
