import { getAllRecords, getRecord, putRecords } from "../core/database.js";

const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const id=()=>globalThis.crypto?.randomUUID?.()||"recommendation-"+Date.now()+"-"+Math.random().toString(16).slice(2);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate=date=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
function nextMonday(){
 const date=new Date();date.setHours(12,0,0,0);
 const offset=(8-date.getDay())%7||7;
 date.setDate(date.getDate()+offset);
 return localDate(date);
}
function dateForDay(startDate,day){
 const date=new Date(startDate+"T12:00:00");
 const offset=DAYS.indexOf(day);
 if(!Number.isInteger(offset)||offset<0)throw new Error("A recommended activity has an invalid weekday.");
 date.setDate(date.getDate()+offset);
 return localDate(date);
}
function chooseDays(available,count){
 if(!available.length)return [];
 const total=Math.min(count,available.length),last=available.length-1;
 let positions=[];
 if(total===1)positions=[Math.round(last/2)];
 else if(total===2)positions=last<=1?[0,last]:[Math.round(last/3),Math.round(2*last/3)];
 else if(total===3&&last>=3)positions=[0,Math.round(last/2),last];
 else positions=Array.from({length:total},(_,i)=>Math.round(i*last/Math.max(1,total-1)));
 return [...new Set(positions.map(index=>available[index]))];
}
function timeFor(profile){
 const value=profile.preferredTime||"";
 if(value==="Early morning")return "06:30";
 if(value==="Morning")return "07:00";
 if(value==="Afternoon")return "16:45";
 if(value==="Evening")return "19:00";
 return "18:00";
}
export function buildTrainingRecommendations(profile={},history={}){
 const selected=Array.isArray(profile.availableDays)?profile.availableDays:[];
 const rest=Array.isArray(profile.restDays)?profile.restDays:[];
 let available=DAYS.filter(day=>(selected.length?selected.includes(day):!["Saturday","Sunday"].includes(day))&&!rest.includes(day));
 if(!available.length)available=DAYS.filter(day=>!rest.includes(day));
 if(!available.length)available=[...DAYS];
 const experience=profile.calisthenics||profile.experience||"Intermediate";
 const goals=Array.isArray(profile.goalTracking)?profile.goalTracking.filter(goal=>!goal.paused).sort((a,b)=>(a.priority||99)-(b.priority||99)).map(goal=>goal.name):Array.isArray(profile.goals)?profile.goals:[];
 const strengthFocus=goals.some(goal=>/build muscle|strength|agility|endurance/i.test(goal));
 const recoveryFocus=goals.some(goal=>/recovery|flexibility/i.test(goal));
 const requested=Number(profile.weeklyFrequency);
 const baseWorkouts=experience==="Beginner"?2:strengthFocus?3:2;
 let workouts=requested>=2&&requested<=5?Math.min(4,Math.max(2,requested)):baseWorkouts;
 if(strengthFocus&&experience!=="Beginner")workouts=Math.max(3,workouts);
 if(recoveryFocus)workouts=Math.min(2,workouts);
 const completedWorkouts=Array.isArray(history.workouts)?history.workouts.length:0;
 if(completedWorkouts>0&&completedWorkouts<3)workouts=Math.min(2,workouts);
 if(completedWorkouts>=8)workouts=Math.min(4,workouts+1);
 const energy=Number(profile.energyLevel);
 if(Number.isFinite(energy)&&energy>0&&energy<=3)workouts=Math.min(2,workouts);
 const kegel=Array.isArray(history.kegel)&&history.kegel.length>=3?3:2;
 const personal=2;
 const workoutDays=chooseDays(available,workouts);
 const nonWorkoutDays=available.filter(day=>!workoutDays.includes(day));
 const kegelDays=chooseDays(nonWorkoutDays.length?nonWorkoutDays:available,kegel);
 const personalDays=chooseDays(nonWorkoutDays.length?nonWorkoutDays:available,personal);
 const time=timeFor(profile);
 const sessionLength=profile.sessionLength||"";
 const workoutMinutes=sessionLength.includes("15–20")?25:sessionLength.includes("30")?35:sessionLength.includes("45")?45:sessionLength.includes("60")?60:45;
 const entries=[
  ...workoutDays.map(day=>({category:"workout",day,title:"Strength & fitness workout",minutes:workoutMinutes,time,reason:"Build strength and muscle while allowing recovery between sessions."})),
  ...kegelDays.map(day=>({category:"kegel",day,title:"Kegel training",minutes:10,time,reason:"Short, controlled pelvic-floor practice with recovery days between sessions."})),
  ...personalDays.map(day=>({category:"personal",day,title:"Personal Training",minutes:20,time,reason:"A separate, focused personal-training session."}))
 ];
 entries.sort((a,b)=>DAYS.indexOf(a.day)-DAYS.indexOf(b.day)||["workout","kegel","personal"].indexOf(a.category)-["workout","kegel","personal"].indexOf(b.category));
 return {availableDays:available,workouts:workoutDays.length,kegel:kegelDays.length,personal:personalDays.length,entries,notes:[
  "Goal emphasis: "+(goals.length?goals.join(", "):"general fitness")+".",
  (profile.targetStrengthLevel?"Strength target: "+profile.targetStrengthLevel+"/10.":""),
  (profile.targetEnduranceLevel?"Endurance target: "+profile.targetEnduranceLevel+"/10.":""),
  (profile.targetEnergyLevel?"Energy target: "+profile.targetEnergyLevel+"/10.":"") ,
  "Keep at least one easier or complete-rest day each week.",
  "Workout days are spaced to support muscle recovery; adjust effort if your physically demanding day is leaving you unusually fatigued.",
  "Kegel sessions should stay comfortable and controlled. Do not train through pelvic pain, pressure, or persistent tightness."
 ]};
}
export async function renderRecommendations(root){
 const [profileRecord,history,existing,stored]=await Promise.all([
  getRecord("settings","profile"),getAllRecords("workouts"),getAllRecords("schedule"),getRecord("settings","trainingRecommendations")
 ]);
 const profile=profileRecord?.value||{};
 const recentSince=new Date();recentSince.setDate(recentSince.getDate()-28);
 const recentWorkouts=history.filter(item=>item.kind==="session"&&item.completedAt&&new Date(item.completedAt)>=recentSince);
 const recentKegel=(await getAllRecords("kegel")).filter(item=>item.completedAt&&new Date(item.completedAt)>=recentSince);
 const recommendation=buildTrainingRecommendations(profile,{workouts:recentWorkouts,kegel:recentKegel});
 const grouped=recommendation.entries.map(item=>'<article class="recommendation-item"><div><strong>'+esc(item.day)+' · '+esc(item.title)+'</strong><small>'+item.minutes+' minutes · '+esc(item.reason)+'</small></div><span class="pill">'+esc(item.time)+'</span></article>').join("");
 const prior=stored?.value?.batchId;
 const priorCount=prior?existing.filter(item=>item?.recommendationBatchId===prior).length:0;
 root.innerHTML='<section class="screen-content recommendation-screen"><p class="eyebrow">YOUR WEEKLY TRAINING GUIDE</p><h2>Recommendations</h2><p class="muted">A suggested weekly balance based on your saved goals, experience, available days and preferred training time. You stay in control: nothing is added until you accept.</p><div class="recommendation-summary"><article><strong>'+recommendation.workouts+'</strong><span>Workouts / week</span></article><article><strong>'+recommendation.kegel+'</strong><span>Kegel / week</span></article><article><strong>'+recommendation.personal+'</strong><span>Personal Training / week</span></article></div><section class="feature-panel"><h3>Your suggested weekly schedule</h3><p class="muted small-copy">The schedule starts next Monday and repeats weekly. You can still edit or remove individual activities in My Schedule.</p><div class="recommendation-list">'+grouped+'</div></section><section class="feature-panel"><h3>Recovery reminders</h3><ul>'+recommendation.notes.map(note=>'<li>'+esc(note)+'</li>').join("")+'</ul></section><div class="recommendation-actions"><button type="button" class="button primary" id="accept-training-recommendations">Accept and add to My Schedule & Dashboard</button><button type="button" class="button secondary" data-go="schedule">Review My Schedule</button></div><p class="muted small-copy" id="recommendation-status" role="status" aria-live="polite">'+(priorCount?'Your previous recommendation set has '+priorCount+' scheduled activities. Accepting this draft will replace only those recommendation-generated activities.':'Your existing calendar activities will not be changed.')+'</p></section>';
 root.querySelector("#accept-training-recommendations").addEventListener("click",async event=>{
  const button=event.currentTarget,status=root.querySelector("#recommendation-status");
  button.disabled=true;status.textContent="Saving your recommended week…";
  try{
   const batchId=id(),startDate=nextMonday(),stamp=new Date().toISOString();
    const changes=[];
    if(prior)for(const item of existing.filter(record=>record?.recommendationBatchId===prior)){
     changes.push({storeName:"schedule",record:{...item,repeat:"none",recommendationArchived:true,archivedAt:stamp}});
    }
    for(const item of recommendation.entries){
     changes.push({storeName:"schedule",record:{id:id(),kind:"activity",title:item.title,category:item.category,date:dateForDay(startDate,item.day),time:item.time,duration:item.minutes,repeat:"weekly",notes:"Added from Optimum Form weekly training recommendations. This activity can be edited or removed in My Schedule.",recommendationBatchId:batchId,completedDates:[],skippedDates:[],createdAt:stamp}});
    }
    changes.push({storeName:"settings",record:{id:"trainingRecommendations",value:{batchId,acceptedAt:stamp,startingDate:startDate,counts:{workouts:recommendation.workouts,kegel:recommendation.kegel,personal:recommendation.personal}},updatedAt:stamp}});
    await putRecords(changes);
    button.textContent="Recommendations added";
   status.textContent="Your weekly recommendations have been added, starting "+startDate+". My Schedule and Dashboard will now show them. Your other calendar activities and training history were left unchanged.";
   window.dispatchEvent(new CustomEvent("optimum-form-schedule-updated"));
  }catch(error){
   button.disabled=false;
   status.textContent="The recommendations could not be fully saved. Please check My Schedule before trying again.";
   console.error("Training recommendations:",error);
  }
 });
}
