import { getAllRecords, getRecord, putRecord, deleteRecord } from "../core/database.js";
import { playKegelPhaseCue, prepareTrainingAudio, primeTrainingAudioPreferences } from "./training-cues.js";
import { keepScreenAwake, allowScreenToSleep } from "./screen-wake.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const defaults={longHold:5,longRelease:5,longReps:5,quickSqueeze:1,quickRelease:1,quickReps:10,relaxSeconds:120};
let settings={...defaults},active=null,mode="strength",timer=null,notice="",rootNode=null,tickInFlight=false;

const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||min));
function buildProgress(history){
 const now=new Date(),start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-29);
 const recent=history.filter(item=>new Date(item.completedAt)>=start);
 const summarize=items=>({count:items.length,seconds:items.reduce((sum,item)=>sum+(Number(item.durationSeconds)||0),0)});
 const strength=summarize(recent.filter(item=>item.mode==="strength"));
 const relaxation=summarize(recent.filter(item=>item.mode==="relax"));
 const trendStart=new Date(now);trendStart.setHours(0,0,0,0);trendStart.setDate(trendStart.getDate()-27);
 const weeks=Array.from({length:4},(_,index)=>{
  const from=new Date(trendStart);from.setDate(from.getDate()+index*7);
  const to=new Date(from);to.setDate(to.getDate()+6);to.setHours(23,59,59,999);
  const entries=recent.filter(item=>{const date=new Date(item.completedAt);return date>=from&&date<=to;});
  return {label:from.toLocaleDateString(undefined,{month:"short",day:"numeric"}),strength:summarize(entries.filter(item=>item.mode==="strength")),relaxation:summarize(entries.filter(item=>item.mode==="relax"))};
 });
 return {strength,relaxation,weeks,recent};
}
function durationLabel(seconds){const minutes=Math.floor(seconds/60),remaining=seconds%60;return minutes?minutes+"m "+remaining+"s":remaining+"s";}

function phaseLabel(session){
 if(session.mode==="relax")return "Relax and release";
 return ({longHold:"Gentle long squeeze",longRelease:"Fully release",quickSqueeze:"Quick squeeze",quickRelease:"Release completely"})[session.phase]||"Ready";
}
function phaseDuration(session){
 if(session.mode==="relax")return session.remaining;
 return ({longHold:session.settings.longHold,longRelease:session.settings.longRelease,quickSqueeze:session.settings.quickSqueeze,quickRelease:session.settings.quickRelease})[session.phase]||1;
}
async function persistActive(){if(active)await putRecord("kegel",{id:"active-session",kind:"active",value:active,updatedAt:new Date().toISOString()});else await deleteRecord("kegel","active-session");}
function pauseAfterPersistenceError(error){
 console.error("Kegel session persistence:",error);
 if(!active)return;
 active.paused=true;active.lastTick=Date.now();clearInterval(timer);timer=null;void allowScreenToSleep();
 notice="Your session has been paused because it could not be saved. Your progress is still on screen; try resuming when storage is available.";
 renderActive();
}
function nextPhase(){
 if(active.mode==="relax"){finishSession();return;}
 const s=active;
 if(s.phase==="longHold"){s.phase="longRelease";s.remaining=s.settings.longRelease;return;}
 if(s.phase==="longRelease"){s.longDone++;if(s.longDone>=s.settings.longReps){s.phase="quickSqueeze";s.remaining=s.settings.quickSqueeze;}else{s.phase="longHold";s.remaining=s.settings.longHold;}return;}
 if(s.phase==="quickSqueeze"){s.phase="quickRelease";s.remaining=s.settings.quickRelease;return;}
 if(s.phase==="quickRelease"){s.quickDone++;if(s.quickDone>=s.settings.quickReps){finishSession();return;}s.phase="quickSqueeze";s.remaining=s.settings.quickSqueeze;}
}
async function finishSession(){
 if(!active||active.finishing)return;
 if(!active.pendingCompletion)active.pendingCompletion={id:"kegel-session-"+crypto.randomUUID(),kind:"session",mode:active.mode,startedAt:active.startedAt,completedAt:new Date().toISOString(),settings:active.settings,completedLongReps:active.longDone||0,completedQuickReps:active.quickDone||0,durationSeconds:Number.isFinite(active.elapsedSeconds)?Math.max(0,Math.round(active.elapsedSeconds)):Math.max(0,Math.round((Date.now()-new Date(active.startedAt).getTime())/1000))};
 active.paused=true;active.finishing=true;clearInterval(timer);timer=null;void allowScreenToSleep();
 try{
  await persistActive();
  await putRecord("kegel",active.pendingCompletion);
  await deleteRecord("kegel","active-session");
  active=null;notice="Session saved to your private history.";await renderKegel(rootNode);
 }catch(error){
  console.error("Kegel session save:",error);
  if(active){active.finishing=false;active.paused=true;notice="Your session is complete, but it could not be saved yet. Please retry.";renderActive();}
 }
}
async function tick(){
 if(tickInFlight||!active||active.paused)return;
 tickInFlight=true;
 try{
  const now=Date.now(),last=active.lastTick||now,elapsed=Math.max(0,Math.floor((now-last)/1000));
  if(elapsed<1)return;
  active.lastTick=now;active.elapsedSeconds=(Number(active.elapsedSeconds)||0)+elapsed;active.remaining-=elapsed;
  while(active&&!active.pendingCompletion&&active.remaining<=0){const overflow=-active.remaining,previousPhase=active.phase;nextPhase();if(active&&active.phase!==previousPhase)void playKegelPhaseCue(active.phase);if(active&&!active.pendingCompletion)active.remaining-=overflow;}
  if(active&&!active.pendingCompletion){await persistActive();renderActive();}else if(active)renderActive();
 }finally{tickInFlight=false;}
}
function startClock(){clearInterval(timer);timer=setInterval(()=>{void tick().catch(pauseAfterPersistenceError);},250);}
window.addEventListener("optimum-form-screen-change",async event=>{
 if(event.detail?.previous!=="kegel"||event.detail?.screen==="kegel"||!active||active.paused)return;
 active.paused=true;active.lastTick=Date.now();clearInterval(timer);timer=null;void allowScreenToSleep();await persistActive().catch(pauseAfterPersistenceError);
});
document.addEventListener("visibilitychange",async()=>{
 if(!active)return;
 if(document.hidden&&!active.paused){active.paused=true;active.lastTick=Date.now();clearInterval(timer);timer=null;void allowScreenToSleep();await persistActive().catch(pauseAfterPersistenceError);}
 else if(!document.hidden&&active){renderActive();}
});
function renderActive(){
 if(!rootNode||!active)return;
 const s=active,relax=s.mode==="relax",duration=phaseDuration(s),release=s.phase==="longRelease"||s.phase==="quickRelease",quick=s.phase==="quickSqueeze"||s.phase==="quickRelease";
 const existingVisual=rootNode.querySelector(".kegel-phase-visual");
 const needsRebuild=Boolean(s.pendingCompletion)||!existingVisual||existingVisual.dataset.phase!==s.phase||existingVisual.dataset.mode!==s.mode;
 if(!needsRebuild){
  existingVisual.dataset.paused=String(s.paused);
  const animated=existingVisual.querySelector(".kegel-pie, .kegel-water-level");
  if(animated)animated.style.animationPlayState=s.paused?"paused":"running";
  const countdown=existingVisual.querySelector(".kegel-countdown");
  if(countdown)countdown.firstChild.textContent=String(Math.max(0,s.remaining));
  const heading=rootNode.querySelector(".kegel-session-head h3");if(heading)heading.textContent=phaseLabel(s);
  const pauseButton=rootNode.querySelector("#kegel-pause");if(pauseButton)pauseButton.textContent=s.paused?"Resume":"Pause";
  return;
 }
 const visual=relax
  ? '<div class="kegel-phase-visual" data-phase="'+esc(s.phase)+'" data-mode="'+esc(s.mode)+'" data-paused="'+String(s.paused)+'"><div class="kegel-pie kegel-relax-static" style="--phase-duration:'+duration+'s;--kegel-sweep:0deg"><div class="kegel-pie-centre"><div class="kegel-countdown" role="timer" aria-live="off">'+Math.max(0,s.remaining)+'<span>seconds</span></div></div></div></div>'
  : quick
   ? '<div class="kegel-phase-visual" data-phase="'+esc(s.phase)+'" data-mode="'+esc(s.mode)+'" data-paused="'+String(s.paused)+'"><div class="kegel-pie '+(release?'kegel-quick-release':'kegel-quick-squeeze')+'" style="--phase-duration:'+duration+'s" role="img" aria-label="'+(release?'Quick release: colour filling upward':'Quick squeeze: colour draining from top to bottom')+'"><div class="kegel-pie-centre"><div class="kegel-countdown" role="timer" aria-live="off">'+Math.max(0,s.remaining)+'<span>seconds</span></div></div></div></div>'
   : '<div class="kegel-phase-visual" data-phase="'+esc(s.phase)+'" data-mode="'+esc(s.mode)+'" data-paused="'+String(s.paused)+'"><div class="kegel-pie '+(release?'reverse':'')+'" style="--phase-duration:'+duration+'s;--kegel-sweep:'+(release?'360':'0')+'deg" role="img" aria-label="'+esc(phaseLabel(s))+' timer progress"><div class="kegel-pie-centre"><div class="kegel-countdown" role="timer" aria-live="off">'+Math.max(0,s.remaining)+'<span>seconds</span></div></div></div></div>';
 rootNode.innerHTML='<section class="kegel-centre"><div class="kegel-session-head"><p class="eyebrow">SESSION IN PROGRESS</p><h3 aria-live="polite" aria-atomic="true">'+esc(phaseLabel(s))+'</h3>'+visual+'<p class="muted">'+(relax?"Let the pelvic floor soften; do not squeeze.": "Keep the effort gentle. Let go fully during every release.")+'</p></div>'+(relax?'<p class="kegel-progress">Relaxation session</p>':'<div class="kegel-progress"><span>Long squeezes: '+s.longDone+' / '+s.settings.longReps+'</span><span>Quick squeezes: '+s.quickDone+' / '+s.settings.quickReps+'</span></div>')+(s.pendingCompletion?'<p class="inline-notice" role="status">Session complete. Save it to your private history.</p><button class="button primary" id="kegel-save-retry">Retry saving completed session</button>':'<button class="button secondary" id="kegel-pause">'+(s.paused?"Resume":"Pause")+'</button><button class="button text-button" id="kegel-end">End session</button>')+'<p class="privacy-note">Keep breathing normally. Stop if you feel pain, discomfort, or cannot fully relax.</p></section>';
 const animated=rootNode.querySelector(".kegel-pie, .kegel-water-level");if(animated&&s.paused)animated.style.animationPlayState="paused";
 const retryButton=rootNode.querySelector("#kegel-save-retry");if(retryButton)retryButton.addEventListener("click",()=>void finishSession());
 const pauseButton=rootNode.querySelector("#kegel-pause");if(pauseButton)pauseButton.addEventListener("click",async()=>{
  const resuming=active.paused;active.paused=!resuming;active.lastTick=Date.now();
  if(active.paused){clearInterval(timer);timer=null;void allowScreenToSleep();}
  try{await persistActive();if(resuming){void keepScreenAwake();startClock();}renderActive();}
  catch(error){active.paused=true;pauseAfterPersistenceError(error);}
 });
 const endButton=rootNode.querySelector("#kegel-end");if(endButton)endButton.addEventListener("click",async()=>{
  const previous=active;clearInterval(timer);timer=null;void allowScreenToSleep();active=null;
  try{await persistActive();notice="Session ended. Incomplete sessions are not added to history.";await renderKegel(rootNode);}
  catch(error){active=previous;pauseAfterPersistenceError(error);}
 });
}
async function startSession(sessionMode){
 void keepScreenAwake();prepareTrainingAudio();
 const now=new Date().toISOString();
 active={mode:sessionMode,startedAt:now,lastTick:Date.now(),elapsedSeconds:0,paused:false,settings:{...settings},phase:sessionMode==="relax"?"relax":"longHold",remaining:sessionMode==="relax"?settings.relaxSeconds:settings.longHold,longDone:0,quickDone:0};
 renderActive();
 try{await persistActive();}
 catch(error){pauseAfterPersistenceError(error);return;}
 if(sessionMode==="strength")void playKegelPhaseCue("longHold");startClock();
}
export async function renderKegel(root,options={}){
 rootNode=root;
 const startMode=options.startMode||root.__startMode||null;
 const [records,saved,activeRecord,audioPreferences]=await Promise.all([getAllRecords("kegel"),getRecord("kegel","quick-start"),getRecord("kegel","active-session"),getRecord("settings","preferences")]);
 settings={...defaults,...(saved?.value||{})};
 primeTrainingAudioPreferences(audioPreferences?.value||{});
 if(!active&&activeRecord?.value){active=activeRecord.value;active.paused=true;active.finishing=false;active.lastTick=Date.now();}
 const history=records.filter(x=>x.kind==="session").sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
 const progress=buildProgress(history),recentHistory=progress.recent.sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
 if(active){renderActive();return;}
 root.innerHTML='<section class="kegel-centre"><p class="muted">A private training space with separate strengthening and relaxation sessions. No automatic progression.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="kegel-actions kegel-primary-actions"><button class="button primary" id="kegel-start-strength">Start strengthening session</button><button class="button secondary" id="kegel-start-relax">Relaxation only</button></div><div class="kegel-panel"><h3>Quick Start settings</h3><p class="muted small-copy">Choose comfortable, gentle durations and repetitions. These settings are saved on this device.</p><form id="kegel-settings" class="kegel-settings">'+[['longHold','Long squeeze (seconds)',1,30],['longRelease','Long release (seconds)',1,30],['longReps','Long squeeze repetitions',1,20],['quickSqueeze','Quick squeeze (seconds)',1,5],['quickRelease','Quick release (seconds)',1,5],['quickReps','Quick repetitions',1,30],['relaxSeconds','Relaxation duration (seconds)',30,600]].map(([key,label,min,max])=>'<label>'+label+'<input name="'+key+'" type="number" min="'+min+'" max="'+max+'" step="1" value="'+settings[key]+'" required></label>').join("")+'<button class="button secondary" type="submit">Save Quick Start</button></form></div><div class="kegel-panel"><h3>Training guidance</h3><p>Use gentle effort, breathe normally, and allow complete release between contractions. Strengthening is optional and should only be done when you can fully relax between repetitions. Consider limiting strengthening to 3–4 days per week.</p><p class="muted small-copy">Relaxation can be practised separately. Do not train while driving. Stop if you experience pain or cannot release the muscles; consider speaking with a pelvic floor health professional.</p></div><div class="kegel-panel"><h3>My Progress · Last 30 days</h3><p class="muted small-copy">Separate summaries for strengthening and relaxation. More time or more repetitions are not automatically better.</p><div class="kegel-progress-summary"><article><span>Strengthening</span><strong>'+progress.strength.count+'</strong><small>sessions · '+durationLabel(progress.strength.seconds)+'</small></article><article><span>Relaxation</span><strong>'+progress.relaxation.count+'</strong><small>sessions · '+durationLabel(progress.relaxation.seconds)+'</small></article></div><h4>Four-week trend</h4><div class="kegel-week-trend">'+progress.weeks.map(week=>'<article><strong>'+esc(week.label)+'</strong><span>Strength: '+week.strength.count+' · '+durationLabel(week.strength.seconds)+'</span><span>Relax: '+week.relaxation.count+' · '+durationLabel(week.relaxation.seconds)+'</span></article>').join("")+'</div></div><div class="kegel-panel"><h3>Session history · Last 30 days</h3><p class="muted small-copy">Completed sessions are stored locally. You can remove individual entries.</p>'+(recentHistory.length?'<div class="kegel-history">'+recentHistory.map(item=>'<article class="kegel-history-item"><div><strong>'+(item.mode==="relax"?"Relaxation":"Strengthening")+'</strong><p class="muted small-copy">'+new Date(item.completedAt).toLocaleString()+' · '+Math.floor(item.durationSeconds/60)+'m '+item.durationSeconds%60+'s</p><p class="muted small-copy">'+(item.mode==="relax"?"Relaxation practice":item.completedLongReps+' long · '+item.completedQuickReps+' quick repetitions')+'</p></div><button class="button text-button" data-delete-kegel="'+esc(item.id)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">No completed sessions in the last 30 days.</p>')+'</div><p class="privacy-note">Your Kegel settings and session history remain on this device.</p></section>';
 root.querySelector("#kegel-settings").addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,next={};for(const key of Object.keys(defaults)){const value=Number(form.elements[key].value);const limits={longHold:[1,30],longRelease:[1,30],longReps:[1,20],quickSqueeze:[1,5],quickRelease:[1,5],quickReps:[1,30],relaxSeconds:[30,600]}[key];if(!Number.isInteger(value)||value<limits[0]||value>limits[1]){notice="Please check each setting and use the displayed limits.";await renderKegel(root);return;}next[key]=value;}settings=next;await putRecord("kegel",{id:"quick-start",kind:"settings",value:settings});notice="Quick Start settings saved.";await renderKegel(root);});
 if(startMode==="strength"||startMode==="relax"){startSession(startMode);return;}
 root.querySelector("#kegel-start-strength").addEventListener("click",()=>startSession("strength"));
 root.querySelector("#kegel-start-relax").addEventListener("click",()=>startSession("relax"));
 root.querySelectorAll("[data-delete-kegel]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("kegel",button.dataset.deleteKegel);notice="Session removed from history.";await renderKegel(root);}));
}
