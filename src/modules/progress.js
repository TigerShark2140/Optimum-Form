import { getAllRecords, getRecord, deleteRecord, putRecord } from "../core/database.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
const parseDate=value=>{if(!value)return null;const date=/^\d{4}-\d{2}-\d{2}$/.test(String(value))?new Date(value+"T12:00:00"):new Date(value);return Number.isNaN(date.getTime())?null:date;};
const inRange=(value,start,end)=>{const date=parseDate(value);return Boolean(date&&date>=start&&date<=end);};
const sum=(items,key)=>items.reduce((total,item)=>total+(Number(item[key])||0),0);
const duration=seconds=>{const value=Math.max(0,Math.round(seconds||0)),hours=Math.floor(value/3600),minutes=Math.floor(value%3600/60);return hours?hours+"h "+minutes+"m":minutes+"m";};
const countLabel=(count,singular,plural=singular+"s")=>count+" "+(count===1?singular:plural);

let selectedRange="30",selectedTrend="weekly",customStart="",customEnd="",notice="";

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
 const assessments=progress.filter(x=>x.kind==="fitness-assessment"&&inRange(x.recordedAt,window.start,window.end)).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt));
 const latestAssessment=progress.filter(x=>x.kind==="fitness-assessment").sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt))[0]||null;
 const customMeasurements=progress.filter(x=>x.kind==="custom-measurement"&&inRange(x.recordedAt,window.start,window.end)).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt));
 const customMeasurementGroups=Object.values(customMeasurements.reduce((groups,item)=>{
  const label=String(item.label||"").trim(),unit=String(item.unit||"").trim(),key=label.toLocaleLowerCase()+"|"+unit.toLocaleLowerCase();
  if(!groups[key])groups[key]={label,unit,entries:[]};
  if(Number.isFinite(Number(item.value)))groups[key].entries.push(item);
  return groups;
 },{})).map(group=>({...group,entries:group.entries.sort((a,b)=>new Date(a.recordedAt)-new Date(b.recordedAt))})).filter(group=>group.entries.length).sort((a,b)=>a.label.localeCompare(b.label));
 return {workout:{sessions:sessions.length,sets:workoutSets,reps:workoutReps,minutes:workoutMinutes,archivedMonths:archived.length,archivedSessions:sum(archived,"sessions"),weeks:trendBuckets(sessions,"completedAt",window)},nutrition:{meals:meals.length,days:loggedDays,totals:nutrientTotals,averages:nutrientAverages,averageDays:nutrientDays,weeks:trendBuckets(meals,"date",window),trends:Object.fromEntries(nutrientKeys.map(key=>[key,trendBuckets(meals,"date",window,key)]))},kegel:{sessions:kegelSessions.length,strength:kegelStrength.length,relax:kegelRelax.length,seconds:sum(kegelSessions,"durationSeconds"),weeks:trendBuckets(kegelSessions,"completedAt",window)},edging:{sessions:edgingSessions.length,challenges:challenges.length,relaxations:edgingRelax.length,active:sum(edgingSessions,"activeSeconds"),rest:sum(edgingSessions,"restSeconds"),weeks:trendBuckets(edgingSessions,"completedAt",window)},activity:{completed:completedSchedule.length,byCategory:Object.entries(completedSchedule.reduce((map,item)=>{map[item.category||"personal"]=(map[item.category||"personal"]||0)+1;return map;},{})).sort((a,b)=>b[1]-a[1]),weeks:trendBuckets(completedSchedule.map(item=>({date:item.date})),"date",window)},fitness:{assessments:assessments.length,latest:latestAssessment,history:assessments,customMeasurements,customMeasurementGroups,weeks:trendBuckets(assessments,"recordedAt",window)},readiness:(()=>{const entries=workouts.filter(x=>x.kind==="session"&&inRange(x.completedAt,window.start,window.end)&&x.readiness);return {count:entries.length,lowEnergy:entries.filter(x=>x.readiness.energy==="low").length,highSoreness:entries.filter(x=>x.readiness.soreness==="high").length,needRecovery:entries.filter(x=>x.readiness.recovery==="need-rest").length,weeks:trendBuckets(entries,"completedAt",window)};})(),window};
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
function section(title,description,body){return '<section class="progress-area"><div class="progress-area-heading"><h3>'+title+'</h3><p class="muted small-copy">'+description+'</p></div>'+body+'</section>';}
export async function renderProgress(root){
 const [workouts,nutrition,kegel,edging,schedule,progress,preferences]=await Promise.all([getAllRecords("workouts"),getAllRecords("nutrition"),getAllRecords("kegel"),getAllRecords("edging"),getAllRecords("schedule"),getAllRecords("progress"),getRecord("settings","preferences")]);
 const snapshot=buildProgressSnapshot({workouts,nutrition,kegel,edging,schedule,progress});
 const {workout,nutrition:food,kegel:pelvic,edging:privateTraining,activity,fitness,readiness}=snapshot;
 const unit=preferences?.value?.units==="imperial"?"imperial":"metric";
 const assessment={...(fitness.latest?.values||{})};
 if(unit==="imperial"){if(assessment.bodyweight!=null)assessment.bodyweight=Math.round(Number(assessment.bodyweight)*2.2046226218*10)/10;if(assessment.waist!=null)assessment.waist=Math.round(Number(assessment.waist)/2.54*10)/10;}
 const assessmentRows=[["pushUps","Comfortable push-ups","reps"],["squats","Comfortable squats","reps"],["plankSeconds","Plank hold","sec"],["balanceSeconds","Single-leg balance","sec"],["bodyweight","Bodyweight",unit==="imperial"?"lb":"kg"],["waist","Waist",unit==="imperial"?"in":"cm"]].filter(([key])=>assessment[key]!=null).map(([key,label,suffix])=>metric(label,assessment[key]+" "+suffix)).join("");
 const nutrients=["calories","protein","carbs","fat","fibre","water"].filter(key=>food.totals[key]!=null).map(key=>metric(({calories:"Calories",protein:"Protein",carbs:"Carbohydrates",fat:"Fat",fibre:"Fibre",water:"Water"})[key]+" total",Math.round(food.totals[key]*10)/10)).join("");
 const nutrientAverageMetrics=["calories","protein","carbs","fat","fibre","water"].filter(key=>food.averages[key]!=null).map(key=>metric(({calories:"Avg calories / logged day",protein:"Avg protein / logged day",carbs:"Avg carbs / logged day",fat:"Avg fat / logged day",fibre:"Avg fibre / logged day",water:"Avg water / logged day"})[key],Math.round(food.averages[key]*10)/10,"Based on "+food.averageDays[key]+" day(s) with this nutrient recorded")).join("");
 const rangeLabel=selectedRange==="all"?"All recorded time":selectedRange==="custom"?"Custom date range":"Last "+selectedRange+" days";
 root.innerHTML='<section class="progress-centre"><p class="eyebrow">YOUR DEVELOPMENT</p><h2>My Progress</h2><p class="muted">Separate records and trends from each part of Optimum Form. There is no combined score, ranking or pressure to increase every measure.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="progress-filter"><label for="progress-range">Time period</label><select id="progress-range"><option value="7" '+(selectedRange==="7"?"selected":"")+'>Last 7 days</option><option value="30" '+(selectedRange==="30"?"selected":"")+'>Last 30 days</option><option value="90" '+(selectedRange==="90"?"selected":"")+'>Last 90 days</option><option value="all" '+(selectedRange==="all"?"selected":"")+'>All recorded time</option><option value="custom" '+(selectedRange==="custom"?"selected":"")+'>Choose dates</option></select></div>'+(selectedRange==="custom"?'<div class="progress-custom-range"><label>From<input id="progress-from" type="date" value="'+esc(customStart)+'"></label><label>To<input id="progress-to" type="date" value="'+esc(customEnd)+'"></label><button type="button" class="button secondary" id="progress-apply">Apply dates</button></div>':'')+'<p class="muted small-copy">Showing '+esc(rangeLabel)+'. Daily trends show up to 31 days; weekly and monthly views show up to 12 buckets.</p>'+'<label class="progress-trend-filter">Trend grouping<select id="progress-trend"><option value="daily" '+(selectedTrend==="daily"?"selected":"")+'>Daily</option><option value="weekly" '+(selectedTrend==="weekly"?"selected":"")+'>Weekly</option><option value="monthly" '+(selectedTrend==="monthly"?"selected":"")+'>Monthly</option></select></label>'+
 section("Workout Progress","Completed workout sessions and the work you logged.",'<div class="progress-metrics">'+metric("Workouts",workout.sessions)+metric("Sets",workout.sets)+metric("Recorded reps",workout.reps)+metric("Training time",duration(workout.minutes*60))+'</div>'+trendMarkup(workout.weeks)+(workout.archivedSessions?'<p class="muted small-copy">Older archived workout summaries are retained separately: '+workout.archivedSessions+' sessions across '+workout.archivedMonths+' months. They are not mixed into the selected-period totals.</p>':'') )+
 section("Fitness & Ability","Optional comfortable assessments. Measurements are shown in your selected units.",(fitness.latest?'<p class="muted small-copy">Most recent assessment: '+new Date(fitness.latest.recordedAt).toLocaleDateString()+' · '+fitness.assessments+' assessment(s) in this period.</p><div class="progress-metrics">'+assessmentRows+'</div><h4>Measurement history</h4>'+assessmentTimelineMarkup(fitness.history,unit)+trendMarkup(fitness.weeks): '<p class="empty-state muted">No fitness assessment is recorded yet. Assessments are optional; you do not need to test maximum effort.</p>')+
 '<h4>Custom measurements</h4><p class="muted small-copy">Track any additional measurement you choose. Use a consistent unit and method when comparing entries. These values stay on this device.</p><form id="custom-measurement-form" class="custom-measurement-form"><label>Measurement name<input name="label" type="text" maxlength="40" required placeholder="e.g. Upper arm"></label><div class="custom-measurement-inputs"><label>Value<input name="value" type="number" min="0" max="1000000000" step="any" required placeholder="Enter value"></label><label>Unit<input name="unit" type="text" maxlength="12" placeholder="e.g. cm, in"></label></div><button class="button secondary" type="submit">Save measurement</button></form>'+
 (fitness.customMeasurements.length?'<h4>Measurement comparisons</h4><div class="custom-measurement-comparisons">'+fitness.customMeasurementGroups.map(group=>{const first=group.entries[0],last=group.entries[group.entries.length-1],change=Number(last.value)-Number(first.value),delta=group.entries.length>1?(change>0?"+":"")+String(Math.round(change*100)/100):"—";return '<article><strong>'+esc(group.label)+'</strong><small>'+group.entries.length+' recorded '+(group.entries.length===1?"entry":"entries")+' · '+esc(group.unit||"unit not specified")+'</small><div class="custom-measurement-comparison-values"><span>First: '+esc(first.value)+' <small>'+new Date(first.recordedAt).toLocaleDateString()+'</small></span><span>Latest: '+esc(last.value)+' <small>'+new Date(last.recordedAt).toLocaleDateString()+'</small></span><strong>Change: '+esc(delta)+' '+esc(group.unit||"")+'</strong></div></article>';}).join("")+'</div><h4>Measurement history</h4><div class="custom-measurement-history">'+fitness.customMeasurements.slice(0,30).map(item=>'<article><span><strong>'+esc(item.label)+'</strong><small>'+new Date(item.recordedAt).toLocaleDateString()+'</small></span><strong>'+esc(item.value)+' '+esc(item.unit||"")+'</strong><button type="button" class="button secondary small-button" data-delete-measurement="'+esc(item.id)+'" aria-label="Delete '+esc(item.label)+' measurement">Delete</button></article>').join("")+'</div>':'<p class="muted small-copy">No custom measurements in this period.</p>'))+
 section("Recovery & Readiness","Optional check-ins recorded with completed workouts. These are observations, not a medical or recovery score.",'<div class="progress-metrics">'+metric("Check-ins",readiness.count)+metric("Low energy",readiness.lowEnergy)+metric("High soreness",readiness.highSoreness)+metric("Requested recovery",readiness.needRecovery)+'</div><p class="muted small-copy">No sleep, soreness or recovery score is inferred when you have not recorded it.</p>'+trendMarkup(readiness.weeks))+
 section("Nutrition","Totals from meals with nutrient values you entered. Blank values remain unknown.",'<div class="progress-metrics">'+metric("Meals",food.meals)+metric("Days logged",food.days)+'</div>'+(nutrients?'<h4>Period totals</h4><div class="progress-metrics">'+nutrients+'</div><h4>Average per logged day</h4><div class="progress-metrics">'+nutrientAverageMetrics+'</div><p class="muted small-copy">Each average uses only dates where that particular nutrient was recorded; missing values are not treated as zero.</p><h4>Nutrient trends</h4>'+nutrientTrendMarkup(food.trends,food.totals):'<p class="empty-state muted">No nutrient values were logged in this period.</p>')+trendMarkup(food.weeks))+
 section("Training Development","Kegel and Edging activity remain separate; relaxation and challenge records are not merged with regular sessions.",'<h4>Kegel</h4><div class="progress-metrics">'+metric("All sessions",pelvic.sessions)+metric("Strengthening",pelvic.strength)+metric("Relaxation",pelvic.relax)+metric("Recorded time",duration(pelvic.seconds))+'</div><h4>Edging</h4><div class="progress-metrics">'+metric("Regular sessions",privateTraining.sessions)+metric("Challenge attempts",privateTraining.challenges)+metric("Relaxation sessions",privateTraining.relaxations)+metric("Active time",duration(privateTraining.active)) + metric("Rest time",duration(privateTraining.rest))+'</div>')+
 section("Activity & Consistency","Completed schedule activities only. Planned or skipped activities are not counted as completed.",'<div class="progress-metrics">'+metric("Completed activities",activity.completed)+'</div>'+trendMarkup(activity.weeks)+(activity.byCategory.length?'<ul class="progress-category-list">'+activity.byCategory.map(([key,value])=>'<li><span>'+esc(key.charAt(0).toUpperCase()+key.slice(1))+'</span><strong>'+value+'</strong></li>').join("")+'</ul>':'<p class="empty-state muted">No schedule activities have been marked complete in this period.</p>'))+
 '<p class="privacy-note">Progress is calculated from records stored on this device. This screen reads existing records and does not create duplicate history.</p><button class="button secondary" data-go="home">Back to Home</button></section>';

 root.querySelector("#custom-measurement-form").addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,label=form.elements.label.value.trim(),value=Number(form.elements.value.value),unit=form.elements.unit.value.trim();if(!label||label.length>40||form.elements.value.value===""||!Number.isFinite(value)||value<0||value>1000000000||unit.length>12){notice="Enter a measurement name and a valid non-negative value.";renderProgress(root);return;}const record={id:"custom-measurement-"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2)),kind:"custom-measurement",recordedAt:new Date().toISOString(),label,value:Math.round(value*10000)/10000,unit};await putRecord("progress",record);notice="Custom measurement saved on this device.";await renderProgress(root);});
 root.querySelectorAll("[data-delete-measurement]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.deleteMeasurement;if(!id)return;await deleteRecord("progress",id);notice="Custom measurement deleted from this device.";await renderProgress(root);}));
 root.querySelector("#progress-range").addEventListener("change",event=>{selectedRange=event.target.value;notice="";renderProgress(root);});
 root.querySelector("#progress-trend").addEventListener("change",event=>{selectedTrend=event.target.value;notice="";renderProgress(root);});
 root.querySelector("#progress-apply")?.addEventListener("click",()=>{customStart=root.querySelector("#progress-from").value;customEnd=root.querySelector("#progress-to").value;if(!customStart||!customEnd||customStart>customEnd){notice="Choose a valid start and end date.";renderProgress(root);return;}selectedRange="custom";notice="Custom date range applied.";renderProgress(root);});
}
