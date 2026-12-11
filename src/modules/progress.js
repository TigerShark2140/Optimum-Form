import { getAllRecords, getRecord, deleteRecord, putRecord } from "../core/database.js";
import { createPrivacyCredential, verifyPrivacyCredential } from "./edging-privacy.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function safeProgressPhotoDataUrl(value){return typeof value==="string"&&value.length<=350000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:"";}
const localDate=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
const parseDate=value=>{if(!value)return null;const date=/^\d{4}-\d{2}-\d{2}$/.test(String(value))?new Date(value+"T12:00:00"):new Date(value);return Number.isNaN(date.getTime())?null:date;};
const inRange=(value,start,end)=>{const date=parseDate(value);return Boolean(date&&date>=start&&date<=end);};
const sum=(items,key)=>items.reduce((total,item)=>total+(Number(item[key])||0),0);
const duration=seconds=>{const value=Math.max(0,Math.round(seconds||0)),hours=Math.floor(value/3600),minutes=Math.floor(value%3600/60);return hours?hours+"h "+minutes+"m":minutes+"m";};
const countLabel=(count,singular,plural=singular+"s")=>count+" "+(count===1?singular:plural);

async function updatePhotoStorageMeter(root){
 const value=root?.querySelector?.("#photo-storage-value"),bar=root?.querySelector?.("#photo-storage-bar"),detail=root?.querySelector?.("#photo-storage-detail");
 if(!value||!bar||!detail)return;
 const storage=globalThis.navigator?.storage;
 if(typeof storage?.estimate!=="function"){value.textContent="Unavailable";detail.textContent="This version of Safari does not provide a storage estimate. Photo saving is still protected by save verification.";return;}
 try{
  const estimate=await storage.estimate(),usage=Number(estimate.usage),quota=Number(estimate.quota);
  if(!Number.isFinite(usage)||!Number.isFinite(quota)||quota<=0){value.textContent="Unavailable";detail.textContent="Safari could not provide a usable storage estimate.";return;}
  const percent=Math.min(100,Math.max(0,Math.round(usage/quota*100)));
  const formatBytes=bytes=>bytes>=1024*1024?(bytes/1024/1024).toFixed(1)+" MB":bytes>=1024?(bytes/1024).toFixed(0)+" KB":Math.round(bytes)+" bytes";
  value.textContent=percent+"%";bar.style.width=percent+"%";
  bar.parentElement?.setAttribute("aria-valuenow",String(percent));
  bar.parentElement?.setAttribute("aria-valuetext",percent+" percent of estimated website storage allowance used");
  bar.classList.toggle("near-limit",percent>=80);
  detail.textContent=formatBytes(usage)+" used of an estimated "+formatBytes(quota)+" website storage allowance. This estimate covers Optimum Form website data, not just photos, and is not a measure of all free space on your iPhone.";
 }catch{value.textContent="Unavailable";detail.textContent="Safari could not read the storage estimate. Photo saving is still protected by save verification.";}
}

let selectedRange="30",selectedTrend="weekly",customStart="",customEnd="",notice="",comparePhotoA="",comparePhotoB="";
let photoLibraryUnlocked=false,photoLibraryPanelOpen=false,activeProgressRoot=null,activeCameraCleanup=null;
export function lockProgressPhotoLibrary(root=activeProgressRoot){
 photoLibraryUnlocked=false;photoLibraryPanelOpen=false;
 const panel=root?.querySelector?.("#progress-photo-library-panel");
 if(panel){panel.hidden=true;panel.replaceChildren();}
}
if(typeof document!=="undefined"){
 document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden")lockProgressPhotoLibrary();
  else if(activeProgressRoot?.querySelector?.("#progress-photo-library-open"))renderProgress(activeProgressRoot).catch(()=>{});
 });
 window.addEventListener("pagehide",()=>lockProgressPhotoLibrary());
}

function dateWindow(){
 const now=new Date();now.setHours(23,59,59,999);
 if(selectedRange==="all")return {start:new Date(0),end:now};
 if(selectedRange==="custom"&&customStart&&customEnd){const start=new Date(customStart+"T00:00:00"),end=new Date(customEnd+"T23:59:59.999");if(start<=end)return {start,end};}
 const days=Number(selectedRange)||30,start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-(days-1));return {start,end:now};
}
function trendBuckets(records,dateKey,window,valueKey=null){
 const start=new Date(window.start),end=new Date(window.end),buckets=[];
 if(selectedTrend==="daily"){
  start.setHours(0,0,0,0);end.setHours(23,59,59,999);
  const total=Math.max(1,Math.floor((end-start)/86400000)+1);
  if(total>31)start.setDate(start.getDate()+total-31);
  for(let cursor=new Date(start);cursor<=end;cursor.setDate(cursor.getDate()+1)){const from=new Date(cursor),to=new Date(cursor);to.setHours(23,59,59,999);buckets.push({from,to,label:from.toLocaleDateString(undefined,{month:"short",day:"numeric"})});}
 }else if(selectedTrend==="monthly"){
  let cursor=new Date(start.getFullYear(),start.getMonth(),1);
  while(cursor<=end){const from=new Date(cursor),to=new Date(cursor.getFullYear(),cursor.getMonth()+1,0,23,59,59,999);buckets.push({from,to,label:from.toLocaleDateString(undefined,{month:"short",year:"2-digit"})});cursor=new Date(cursor.getFullYear(),cursor.getMonth()+1,1);}
  if(buckets.length>12)buckets.splice(0,buckets.length-12);
 }else{
  let cursor=new Date(start);cursor.setHours(0,0,0,0);cursor.setDate(cursor.getDate()-((cursor.getDay()+6)%7));
  while(cursor<=end){const from=new Date(cursor),to=new Date(cursor);to.setDate(to.getDate()+6);to.setHours(23,59,59,999);buckets.push({from,to,label:from.toLocaleDateString(undefined,{month:"short",day:"numeric"})});cursor.setDate(cursor.getDate()+7);}
  if(buckets.length>12)buckets.splice(0,buckets.length-12);
 }
 return buckets.map(bucket=>{const items=records.filter(item=>inRange(item[dateKey],bucket.from,bucket.to)&&inRange(item[dateKey],window.start,window.end));const result={label:bucket.label,count:items.length};if(valueKey){const known=items.filter(item=>item.values?.[valueKey]!=null&&Number.isFinite(Number(item.values[valueKey])));result.value=known.length?known.reduce((total,item)=>total+Number(item.values[valueKey]),0):null;}return result;});
}
async function prepareProgressPhoto(file){
 if(!file||!["image/jpeg","image/png","image/webp","image/heic","image/heif"].includes(file.type))throw new Error("Choose a JPEG, PNG, WebP, or supported HEIC image.");
 if(file.size>12*1024*1024)throw new Error("Choose an image smaller than 12 MB.");
 const image=await new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),element=new Image();element.onload=()=>{URL.revokeObjectURL(url);resolve(element);};element.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("This image format could not be opened. Try a JPEG or PNG photo."));};element.src=url;});
 const longest=Math.max(image.naturalWidth,image.naturalHeight);if(!longest)throw new Error("The selected image is not valid.");
 const scale=Math.min(1,1400/longest),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
 const context=canvas.getContext("2d");if(!context)throw new Error("Photo processing is unavailable in this browser.");context.drawImage(image,0,0,canvas.width,canvas.height);
 let working=canvas,dataUrl=working.toDataURL("image/jpeg",.76);
 for(let attempt=0;dataUrl.length>350000&&attempt<3;attempt++){const smaller=document.createElement("canvas"),factor=.78;smaller.width=Math.max(1,Math.round(working.width*factor));smaller.height=Math.max(1,Math.round(working.height*factor));const smallerContext=smaller.getContext("2d");if(!smallerContext)break;smallerContext.drawImage(working,0,0,smaller.width,smaller.height);working=smaller;dataUrl=working.toDataURL("image/jpeg",attempt === 2 ? 0.48 : 0.62);}
 if(dataUrl.length>350000)throw new Error("This photo is still too large after compression. Choose a smaller or simpler image.");
 return {dataUrl,width:working.width,height:working.height};
}

export function buildProgressSnapshot({workouts=[],nutrition=[],kegel=[],edging=[],schedule=[],progress=[]},window=dateWindow()){
 const sessions=workouts.filter(x=>x.kind==="session"&&inRange(x.completedAt,window.start,window.end));
 const workoutSets=sessions.reduce((n,x)=>n+(Number(x.totalSets)||x.entries?.reduce((m,e)=>m+(e.sets?.length||0),0)||0),0);
 const workoutReps=sessions.reduce((n,x)=>n+(x.entries||[]).reduce((m,e)=>m+(e.sets||[]).reduce((k,set)=>k+(Number(set.reps)||0),0),0),0);
 const workoutMinutes=sum(sessions,"durationMinutes");
 const archived=progress.filter(x=>x.kind==="workout-monthly-summary");
 const meals=nutrition.filter(x=>x.kind==="meal"&&inRange(x.date,window.start,window.end));
 const nutrientKeys=["calories","protein","carbs","fat","fibre","water"];
 const nutrientTotals=Object.fromEntries(nutrientKeys.map(key=>{const known=meals.filter(item=>item.values?.[key]!=null&&Number.isFinite(Number(item.values[key])));return [key,known.length?known.reduce((total,item)=>total+Number(item.values[key]),0):null];}));
 const loggedDays=new Set(meals.map(x=>x.date)).size;
 const nutrientDays=Object.fromEntries(nutrientKeys.map(key=>[key,new Set(meals.filter(item=>item.values?.[key]!=null&&Number.isFinite(Number(item.values[key]))).map(item=>item.date)).size]));
 const nutrientAverages=Object.fromEntries(nutrientKeys.map(key=>[key,nutrientDays[key]&&nutrientTotals[key]!=null?nutrientTotals[key]/nutrientDays[key]:null]));
 const kegelSessions=kegel.filter(x=>x.kind==="session"&&inRange(x.completedAt,window.start,window.end));
 const kegelStrength=kegelSessions.filter(x=>x.mode==="strength"),kegelRelax=kegelSessions.filter(x=>x.mode==="relax");
 const edgingSessions=edging.filter(x=>x.kind==="session"&&inRange(x.completedAt,window.start,window.end));
 const challenges=edging.filter(x=>x.kind==="challenge-attempt"&&inRange(x.completedAt,window.start,window.end));
 const edgingRelax=edging.filter(x=>x.kind==="relaxation"&&inRange(x.completedAt,window.start,window.end));
 const completedSchedule=[];
 for(const item of schedule.filter(x=>x.kind==="activity"))for(const day of item.completedDates||[])if(inRange(day,window.start,window.end))completedSchedule.push({date:day,category:item.category,title:item.title});
 const physicalActivities=[];
 for(const item of schedule.filter(x=>x.kind==="activity"&&x.countsAsPhysicalActivity===true))for(const day of item.completedDates||[])if(inRange(day,window.start,window.end))physicalActivities.push({date:day,category:item.category,title:item.title,minutes:Number.isFinite(Number(item.duration))&&Number(item.duration)>0?Number(item.duration):0});
 const physicalMinutes=physicalActivities.reduce((total,item)=>total+item.minutes,0);
 const assessments=progress.filter(x=>x.kind==="fitness-assessment"&&inRange(x.recordedAt,window.start,window.end)).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt));
 const latestAssessment=progress.filter(x=>x.kind==="fitness-assessment").sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt))[0]||null;
 const customMeasurements=progress.filter(x=>x.kind==="custom-measurement"&&inRange(x.recordedAt,window.start,window.end)).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt));
 const customMeasurementGroups=Object.values(customMeasurements.reduce((groups,item)=>{
  const label=String(item.label||"").trim(),unit=String(item.unit||"").trim(),key=label.toLocaleLowerCase()+"|"+unit.toLocaleLowerCase();
  if(!groups[key])groups[key]={label,unit,entries:[]};
  if(Number.isFinite(Number(item.value)))groups[key].entries.push(item);
  return groups;
 },{})).map(group=>({...group,entries:group.entries.sort((a,b)=>new Date(a.recordedAt)-new Date(b.recordedAt))})).filter(group=>group.entries.length).sort((a,b)=>a.label.localeCompare(b.label));
 return {workout:{sessions:sessions.length,sets:workoutSets,reps:workoutReps,minutes:workoutMinutes,archivedMonths:archived.length,archivedSessions:sum(archived,"sessions"),weeks:trendBuckets(sessions,"completedAt",window)},nutrition:{meals:meals.length,days:loggedDays,totals:nutrientTotals,averages:nutrientAverages,averageDays:nutrientDays,weeks:trendBuckets(meals,"date",window),trends:Object.fromEntries(nutrientKeys.map(key=>[key,trendBuckets(meals,"date",window,key)]))},kegel:{sessions:kegelSessions.length,strength:kegelStrength.length,relax:kegelRelax.length,seconds:sum(kegelSessions,"durationSeconds"),weeks:trendBuckets(kegelSessions,"completedAt",window)},edging:{sessions:edgingSessions.length,challenges:challenges.length,relaxations:edgingRelax.length,active:sum(edgingSessions,"activeSeconds"),rest:sum(edgingSessions,"restSeconds"),weeks:trendBuckets(edgingSessions,"completedAt",window)},activity:{completed:completedSchedule.length,byCategory:Object.entries(completedSchedule.reduce((map,item)=>{map[item.category||"personal"]=(map[item.category||"personal"]||0)+1;return map;},{})).sort((a,b)=>b[1]-a[1]),weeks:trendBuckets(completedSchedule.map(item=>({date:item.date})),"date",window),physical:{completed:physicalActivities.length,minutes:physicalMinutes,byCategory:Object.entries(physicalActivities.reduce((map,item)=>{map[item.category||"personal"]=(map[item.category||"personal"]||0)+1;return map;},{})).sort((a,b)=>b[1]-a[1]),weeks:trendBuckets(physicalActivities.map(item=>({date:item.date})),"date",window),minutesTrend:trendBuckets(physicalActivities.map(item=>({date:item.date,values:{minutes:item.minutes}})),"date",window,"minutes").map(point=>({...point,value:point.value??0}))}},fitness:{assessments:assessments.length,latest:latestAssessment,history:assessments,customMeasurements,customMeasurementGroups,weeks:trendBuckets(assessments,"recordedAt",window)},readiness:(()=>{const entries=workouts.filter(x=>x.kind==="session"&&inRange(x.completedAt,window.start,window.end)&&x.readiness);return {count:entries.length,lowEnergy:entries.filter(x=>x.readiness.energy==="low").length,highSoreness:entries.filter(x=>x.readiness.soreness==="high").length,needRecovery:entries.filter(x=>x.readiness.recovery==="need-rest").length,weeks:trendBuckets(entries,"completedAt",window)};})(),window};
}

export function buildProgressTimeline(records=[],window=dateWindow()){
 const entries=[];
 for(const item of records){
  // Saved photos and their identifying notes are displayed only inside the Photo Library.
  if(item.kind==="custom-measurement"&&inRange(item.recordedAt,window.start,window.end))entries.push({id:item.id,kind:"measurement",date:item.recordedAt,title:String(item.label||"Custom measurement"),detail:String(item.value)+(item.unit?" "+item.unit:"")});
  else if(item.kind==="fitness-assessment"&&inRange(item.recordedAt,window.start,window.end)){
   const labels={pushUps:"Push-ups",squats:"Squats",plankSeconds:"Plank",balanceSeconds:"Balance",bodyweight:"Bodyweight",waist:"Waist"};
   const detail=Object.entries(item.values||{}).filter(([key,value])=>labels[key]&&value!=null&&Number.isFinite(Number(value))).map(([key,value])=>labels[key]+": "+value).join(" · ");
   entries.push({id:item.id,kind:"assessment",date:item.recordedAt,title:"Fitness assessment",detail:detail||"Assessment saved"});
  }
 }
 return entries.sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,50);
}
function metric(label,value,detail=""){return '<div class="progress-metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>';}
function nutrientTrendMarkup(trends,totals){
 const labels={calories:["Calories","kcal"],protein:["Protein","g"],carbs:["Carbohydrates","g"],fat:["Fat","g"],fibre:["Fibre","g"],water:["Water","ml"]};
 const cards=Object.entries(labels).filter(([key])=>totals[key]!=null).map(([key,[label,unit]])=>{
  const points=trends[key]||[],max=Math.max(1,...points.map(point=>point.value||0));
  return '<article class="nutrient-trend-card"><h4>'+label+'</h4><div class="nutrient-trend-bars">'+points.map(point=>'<div class="nutrient-trend-point"><span>'+esc(point.label)+'</span><div class="progress-track" role="img" aria-label="'+esc(point.value)+' '+unit+'"><i style="width:'+Math.round((point.value||0)/max*100)+'%"></i></div><strong>'+esc(Math.round((point.value||0)*10)/10)+'</strong></div>').join("")+'</div><small class="muted">Recorded '+unit+' only; blank nutrient values are not estimated.</small></article>';
 }).join("");
 return cards?'<div class="nutrient-trend-grid">'+cards+'</div>':'<p class="muted small-copy">Nutrient trends appear when values are recorded.</p>';
}
function assessmentTimelineMarkup(history,unit){
 const definitions=[["pushUps","Push-ups","reps"],["squats","Comfortable squats","reps"],["plankSeconds","Plank hold","sec"],["balanceSeconds","Single-leg balance","sec"],["bodyweight","Bodyweight",unit==="imperial"?"lb":"kg"],["waist","Waist",unit==="imperial"?"in":"cm"]];
 const cards=definitions.map(([key,label,suffix])=>{
  const entries=history.filter(item=>item.values?.[key]!=null).slice(0,6);
  if(!entries.length)return "";
  return '<article class="assessment-timeline-card"><h4>'+esc(label)+'</h4><ul>'+entries.map(item=>{
   let value=Number(item.values[key]);
   if(key==="bodyweight"&&unit==="imperial")value*=2.2046226218;
   if(key==="waist"&&unit==="imperial")value/=2.54;
   return '<li><span>'+new Date(item.recordedAt).toLocaleDateString()+'</span><strong>'+esc(Math.round(value*10)/10)+' '+esc(suffix)+'</strong></li>';
  }).join("")+'</ul></article>';
 }).filter(Boolean);
 return cards.length?'<div class="assessment-timeline-grid">'+cards.join("")+'</div>':'<p class="muted small-copy">No assessment measurements have been recorded in this period.</p>';
}
function trendMarkup(weeks){const max=Math.max(1,...weeks.map(x=>x.count));return '<div class="progress-week-trend">'+weeks.map(week=>'<div class="progress-week"><span>'+esc(week.label)+'</span><div class="progress-track" role="img" aria-label="'+week.count+' logged"><i style="width:'+Math.round(week.count/max*100)+'%"></i></div><strong>'+week.count+'</strong></div>').join("")+'</div>';}

function physicalMinutesTrendMarkup(points){
 const max=Math.max(1,...points.map(point=>point.value||0));
 return '<div class="progress-week-trend">'+points.map(point=>'<div class="progress-week"><span>'+esc(point.label)+'</span><div class="progress-track" role="img" aria-label="'+Math.round(point.value||0)+' scheduled minutes"><i style="width:'+Math.round((point.value||0)/max*100)+'%"></i></div><strong>'+Math.round(point.value||0)+' min</strong></div>').join("")+'</div>';
}
function progressTimelineMarkup(entries){
 if(!entries.length)return '<p class="muted small-copy">Your saved photos, custom measurements and fitness assessments will appear here in date order.</p>';
 return '<ol class="progress-timeline">'+entries.map(item=>'<li class="progress-timeline-item"><span class="progress-timeline-marker '+esc(item.kind)+'" aria-hidden="true"></span>'+(item.thumbnail?'<img class="progress-timeline-photo" src="'+esc(item.thumbnail)+'" alt="Progress photo" loading="lazy">':'')+'<div class="progress-timeline-content"><small>'+new Date(item.date.length===10?item.date+"T12:00:00":item.date).toLocaleDateString()+' · '+(item.kind==="photo"?"Photo":item.kind==="measurement"?"Measurement":"Assessment")+'</small><strong>'+esc(item.title)+'</strong>'+(item.detail?'<p>'+esc(item.detail)+'</p>':'')+'</div></li>').join("")+'</ol>';
}
function section(title,description,body){return '<section class="progress-area"><div class="progress-area-heading"><h3>'+title+'</h3><p class="muted small-copy">'+description+'</p></div>'+body+'</section>';}
export async function renderProgress(root){
 activeCameraCleanup?.();activeCameraCleanup=null;
 activeProgressRoot=root;
 const [workouts,nutrition,kegel,edging,schedule,progress,preferences]=await Promise.all([getAllRecords("workouts"),getAllRecords("nutrition"),getAllRecords("kegel"),getAllRecords("edging"),getAllRecords("schedule"),getAllRecords("progress"),getRecord("settings","preferences")]);
 const snapshot=buildProgressSnapshot({workouts,nutrition,kegel,edging,schedule,progress});
 const {workout,nutrition:food,kegel:pelvic,edging:privateTraining,activity,fitness,readiness}=snapshot;
 const unit=preferences?.value?.units==="imperial"?"imperial":"metric";
 const assessment={...(fitness.latest?.values||{})};
 if(unit==="imperial"){if(assessment.bodyweight!=null)assessment.bodyweight=Math.round(Number(assessment.bodyweight)*2.2046226218*10)/10;if(assessment.waist!=null)assessment.waist=Math.round(Number(assessment.waist)/2.54*10)/10;}
 const assessmentRows=[["pushUps","Comfortable push-ups","reps"],["squats","Comfortable squats","reps"],["plankSeconds","Plank hold","sec"],["balanceSeconds","Single-leg balance","sec"],["bodyweight","Bodyweight",unit==="imperial"?"lb":"kg"],["waist","Waist",unit==="imperial"?"in":"cm"]].filter(([key])=>assessment[key]!=null).map(([key,label,suffix])=>metric(label,assessment[key]+" "+suffix)).join("");
 const nutrients=["calories","protein","carbs","fat","fibre","water"].filter(key=>food.totals[key]!=null).map(key=>metric(({calories:"Calories",protein:"Protein",carbs:"Carbohydrates",fat:"Fat",fibre:"Fibre",water:"Water"})[key]+" total",Math.round(food.totals[key]*10)/10)).join("");
 const nutrientAverageMetrics=["calories","protein","carbs","fat","fibre","water"].filter(key=>food.averages[key]!=null).map(key=>metric(({calories:"Avg calories / logged day",protein:"Avg protein / logged day",carbs:"Avg carbs / logged day",fat:"Avg fat / logged day",fibre:"Avg fibre / logged day",water:"Avg water / logged day"})[key],Math.round(food.averages[key]*10)/10,"Based on "+food.averageDays[key]+" day(s) with this nutrient recorded")).join("");
 const photoRecords=progress.filter(item=>item.kind==="progress-photo").sort((a,b)=>new Date(a.photoDate)-new Date(b.photoDate));
 const photoLibraryCredential=await getRecord("settings","photo-library-privacy");
 const photoLibraryGate='<form id="photo-library-pin-form" class="photo-library-pin-form"><h4>'+(photoLibraryCredential?"Unlock Photo Library":"Protect your Photo Library")+'</h4><p class="muted small-copy">'+(photoLibraryCredential?"Enter your six-digit PIN to view your saved photos.":"Create a six-digit PIN. It is stored only on this device as a salted hash.")+'</p><label>Six-digit PIN<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" autocomplete="off" required></label>'+(photoLibraryCredential?'':'<label>Confirm six-digit PIN<input name="confirm" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" autocomplete="off" required></label>')+'<button class="button primary" type="submit">'+(photoLibraryCredential?"Unlock Library":"Set PIN and open Library")+'</button><p id="photo-library-pin-status" class="muted small-copy" role="status"></p></form>';
 if(!photoRecords.some(item=>item.id===comparePhotoA))comparePhotoA=photoRecords[0]?.id||"";
 if(!photoRecords.some(item=>item.id===comparePhotoB)||comparePhotoB===comparePhotoA)comparePhotoB=photoRecords.length>1?photoRecords[photoRecords.length-1].id:"";
 const photoOptions=(selected)=>'<option value="">Choose a saved photo</option>'+photoRecords.map(item=>'<option value="'+esc(item.id)+'" '+(selected===item.id?"selected":"")+'>'+esc(new Date(item.photoDate+"T12:00:00").toLocaleDateString())+(item.note?" · "+esc(item.note):"")+'</option>').join("");
 const photoComparisonMarkup=()=>{
  const first=photoRecords.find(item=>item.id===comparePhotoA),second=photoRecords.find(item=>item.id===comparePhotoB);
  if(!first||!second||first.id===second.id)return '<p class="muted small-copy">Choose two different saved photos to compare them side by side.</p>';
  return '<div class="progress-photo-comparison-grid"><figure><img src="'+esc(first.dataUrl)+'" alt="First comparison photo from '+esc(first.photoDate)+'"><figcaption><strong>'+new Date(first.photoDate+"T12:00:00").toLocaleDateString()+'</strong>'+(first.note?'<small>'+esc(first.note)+'</small>':'')+'</figcaption></figure><figure><img src="'+esc(second.dataUrl)+'" alt="Second comparison photo from '+esc(second.photoDate)+'"><figcaption><strong>'+new Date(second.photoDate+"T12:00:00").toLocaleDateString()+'</strong>'+(second.note?'<small>'+esc(second.note)+'</small>':'')+'</figcaption></figure></div>';
 };
 const rangeLabel=selectedRange==="all"?"All recorded time":selectedRange==="custom"?"Custom date range":"Last "+selectedRange+" days";
 root.innerHTML='<section class="progress-centre"><p class="eyebrow">YOUR DEVELOPMENT</p><h2>My Progress</h2><p class="muted">Separate records and trends from each part of Optimum Form. There is no combined score, ranking or pressure to increase every measure.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="progress-filter"><label for="progress-range">Time period</label><select id="progress-range"><option value="7" '+(selectedRange==="7"?"selected":"")+'>Last 7 days</option><option value="30" '+(selectedRange==="30"?"selected":"")+'>Last 30 days</option><option value="90" '+(selectedRange==="90"?"selected":"")+'>Last 90 days</option><option value="all" '+(selectedRange==="all"?"selected":"")+'>All recorded time</option><option value="custom" '+(selectedRange==="custom"?"selected":"")+'>Choose dates</option></select></div>'+(selectedRange==="custom"?'<div class="progress-custom-range"><label>From<input id="progress-from" type="date" value="'+esc(customStart)+'"></label><label>To<input id="progress-to" type="date" value="'+esc(customEnd)+'"></label><button type="button" class="button secondary" id="progress-apply">Apply dates</button></div>':'')+'<p class="muted small-copy">Showing '+esc(rangeLabel)+'. Daily trends show up to 31 days; weekly and monthly views show up to 12 buckets.</p>'+'<label class="progress-trend-filter">Trend grouping<select id="progress-trend"><option value="daily" '+(selectedTrend==="daily"?"selected":"")+'>Daily</option><option value="weekly" '+(selectedTrend==="weekly"?"selected":"")+'>Weekly</option><option value="monthly" '+(selectedTrend==="monthly"?"selected":"")+'>Monthly</option></select></label>'+
 section("Workout Progress","Completed workout sessions and the work you logged.",'<div class="progress-metrics">'+metric("Workouts",workout.sessions)+metric("Sets",workout.sets)+metric("Recorded reps",workout.reps)+metric("Training time",duration(workout.minutes*60))+'</div>'+trendMarkup(workout.weeks)+(workout.archivedSessions?'<p class="muted small-copy">Older archived workout summaries are retained separately: '+workout.archivedSessions+' sessions across '+workout.archivedMonths+' months. They are not mixed into the selected-period totals.</p>':'') )+
 section("Fitness & Ability","Optional comfortable assessments. Measurements are shown in your selected units.",(fitness.latest?'<p class="muted small-copy">Most recent assessment: '+new Date(fitness.latest.recordedAt).toLocaleDateString()+' · '+fitness.assessments+' assessment(s) in this period.</p><div class="progress-metrics">'+assessmentRows+'</div><h4>Measurement history</h4>'+assessmentTimelineMarkup(fitness.history,unit)+trendMarkup(fitness.weeks): '<p class="empty-state muted">No fitness assessment is recorded yet. Assessments are optional; you do not need to test maximum effort.</p>')+
 '<h4>Custom measurements</h4><p class="muted small-copy">Track any additional measurement you choose. Use a consistent unit and method when comparing entries. These values stay on this device.</p><form id="custom-measurement-form" class="custom-measurement-form"><label>Measurement name<input name="label" type="text" maxlength="40" required placeholder="e.g. Upper arm"></label><div class="custom-measurement-inputs"><label>Value<input name="value" type="number" min="0" max="1000000000" step="any" required placeholder="Enter value"></label><label>Unit<input name="unit" type="text" maxlength="12" placeholder="e.g. cm, in"></label></div><div class="custom-measurement-actions"><button class="button secondary" type="submit" id="custom-measurement-submit">Save measurement</button><button class="button secondary" type="button" id="custom-measurement-cancel" hidden>Cancel edit</button></div></form>'+
 (fitness.customMeasurements.length?'<h4>Measurement comparisons</h4><div class="custom-measurement-comparisons">'+fitness.customMeasurementGroups.map(group=>{const first=group.entries[0],last=group.entries[group.entries.length-1],change=Number(last.value)-Number(first.value),delta=group.entries.length>1?(change>0?"+":"")+String(Math.round(change*100)/100):"—";return '<article><strong>'+esc(group.label)+'</strong><small>'+group.entries.length+' recorded '+(group.entries.length===1?"entry":"entries")+' · '+esc(group.unit||"unit not specified")+'</small><div class="custom-measurement-comparison-values"><span>First: '+esc(first.value)+' <small>'+new Date(first.recordedAt).toLocaleDateString()+'</small></span><span>Latest: '+esc(last.value)+' <small>'+new Date(last.recordedAt).toLocaleDateString()+'</small></span><strong>Change: '+esc(delta)+' '+esc(group.unit||"")+'</strong></div></article>';}).join("")+'</div><h4>Measurement history</h4><div class="custom-measurement-history">'+fitness.customMeasurements.slice(0,30).map(item=>'<article><span><strong>'+esc(item.label)+'</strong><small>'+new Date(item.recordedAt).toLocaleDateString()+'</small></span><strong>'+esc(item.value)+' '+esc(item.unit||"")+'</strong><div class="custom-measurement-row-actions"><button type="button" class="button secondary small-button" data-edit-measurement="'+esc(item.id)+'" aria-label="Edit '+esc(item.label)+' measurement">Edit</button><button type="button" class="button secondary small-button" data-delete-measurement="'+esc(item.id)+'" aria-label="Delete '+esc(item.label)+' measurement">Delete</button></div></article>').join("")+'</div>':'<p class="muted small-copy">No custom measurements in this period.</p>'))+
 section("Progress Photos","Optional private comparison photos. Images are compressed and stored only in this device's local app database. They are included in encrypted app backups.",'<form id="progress-photo-form" class="progress-photo-form"><label>Photo date<input name="date" type="date" value="'+esc(localDate(new Date()))+'" required></label><label>Optional note<input name="note" type="text" maxlength="100" placeholder="e.g. Front, relaxed posture"></label><button class="button secondary" type="button" id="progress-open-camera">Take Photo with Camera</button><div id="progress-camera-panel" class="progress-camera-panel" hidden><video id="progress-camera-video" autoplay playsinline muted style="display:block;width:100%;max-height:60vh;object-fit:contain;border-radius:12px;background:#111"></video><img id="progress-camera-preview" alt="Captured progress photo preview" hidden style="display:block;width:100%;max-height:60vh;object-fit:contain;border-radius:12px"><div class="progress-photo-form-actions"><button class="button primary" type="button" id="progress-camera-capture">Start 10-second countdown</button><button class="button secondary" type="button" id="progress-camera-cancel-countdown" hidden>Cancel countdown</button><button class="button secondary" type="button" id="progress-camera-retake" hidden>Retake</button><p id="progress-camera-countdown" class="progress-camera-countdown" role="status" aria-live="assertive" hidden></p><button class="button secondary" type="button" id="progress-camera-close">Close Camera</button></div><p class="muted small-copy">Photos captured here are saved directly into Optimum Form. They are not added to your Camera Roll unless you choose to export a copy.</p></div><label>Choose from Photo Library<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label><p class="muted small-copy" id="progress-photo-form-help">Take a photo directly in Optimum Form or choose an existing image. JPEG, PNG, WebP or supported HEIC · up to 12 MB before compression · up to 100 saved photos. Photos are resized to a maximum 1,400 px and compressed before saving.</p><div class="progress-photo-form-actions"><button class="button secondary" type="submit">Save progress photo</button><button class="button secondary" type="button" id="progress-photo-cancel" hidden>Cancel edit</button></div></form>'+
 '<div class="progress-photo-library-actions"><button type="button" class="button secondary" id="progress-photo-library-open">Open Photo Library ('+photoRecords.length+')</button></div><div id="progress-photo-library-panel" class="progress-photo-library-panel" '+(photoLibraryPanelOpen?'':'hidden')+'><div class="progress-photo-library-heading"><h4>Your saved progress photos</h4><button type="button" class="button secondary small-button" id="progress-photo-library-close">Close Library</button></div>'+(photoLibraryUnlocked?('<div class="photo-storage-meter"><div class="photo-storage-meter-heading"><strong>Website storage used</strong><strong id="photo-storage-value">Checking…</strong></div><div class="photo-storage-track" role="progressbar" aria-label="Estimated Optimum Form website storage used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="photo-storage-bar"></span></div><p id="photo-storage-detail" class="muted small-copy">Checking the browser storage estimate…</p></div>'+(photoRecords.length>1?'<div class="progress-photo-compare"><h4>Compare two photos</h4><div class="progress-photo-compare-controls"><label>Earlier / first photo<select id="progress-photo-a">'+photoOptions(comparePhotoA)+'</select></label><label>Later / second photo<select id="progress-photo-b">'+photoOptions(comparePhotoB)+'</select></label></div><div id="progress-photo-comparison" aria-live="polite">'+photoComparisonMarkup()+'</div></div>':'')+(photoRecords.length?'<div class="progress-photo-grid">'+[...photoRecords].sort((a,b)=>new Date(b.photoDate)-new Date(a.photoDate)).map(item=>'<article class="progress-photo-card">'+(safeProgressPhotoDataUrl(item.dataUrl)?'<img src="'+esc(safeProgressPhotoDataUrl(item.dataUrl))+'" alt="Private progress photo from '+esc(item.photoDate)+'" loading="lazy">':'<p class="muted small-copy">Image unavailable in this backup.</p>')+'<div><strong>'+new Date(item.photoDate+"T12:00:00").toLocaleDateString()+'</strong>'+(item.note?'<small>'+esc(item.note)+'</small>':'')+'</div><div class="progress-photo-card-actions"><button type="button" class="button secondary small-button" data-edit-progress-photo="'+esc(item.id)+'">Edit details</button><button type="button" class="button secondary small-button" data-export-progress-photo="'+esc(item.id)+'">Save copy to Camera Roll</button><button type="button" class="button secondary small-button" data-delete-progress-photo="'+esc(item.id)+'">Delete photo</button></div></article>').join("")+'</div>':'<p class="muted small-copy">No progress photos saved yet. Take a photo or choose one from your Photo Library, then press Save progress photo.</p>')+section("Progress Timeline","A chronological view of your custom measurements and fitness assessments in the selected period.",progressTimelineMarkup(buildProgressTimeline(progress,snapshot.window)))):photoLibraryGate)+'</div>')+

 section("Recovery & Readiness","Optional check-ins recorded with completed workouts. These are observations, not a medical or recovery score.",'<div class="progress-metrics">'+metric("Check-ins",readiness.count)+metric("Low energy",readiness.lowEnergy)+metric("High soreness",readiness.highSoreness)+metric("Requested recovery",readiness.needRecovery)+'</div><p class="muted small-copy">No sleep, soreness or recovery score is inferred when you have not recorded it.</p>'+trendMarkup(readiness.weeks))+
 section("Nutrition","Totals from meals with nutrient values you entered. Blank values remain unknown.",'<div class="progress-metrics">'+metric("Meals",food.meals)+metric("Days logged",food.days)+'</div>'+(nutrients?'<h4>Period totals</h4><div class="progress-metrics">'+nutrients+'</div><h4>Average per logged day</h4><div class="progress-metrics">'+nutrientAverageMetrics+'</div><p class="muted small-copy">Each average uses only dates where that particular nutrient was recorded; missing values are not treated as zero.</p><h4>Nutrient trends</h4>'+nutrientTrendMarkup(food.trends,food.totals):'<p class="empty-state muted">No nutrient values were logged in this period.</p>')+trendMarkup(food.weeks))+
 section("Training Development","Kegel and Personal Training activity remain separate; relaxation and challenge records are not merged with regular sessions.",'<h4>Kegel</h4><div class="progress-metrics">'+metric("All sessions",pelvic.sessions)+metric("Strengthening",pelvic.strength)+metric("Relaxation",pelvic.relax)+metric("Recorded time",duration(pelvic.seconds))+'</div><h4>Personal Training</h4><div class="progress-metrics">'+metric("Regular sessions",privateTraining.sessions)+metric("Challenge attempts",privateTraining.challenges)+metric("Relaxation sessions",privateTraining.relaxations)+metric("Active time",duration(privateTraining.active)) + metric("Rest time",duration(privateTraining.rest))+'</div>')+
 section("Activity & Consistency","Completed schedule activities only. Planned or skipped activities are not counted as completed.",'<div class="progress-metrics">'+metric("Completed activities",activity.completed)+'</div>'+trendMarkup(activity.weeks)+(activity.byCategory.length?'<ul class="progress-category-list">'+activity.byCategory.map(([key,value])=>'<li><span>'+esc(key.charAt(0).toUpperCase()+key.slice(1))+'</span><strong>'+value+'</strong></li>').join("")+'</ul>':'<p class="empty-state muted">No schedule activities have been marked complete in this period.</p>')+'<h4>Opt-in physical activity</h4><p class="muted small-copy">Only activities you explicitly include in physical-activity totals are counted. Minutes use the activity duration you scheduled, not measured exercise time. These totals remain separate from Workout Centre sessions.</p><div class="progress-metrics">'+metric("Completed opt-in activities",activity.physical.completed)+metric("Scheduled minutes",activity.physical.minutes)+'</div>'+physicalMinutesTrendMarkup(activity.physical.minutesTrend)+(activity.physical.byCategory.length?'<ul class="progress-category-list">'+activity.physical.byCategory.map(([key,value])=>'<li><span>'+esc(key.charAt(0).toUpperCase()+key.slice(1))+'</span><strong>'+value+'</strong></li>').join("")+'</ul>':'<p class="muted small-copy">No completed activities have been opted in during this period.</p>'))+
 '<p class="privacy-note">Progress is calculated from records stored on this device. This screen reads existing records and does not create duplicate history.</p><button class="button secondary" data-go="home">Back to Home</button></section>';

 const measurementForm=root.querySelector("#custom-measurement-form"),measurementSubmit=root.querySelector("#custom-measurement-submit"),measurementCancel=root.querySelector("#custom-measurement-cancel");
 const resetMeasurementForm=()=>{measurementForm.reset();delete measurementForm.dataset.editId;measurementSubmit.textContent="Save measurement";measurementCancel.hidden=true;};
 measurementCancel.addEventListener("click",()=>{resetMeasurementForm();notice="Measurement edit cancelled.";renderProgress(root);});
 root.querySelectorAll("[data-edit-measurement]").forEach(button=>button.addEventListener("click",()=>{const record=progress.find(item=>item.id===button.dataset.editMeasurement&&item.kind==="custom-measurement");if(!record)return;measurementForm.dataset.editId=record.id;measurementForm.elements.label.value=record.label;measurementForm.elements.value.value=record.value;measurementForm.elements.unit.value=record.unit||"";measurementSubmit.textContent="Save changes";measurementCancel.hidden=false;measurementForm.scrollIntoView({behavior:"smooth",block:"center"});measurementForm.elements.label.focus();notice="Editing "+record.label+". Its original date will be preserved.";root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}));
 measurementForm.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,label=form.elements.label.value.trim(),value=Number(form.elements.value.value),unit=form.elements.unit.value.trim();if(!label||label.length>40||form.elements.value.value===""||!Number.isFinite(value)||value<0||value>1000000000||unit.length>12){notice="Enter a measurement name and a valid non-negative value.";renderProgress(root);return;}const editId=form.dataset.editId,existing=editId?progress.find(item=>item.id===editId&&item.kind==="custom-measurement"):null;const record={...(existing||{}),id:existing?.id||("custom-measurement-"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2))),kind:"custom-measurement",recordedAt:existing?.recordedAt||new Date().toISOString(),label,value:Math.round(value*10000)/10000,unit};await putRecord("progress",record);notice=existing?"Custom measurement updated; its original date was preserved.":"Custom measurement saved on this device.";await renderProgress(root);});
 if(photoLibraryUnlocked)updatePhotoStorageMeter(root);
 const photoA=root.querySelector("#progress-photo-a"),photoB=root.querySelector("#progress-photo-b"),photoComparison=root.querySelector("#progress-photo-comparison");
 const updatePhotoComparison=()=>{if(photoComparison)photoComparison.innerHTML=photoComparisonMarkup();};
 photoA?.addEventListener("change",event=>{comparePhotoA=event.target.value;updatePhotoComparison();});
 photoB?.addEventListener("change",event=>{comparePhotoB=event.target.value;updatePhotoComparison();});
 const photoForm=root.querySelector("#progress-photo-form"),photoSubmit=photoForm.querySelector('button[type="submit"]'),photoCancel=root.querySelector("#progress-photo-cancel");
 let cameraStream=null,cameraCaptureFile=null,cameraPreviewUrl="";
 const cameraPanel=root.querySelector("#progress-camera-panel"),cameraVideo=root.querySelector("#progress-camera-video"),cameraPreview=root.querySelector("#progress-camera-preview"),cameraCapture=root.querySelector("#progress-camera-capture"),cameraRetake=root.querySelector("#progress-camera-retake"),cameraOpen=root.querySelector("#progress-open-camera");
 const stopProgressCamera=()=>{stopCameraCountdown();if(cameraStream){cameraStream.getTracks().forEach(track=>track.stop());cameraStream=null;}if(cameraVideo)cameraVideo.srcObject=null;};
 const openProgressCamera=async()=>{stopCameraCountdown();if(!navigator.mediaDevices?.getUserMedia){notice="This browser cannot access the camera. You can still choose a photo from your Photo Library.";renderProgress(root);return;}try{cameraCaptureFile=null;photoForm.elements.photo.value="";photoForm.elements.photo.required=true;cameraPreview.hidden=true;cameraVideo.hidden=false;cameraCapture.hidden=false;cameraRetake.hidden=true;cameraPanel.hidden=false;cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});cameraVideo.srcObject=cameraStream;await cameraVideo.play();cameraPanel.scrollIntoView({behavior:"smooth",block:"center"});}catch(error){stopProgressCamera();cameraPanel.hidden=true;notice="Camera access was unavailable. Check Safari's camera permission for Optimum Form, or choose a photo from your Photo Library.";renderProgress(root);}};
 cameraOpen?.addEventListener("click",openProgressCamera);
 let cameraCountdownTimer=null,cameraCountdownValue=10;
 const countdownLabel=root.querySelector("#progress-camera-countdown"),countdownCancel=root.querySelector("#progress-camera-cancel-countdown");
 const stopCameraCountdown=()=>{if(cameraCountdownTimer!==null){clearInterval(cameraCountdownTimer);cameraCountdownTimer=null;}if(countdownLabel)countdownLabel.hidden=true;if(countdownCancel)countdownCancel.hidden=true;if(cameraCapture){cameraCapture.disabled=false;cameraCapture.textContent="Start 10-second countdown";}};
 const stopAndHideCamera=()=>{stopProgressCamera();if(cameraPanel)cameraPanel.hidden=true;};
 const onCameraVisibilityChange=()=>{if(document.visibilityState==="hidden")stopAndHideCamera();};
 const onCameraScreenChange=event=>{if(event.detail?.screen!=="progress")stopAndHideCamera();};
 const onCameraPageHide=()=>stopAndHideCamera();
 document.addEventListener("visibilitychange",onCameraVisibilityChange);
 window.addEventListener("optimum-form-screen-change",onCameraScreenChange);
 window.addEventListener("pagehide",onCameraPageHide);
 activeCameraCleanup=()=>{
  document.removeEventListener("visibilitychange",onCameraVisibilityChange);
  window.removeEventListener("optimum-form-screen-change",onCameraScreenChange);
  window.removeEventListener("pagehide",onCameraPageHide);
  stopAndHideCamera();
  activeCameraCleanup=null;
 };
 const captureProgressPhoto=async()=>{try{if(!cameraVideo.videoWidth||!cameraVideo.videoHeight)throw new Error("The camera is not ready yet. Please wait a moment and try again.");const scale=Math.min(1,1600/Math.max(cameraVideo.videoWidth,cameraVideo.videoHeight)),canvas=document.createElement("canvas");canvas.width=Math.round(cameraVideo.videoWidth*scale);canvas.height=Math.round(cameraVideo.videoHeight*scale);const context=canvas.getContext("2d");if(!context)throw new Error("Photo capture is unavailable in this browser.");context.drawImage(cameraVideo,0,0,canvas.width,canvas.height);const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("The camera photo could not be prepared.")),"image/jpeg",0.9));cameraCaptureFile=new File([blob],"optimum-form-progress.jpg",{type:"image/jpeg",lastModified:Date.now()});if(cameraPreviewUrl)URL.revokeObjectURL(cameraPreviewUrl);cameraPreviewUrl=URL.createObjectURL(cameraCaptureFile);cameraPreview.src=cameraPreviewUrl;cameraPreview.hidden=false;cameraVideo.hidden=true;cameraCapture.hidden=true;cameraRetake.hidden=false;photoForm.elements.photo.required=false;stopProgressCamera();notice="Photo captured. Save the progress photo to store it privately in Optimum Form.";root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}catch(error){notice=error.message||"Could not capture the photo.";root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}};
 cameraCapture?.addEventListener("click",()=>{if(cameraCountdownTimer!==null)return;cameraCountdownValue=10;cameraCapture.disabled=true;cameraCapture.textContent="Countdown running…";countdownLabel.hidden=false;countdownCancel.hidden=false;countdownLabel.textContent="10";cameraCountdownTimer=setInterval(()=>{cameraCountdownValue-=1;if(cameraCountdownValue>0){countdownLabel.textContent=String(cameraCountdownValue);return;}stopCameraCountdown();captureProgressPhoto();},1000);});
 countdownCancel?.addEventListener("click",stopCameraCountdown);
 cameraRetake?.addEventListener("click",openProgressCamera);
 root.querySelector("#progress-camera-close")?.addEventListener("click",()=>{stopCameraCountdown();stopProgressCamera();cameraPanel.hidden=true;});
 photoForm.elements.photo.addEventListener("change",()=>{cameraCaptureFile=null;photoForm.elements.photo.required=true;if(cameraPreviewUrl){URL.revokeObjectURL(cameraPreviewUrl);cameraPreviewUrl="";}cameraPanel.hidden=true;stopProgressCamera();});
 const photoLibraryPanel=root.querySelector("#progress-photo-library-panel");
 // Capture the close tap at the Progress screen as a fallback for mobile Safari.
 // Register once because renderProgress rebuilds the screen repeatedly.
 if(!root.dataset.progressPhotoLibraryCloseCapture){
  const closePhotoLibrary=event=>{
   const closeButton=event.target?.closest?.("#progress-photo-library-close");
   if(!closeButton)return;
   event.preventDefault();
   lockProgressPhotoLibrary(root);root.querySelector("#progress-photo-library-open")?.scrollIntoView({behavior:"smooth",block:"center"});
  };
  root.addEventListener("pointerup",closePhotoLibrary,true);
  root.addEventListener("click",closePhotoLibrary,true);
  root.dataset.progressPhotoLibraryCloseCapture="true";
 }
 root.querySelector("#progress-photo-library-open")?.addEventListener("click",()=>{photoLibraryPanelOpen=true;renderProgress(root).then(()=>root.querySelector("#progress-photo-library-panel")?.scrollIntoView({behavior:"smooth",block:"start"}));});

 root.querySelector("#photo-library-pin-form")?.addEventListener("submit",async event=>{
  event.preventDefault();const form=event.currentTarget,pin=form.elements.pin.value,status=form.querySelector("#photo-library-pin-status"),credential=await getRecord("settings","photo-library-privacy");
  try{
   if(credential){
    if(!await verifyPrivacyCredential(pin,credential)){status.textContent="That PIN is not correct. Please try again.";form.elements.pin.value="";form.elements.pin.focus();return;}
   }else{
    if(pin!==form.elements.confirm.value){status.textContent="The PIN entries do not match.";form.elements.confirm.value="";form.elements.confirm.focus();return;}
    const saved=await createPrivacyCredential(pin);await putRecord("settings",{id:"photo-library-privacy",...saved,updatedAt:new Date().toISOString()});
    const check=await getRecord("settings","photo-library-privacy");if(!check||!await verifyPrivacyCredential(pin,check))throw new Error("The PIN could not be verified after saving.");
   }
   photoLibraryUnlocked=true;photoLibraryPanelOpen=true;notice="Photo Library unlocked on this device.";await renderProgress(root);
  }catch(error){status.textContent=error.message||"The Photo Library PIN could not be saved. Please try again.";}
 });
 root.querySelectorAll("[data-export-progress-photo]").forEach(button=>button.addEventListener("click",async()=>{const item=photoRecords.find(record=>record.id===button.dataset.exportProgressPhoto);if(!item||!safeProgressPhotoDataUrl(item.dataUrl))return;try{const binary=atob(item.dataUrl.split(",")[1]),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);const file=new File([bytes],"optimum-form-progress-"+item.photoDate+".jpg",{type:"image/jpeg"});if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:"Optimum Form progress photo"});notice="Choose Save Image in the iPhone share sheet to add a copy to your Camera Roll.";}else{const link=document.createElement("a");link.href=item.dataUrl;link.download=file.name;document.body.append(link);link.click();link.remove();notice="The photo was exported. Your browser may save it to Downloads; use its share options to add it to Photos."; }root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}catch(error){if(error.name!=="AbortError"){notice="The photo could not be exported. Please try again.";root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}}}));

 const resetPhotoForm=()=>{stopProgressCamera();cameraPanel.hidden=true;cameraCaptureFile=null;if(cameraPreviewUrl){URL.revokeObjectURL(cameraPreviewUrl);cameraPreviewUrl="";}cameraPreview.removeAttribute("src");cameraPreview.hidden=true;cameraVideo.hidden=false;photoForm.reset();photoForm.elements.photo.required=true;delete photoForm.dataset.editId;photoForm.elements.date.value=localDate(new Date());photoForm.elements.photo.required=true;photoSubmit.textContent="Save progress photo";photoCancel.hidden=true;photoForm.querySelector("#progress-photo-form-help").textContent="JPEG, PNG, WebP or supported HEIC · up to 12 MB before compression · up to 100 saved photos. Photos are resized to a maximum 1,400 px and compressed before saving.";};
 photoCancel.addEventListener("click",()=>{resetPhotoForm();notice="Photo detail edit cancelled.";renderProgress(root);});
 root.querySelectorAll("[data-edit-progress-photo]").forEach(button=>button.addEventListener("click",()=>{const record=photoRecords.find(item=>item.id===button.dataset.editProgressPhoto);if(!record)return;photoForm.dataset.editId=record.id;photoForm.elements.date.value=record.photoDate;photoForm.elements.note.value=record.note||"";photoForm.elements.photo.required=false;photoSubmit.textContent="Save photo details";photoCancel.hidden=false;photoForm.querySelector("#progress-photo-form-help").textContent="Editing date or note only. Leave the image field empty to keep the existing photo, or choose a replacement image.";photoForm.scrollIntoView({behavior:"smooth",block:"center"});notice="Editing photo details. The original image will be kept unless you choose a replacement.";root.querySelector(".inline-notice")?.replaceChildren(document.createTextNode(notice));}));
 photoForm.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,file=form.elements.photo.files?.[0]||cameraCaptureFile,photoDate=form.elements.date.value,note=form.elements.note.value.trim(),editId=form.dataset.editId,existing=editId?photoRecords.find(item=>item.id===editId):null;if(!parseDate(photoDate)||!/^\d{4}-\d{2}-\d{2}$/.test(photoDate)||note.length>100||(!file&&!existing)){notice="Choose a valid photo date and image.";renderProgress(root);return;}const existingPhotos=progress.filter(item=>item.kind==="progress-photo");if(!existing&&existingPhotos.length>=100){notice="The photo limit is 100. Delete a photo before adding another.";renderProgress(root);return;}photoSubmit.disabled=true;photoSubmit.textContent=file?"Preparing photo…":"Saving details…";try{const prepared=file?await prepareProgressPhoto(file):null,record={...(existing||{}),id:existing?.id||"progress-photo-"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2)),kind:"progress-photo",recordedAt:existing?.recordedAt||new Date().toISOString(),photoDate,note,dataUrl:prepared?.dataUrl||existing?.dataUrl,width:prepared?.width||existing?.width,height:prepared?.height||existing?.height};await putRecord("progress",record);const savedRecord=await getRecord("progress",record.id);if(!savedRecord||savedRecord.id!==record.id||savedRecord.kind!=="progress-photo"||savedRecord.dataUrl!==record.dataUrl||!safeProgressPhotoDataUrl(savedRecord.dataUrl))throw new Error("Optimum Form could not verify that the photo was stored. The photo has not been confirmed as saved. Please check available iPhone storage and try again.");cameraCaptureFile=null;if(cameraPreviewUrl){URL.revokeObjectURL(cameraPreviewUrl);cameraPreviewUrl="";}notice=existing?"Progress photo details updated on this device.":"Progress photo saved privately on this device, independently of your Camera Roll.";await renderProgress(root);}catch(error){notice=error.message||"Could not save this photo.";await renderProgress(root);}});
 root.querySelectorAll("[data-delete-progress-photo]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.deleteProgressPhoto;if(!id)return;const confirmed=window.confirm("Are you sure you want to permanently delete this progress photo? This action cannot be undone.");if(!confirmed)return;try{await deleteRecord("progress",id);notice="Progress photo permanently deleted from this device.";await renderProgress(root);}catch(error){notice=error.message||"Could not delete this photo.";await renderProgress(root);}}));
 root.querySelectorAll("[data-delete-measurement]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.deleteMeasurement;if(!id)return;await deleteRecord("progress",id);notice="Custom measurement deleted from this device.";await renderProgress(root);}));
 root.querySelector("#progress-range").addEventListener("change",event=>{selectedRange=event.target.value;notice="";renderProgress(root);});
 root.querySelector("#progress-trend").addEventListener("change",event=>{selectedTrend=event.target.value;notice="";renderProgress(root);});
 root.querySelector("#progress-apply")?.addEventListener("click",()=>{customStart=root.querySelector("#progress-from").value;customEnd=root.querySelector("#progress-to").value;if(!customStart||!customEnd||customStart>customEnd){notice="Choose a valid start and end date.";renderProgress(root);return;}selectedRange="custom";notice="Custom date range applied.";renderProgress(root);});
}
