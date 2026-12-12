import { getAllRecords, getRecord, putRecord, deleteRecord } from "../core/database.js";
import { buildAbilityChallenge, summarizeChallengeAttempt } from "./edging-challenge.js";
import { createPrivacyCredential, verifyPrivacyCredential } from "./edging-privacy.js";
import { encryptEdgingBackup, decryptEdgingBackup } from "./edging-backup.js";
import { playTrainingCue, prepareTrainingAudio, stopTrainingSpeech } from "./training-cues.js";
import { keepScreenAwake, allowScreenToSleep } from "./screen-wake.js";
import { applyPageLayout } from "./layout.js";

const defaults={restSeconds:120};
let settings={...defaults},session=null,relaxation=null,timer=null,rootNode=null,notice="",pendingCheckInId=null,privacy={enabled:false,discreet:false,credential:null},privacyUnlocked=false,audioPrefs={subtle:true,spoken:false,vibration:false};
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const elapsed=(from,to=Date.now())=>Math.max(0,Math.floor((to-new Date(from).getTime())/1000));
function formatTime(seconds){const value=Math.max(0,Math.floor(seconds));return Math.floor(value/60)+":"+String(value%60).padStart(2,"0");}
function buildProgress(history){
 const now=new Date(),start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-29);
 const recent=history.filter(item=>new Date(item.completedAt)>=start);
 const total=key=>recent.reduce((sum,item)=>sum+(Number(item[key])||0),0);
 const trendStart=new Date(now);trendStart.setHours(0,0,0,0);trendStart.setDate(trendStart.getDate()-27);
 const weeks=Array.from({length:4},(_,index)=>{
  const from=new Date(trendStart);from.setDate(from.getDate()+index*7);
  const to=new Date(from);to.setDate(to.getDate()+6);to.setHours(23,59,59,999);
  const entries=recent.filter(item=>{const date=new Date(item.completedAt);return date>=from&&date<=to;});
  return {label:from.toLocaleDateString(undefined,{month:"short",day:"numeric"}),sessions:entries.length,active:entries.reduce((sum,item)=>sum+(Number(item.activeSeconds)||0),0),rest:entries.reduce((sum,item)=>sum+(Number(item.restSeconds)||0),0)};
 });
 return {recent,count:recent.length,active:total("activeSeconds"),rest:total("restSeconds"),weeks};
}

function currentElapsed(){if(!session)return 0;return session.phase==="active"?session.activeSeconds+elapsed(session.phaseStartedAt):session.phase==="rest"?session.restSeconds+elapsed(session.phaseStartedAt):session.phase==="initial"?elapsed(session.phaseStartedAt):0;}
function totals(){if(!session)return {active:0,rest:0};return {active:session.activeSeconds+(session.phase==="active"?elapsed(session.phaseStartedAt):0),rest:session.restSeconds+(session.phase==="rest"?elapsed(session.phaseStartedAt):0)};}
function stopClock(){clearInterval(timer);timer=null;}
function discard(reason="Session interrupted. Incomplete sessions are not saved."){
 stopClock();void allowScreenToSleep();session=null;notice=reason;
 if(rootNode)renderEdging(rootNode);
}
function startClock(){stopClock();timer=setInterval(()=>{if(relaxation){renderRelaxationActive();return;}renderActive();},500);}
function relaxationRemaining(){if(!relaxation)return 0;return Math.max(0,relaxation.remainingSeconds-(relaxation.phase==="running"?elapsed(relaxation.phaseStartedAt):0));}
function renderRelaxationActive(){
 if(!rootNode||!relaxation)return;
 const remaining=relaxationRemaining();
 if(remaining===0&&relaxation.phase==="running"){completeRelaxation();return;}
 rootNode.innerHTML='<section class="edging-centre"><div class="edging-session"><p class="eyebrow">RELAXATION</p><h3>Gentle relaxation</h3><div class="edging-clock" aria-live="off">'+formatTime(remaining)+'</div><p class="muted">Settle into a comfortable position. Breathe naturally and let the pelvic floor and surrounding muscles soften. Do not strain or force a release.</p><p class="muted small-copy">'+(relaxation.phase==="paused"?"Timer paused. Resume whenever you are ready.":"Relax at your own pace. The timer does not require you to hold or contract anything.")+'</p></div><button class="button primary" id="edging-relax-toggle">'+(relaxation.phase==="paused"?"Resume":"Pause")+'</button><button class="button secondary" id="edging-relax-end">End relaxation</button></section>';
 rootNode.querySelector("#edging-relax-toggle").addEventListener("click",()=>{
  if(relaxation.phase==="running"){relaxation.remainingSeconds=relaxationRemaining();relaxation.phase="paused";}
  else{relaxation.phase="running";relaxation.phaseStartedAt=new Date().toISOString();}
  renderRelaxationActive();
 });
 rootNode.querySelector("#edging-relax-end").addEventListener("click",completeRelaxation);
}
async function completeRelaxation(){
 if(!relaxation)return;
 stopClock();void allowScreenToSleep();
 const remaining=relaxationRemaining(),duration=Math.max(0,relaxation.durationSeconds-remaining);
 const record={id:"edging-relaxation-"+crypto.randomUUID(),kind:"relaxation",startedAt:relaxation.startedAt,completedAt:new Date().toISOString(),durationSeconds:duration,plannedSeconds:relaxation.durationSeconds};
 relaxation=null;
 if(duration>0){await putRecord("edging",record);notice="Relaxation session saved separately from training sessions.";}
 else notice="No relaxation time was recorded.";
 await renderEdging(rootNode);
}
function renderActive(){
 if(!rootNode||!session)return;
 const totalsNow=totals(),isInitial=session.phase==="initial",isRest=session.phase==="rest",isChallenge=session.mode==="challenge";
 rootNode.innerHTML='<section class="edging-centre"><div class="edging-session"><p class="eyebrow">'+(isChallenge?'ABILITY CHALLENGE':'SESSION IN PROGRESS')+'</p><h3>'+(isInitial?"Initial period":isRest?"Rest period":"Active period")+'</h3><div class="edging-clock" aria-live="off">'+formatTime(currentElapsed())+'</div><p class="muted">'+(isInitial?"This initial period is excluded from all measurements. Press Stop when you are ready to begin tracking.":isRest?"Rest is being measured. Resume whenever you choose.":"Active time is being measured. Press Stop to begin a rest period.")+'</p><div class="edging-live-stats"><span>Active <strong>'+formatTime(totalsNow.active)+'</strong></span><span>Rest <strong>'+formatTime(totalsNow.rest)+'</strong></span><span>Cycles <strong>'+session.cycles+'</strong></span></div></div>'+(isInitial?'<button class="button primary" id="edging-first-stop">Stop · Begin measuring</button>':isRest?'<button class="button primary" id="edging-resume">Resume</button>':'<button class="button primary" id="edging-stop">Stop · Begin rest</button>')+'<button class="button secondary" id="edging-end">'+(isChallenge?'Finish challenge attempt':'End session')+'</button><p class="privacy-note">Controls act immediately. If you leave this section or the app is interrupted, the incomplete session is discarded.</p></section>';
 const first=rootNode.querySelector("#edging-first-stop");if(first)first.addEventListener("click",beginMeasuredRest);
 const stop=rootNode.querySelector("#edging-stop");if(stop)stop.addEventListener("click",beginRest);
 const resume=rootNode.querySelector("#edging-resume");if(resume)resume.addEventListener("click",resumeActive);
 rootNode.querySelector("#edging-end").addEventListener("click",endSession);
}
function beginMeasuredRest(){
 if(!session||session.phase!=="initial")return;
 session.measured=true;session.phase="rest";session.phaseStartedAt=new Date().toISOString();void playTrainingCue("Rest phase",{area:"edging"});renderActive();
}
function beginRest(){
 if(!session||session.phase!=="active")return;
 session.activeSeconds+=elapsed(session.phaseStartedAt);session.phase="rest";session.phaseStartedAt=new Date().toISOString();void playTrainingCue("Rest phase",{area:"edging"});renderActive();
}
function resumeActive(){
 if(!session||session.phase!=="rest")return;
 session.restSeconds+=elapsed(session.phaseStartedAt);session.cycles++;session.phase="active";session.phaseStartedAt=new Date().toISOString();void playTrainingCue("Active phase",{area:"edging"});renderActive();
}
async function endSession(){
 if(!session)return;
 const result=totals(),completedAt=new Date().toISOString();
 stopClock();void allowScreenToSleep();
 if(session.mode==="challenge"){
  const attempts=(await getAllRecords("edging")).filter(item=>item.kind==="challenge-attempt").sort((a,b)=>a.completedAt.localeCompare(b.completedAt));
  const previous=attempts.at(-1)||null;
  const attempt={id:"edging-challenge-"+crypto.randomUUID(),kind:"challenge-attempt",startedAt:session.startedAt,completedAt:completedAt,activeSeconds:result.active,restSeconds:result.rest,trainingSeconds:result.active+result.rest,cycles:session.cycles,targets:{...session.targets}};
  const summary=summarizeChallengeAttempt(attempt,session.targets);
  await putRecord("edging",{...attempt,summary,previousComparison:previous?{activeSeconds:result.active-previous.activeSeconds,restSeconds:result.rest-previous.restSeconds,cycles:session.cycles-previous.cycles}:null});
  session=null;notice="Challenge attempt saved. Review its results below.";
 }else{
  const completed={id:"edging-session-"+crypto.randomUUID(),kind:"session",startedAt:session.startedAt,completedAt,activeSeconds:result.active,restSeconds:result.rest,trainingSeconds:result.active+result.rest,cycles:session.cycles,restTargetSeconds:settings.restSeconds};
  session=null;
  if(completed.activeSeconds>0||completed.restSeconds>0){await putRecord("edging",completed);pendingCheckInId=completed.id;notice="Completed session saved on this device."; }
  else notice="No measured time was recorded, so nothing was saved.";
 }
 await renderEdging(rootNode);
}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){
  void allowScreenToSleep();
  stopTrainingSpeech();
  if(session||relaxation){stopClock();session=null;relaxation=null;notice="Session interrupted. Incomplete sessions are not saved.";}
  privacyUnlocked=false;
  if(rootNode)rootNode.innerHTML='<section class="edging-centre"><p class="eyebrow">PRIVATE TRAINING</p><h3>Optimum Form</h3><p class="muted">Your private section is concealed.</p></section>';
 }else if(rootNode)renderEdging(rootNode);
});
window.addEventListener("pagehide",()=>{void allowScreenToSleep();stopTrainingSpeech();if(session||relaxation){stopClock();session=null;relaxation=null;}privacyUnlocked=false;});
export function lockEdgingPrivacy(){void allowScreenToSleep();stopTrainingSpeech();privacyUnlocked=false;if(session||relaxation){stopClock();session=null;relaxation=null;notice="Session interrupted. Incomplete sessions are not saved.";}}
function renderPrivacyLock(root){
 root.innerHTML='<section class="edging-centre"><div class="kegel-panel"><p class="eyebrow">PRIVATE TRAINING</p><h3>Personal Training is locked</h3><p class="muted">Enter your six-digit PIN to unlock this section. Your training records remain stored locally on this device.</p><label class="edging-setting">Privacy PIN<input id="edging-unlock-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" placeholder="6-digit PIN"></label><button class="button primary" id="edging-unlock">Unlock</button><p class="muted small-copy" role="status">'+esc(notice||"")+'</p></div></section>';
 root.querySelector("#edging-unlock").addEventListener("click",async()=>{
  const pin=root.querySelector("#edging-unlock-pin").value;
  if(await verifyPrivacyCredential(pin,privacy.credential)){privacyUnlocked=true;notice="";await renderEdging(root);}
  else{notice="PIN not accepted. Try again.";renderPrivacyLock(root);}
 });
}

export async function renderEdging(root){
 rootNode=root;
 const [records,saved,privacyRecord,audioRecord]=await Promise.all([getAllRecords("edging"),getRecord("edging","quick-start"),getRecord("settings","edging-privacy"),getRecord("settings","edging-audio")]);
 settings={...defaults,...(saved?.value||{})};
 privacy={enabled:Boolean(privacyRecord?.credential),discreet:Boolean(privacyRecord?.discreet),credential:privacyRecord?.credential||null};
 audioPrefs={subtle:true,spoken:false,vibration:false,...(audioRecord?.value||{})};
 if(privacy.enabled&&!privacyUnlocked){renderPrivacyLock(root);return;}
 if(session){renderActive();return;}
 if(relaxation){renderRelaxationActive();return;}
 const history=records.filter(item=>item.kind==="session").sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
 const attempts=records.filter(item=>item.kind==="challenge-attempt").sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
 const relaxHistory=records.filter(item=>item.kind==="relaxation").sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
 const challenge=buildAbilityChallenge(history,attempts);
 const progress=buildProgress(history);
 const pendingCheckIn=pendingCheckInId?records.find(item=>item.id===pendingCheckInId):null;
 if(pendingCheckInId&&!pendingCheckIn)pendingCheckInId=null;
 root.innerHTML='<section class="edging-centre"><p class="muted">A discreet, locally stored session timer. The initial period is excluded from measurements; nothing is saved until you end a measured session.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="kegel-panel edging-challenge-card" data-layout-id="edging-ability-challenge"><p class="eyebrow">OPTIONAL MILESTONE</p><h3>Ability Challenge</h3><p class="muted small-copy">'+(challenge.available?"Your current challenge is ready. Repeat attempts are unlimited and each is retained.":"Complete "+challenge.regularCount+" of "+challenge.required+" regular sessions to unlock the challenge.")+'</p><div class="edging-challenge-status"><strong>'+challenge.regularCount+' / '+challenge.required+'</strong><span>regular sessions</span><span>'+challenge.attemptCount+' saved attempts</span></div>'+(challenge.available?'<div class="edging-challenge-targets"><span>Active '+formatTime(challenge.targets.activeSeconds)+'</span><span>Rest '+formatTime(challenge.targets.restSeconds)+'</span><span>Cycles '+challenge.targets.cycles+'</span></div>':'')+'<button class="button primary" id="edging-challenge-start" '+(challenge.available?'':'disabled')+'>Challenge</button><p class="muted small-copy">Targets use the latest 15 regular sessions and all saved challenge attempts. Stop if control feels uncertain; do not push through discomfort.</p></div><div class="kegel-panel" data-layout-id="edging-relaxation"><h3>Relaxation</h3><p class="muted small-copy">A separate, gentle timer for unwinding. It does not count as a training session or affect Ability Challenge targets.</p><label class="edging-setting">Relaxation timer (minutes)<input id="edging-relax-duration" type="number" min="1" max="30" step="1" value="2"></label><button class="button secondary" id="edging-relax-start">Start relaxation</button></div><div class="kegel-panel" data-layout-id="edging-quick-start"><h3>Quick Start</h3><label class="edging-setting">Rest target (seconds)<input id="edging-rest-target" type="number" min="30" max="600" step="15" value="'+settings.restSeconds+'"></label><p class="muted small-copy">The target is a reference only. Rest periods do not end automatically.</p><button class="button secondary" id="edging-save-settings">Save settings</button><button class="button primary" id="edging-start" data-layout-start-action="true">Start session</button></div><div class="kegel-panel" data-layout-id="edging-progress"><h3>My Progress · Last 30 days</h3><p class="muted small-copy">Measured activity and rest are shown separately. There is no target to maximize either value.</p><div class="edging-progress-summary"><article><span>Completed sessions</span><strong>'+progress.count+'</strong></article><article><span>Measured active time</span><strong>'+formatTime(progress.active)+'</strong></article><article><span>Measured rest time</span><strong>'+formatTime(progress.rest)+'</strong></article></div><h4>Four-week trend</h4><div class="edging-week-trend">'+progress.weeks.map(week=>'<article><strong>'+esc(week.label)+'</strong><span>'+week.sessions+' sessions</span><span>Active '+formatTime(week.active)+'</span><span>Rest '+formatTime(week.rest)+'</span></article>').join("")+'</div></div>'+(pendingCheckIn?'<div class="kegel-panel" data-layout-id="edging-session-checkin"><h3>Optional session check-in</h3><p class="muted small-copy">A private note can help you reflect without scoring or judging the session.</p><label class="edging-setting">How did it feel?<select id="edging-checkin-feeling"><option value="">Prefer not to say</option><option>Comfortable</option><option>Neutral</option><option>Uncomfortable</option></select></label><label class="edging-setting">Notes<textarea id="edging-checkin-note" rows="3" maxlength="1000" placeholder="Optional note"></textarea></label><button class="button secondary" id="edging-checkin-save">Save check-in</button><button class="button text-button" id="edging-checkin-skip">Skip</button></div>':'')+'<div class="kegel-panel" data-layout-id="edging-challenge-history"><h3>Challenge history</h3><p class="muted small-copy">Each attempt keeps its targets, actual results and comparison with the previous attempt. Attempts do not count as regular sessions.</p>'+(attempts.length?'<div class="kegel-history">'+attempts.map(item=>'<article class="kegel-history-item"><div><strong>'+new Date(item.completedAt).toLocaleString()+'</strong><p class="muted small-copy">Targets · Active '+formatTime(item.targets.activeSeconds)+' · Rest '+formatTime(item.targets.restSeconds)+' · Cycles '+item.targets.cycles+'</p><p class="muted small-copy">Actual · Active '+formatTime(item.activeSeconds)+' · Rest '+formatTime(item.restSeconds)+' · Cycles '+item.cycles+'</p><p class="muted small-copy">'+item.summary.completedTargets+' of 3 targets met'+(item.previousComparison?' · Compared with previous attempt: '+item.previousComparison.activeSeconds+' active seconds, '+item.previousComparison.restSeconds+' rest seconds, '+item.previousComparison.cycles+' cycles':' · First attempt')+'</p></div><button class="button text-button" data-delete-challenge="'+esc(item.id)+'">Delete</button></article>').join('')+'</div>':'<p class="empty-state muted">No challenge attempts yet.</p>')+'</div><div class="kegel-panel" data-layout-id="edging-session-history"><h3>Session history</h3><p class="muted small-copy">Only completed, measured sessions are listed. Incomplete sessions are discarded if interrupted.</p>'+(history.length?'<div class="kegel-history">'+history.map(item=>'<article class="kegel-history-item"><div><strong>'+new Date(item.completedAt).toLocaleString()+'</strong><p class="muted small-copy">'+item.cycles+' cycles · Active '+formatTime(item.activeSeconds)+' · Rest '+formatTime(item.restSeconds)+'</p><p class="muted small-copy">Total measured time: '+formatTime(item.trainingSeconds)+'</p>'+(item.checkIn?'<p class="muted small-copy">Check-in · '+esc(item.checkIn.feeling||"No feeling selected")+(item.checkIn.note?" · "+esc(item.checkIn.note):"")+'</p>':"")+'</div><button class="button text-button" data-delete-edging="'+esc(item.id)+'">Delete</button></article>').join("")+'</div>':'<p class="empty-state muted">No completed sessions yet.</p>')+'</div><div class="kegel-panel" data-layout-id="edging-relaxation-history"><h3>Relaxation history</h3><p class="muted small-copy">Relaxation is tracked separately and never contributes to training or challenge benchmarks.</p>'+(relaxHistory.length?'<div class="kegel-history">'+relaxHistory.map(item=>'<article class="kegel-history-item"><div><strong>'+new Date(item.completedAt).toLocaleString()+'</strong><p class="muted small-copy">'+formatTime(item.durationSeconds)+' completed · '+formatTime(item.plannedSeconds)+' planned</p></div><button class="button text-button" data-delete-relax="'+esc(item.id)+'">Delete</button></article>').join('')+'</div>':'<p class="empty-state muted">No relaxation sessions yet.</p>')+'</div><details class="kegel-panel edging-guide" data-layout-id="edging-training-guide" aria-label="Training Guide"><summary>Training Guide</summary><div class="edging-guide-content"><h4>Session flow and controls</h4><p>Start with the unmeasured initial period. Your first Stop begins measurement and starts rest. Resume begins an active period; Stop begins the next rest. End Session saves a completed measured session. Leaving the section or backgrounding the app discards an incomplete session.</p><h4>Timing and measurements</h4><p>The initial period is excluded. Active time, rest time, cycles and total measured time are recorded separately. Rest targets are references only; rest does not end automatically.</p><h4>Ability Challenge</h4><p>The optional challenge unlocks after 15 completed regular sessions. Targets use the latest 15 regular sessions and retained challenge attempts. Repeat attempts are unlimited while the target set remains current. Challenge attempts are not regular sessions.</p><h4>Progress and trends</h4><p>Progress separates active time, rest time and session frequency. Neither longer active time nor shorter rest time is automatically better. Use the information as context, not a score.</p><h4>Privacy and data</h4><p>Records stay in this browser&#39;s local database. Encrypted backups use a passphrase; keep the backup file and passphrase separately. The privacy PIN is device-specific and is not included in backups. Delete All Edging Data permanently removes Edging records from this browser. The PIN is an access barrier, not database encryption.</p><h4>Comfort and safety</h4><p>Keep the experience comfortable and voluntary. Stop if you feel pain, distress, numbness or loss of control. Relaxation should be gentle; do not strain or force muscle release. Seek qualified clinical advice for persistent discomfort.</p></div></details><div class="kegel-panel" data-layout-id="edging-audio-settings"><h3>Audio Settings</h3><p class="muted small-copy">Choose the cues you want to allow. Playback depends on browser and device support; iOS may require a session-start tap before timed cues can play.</p><label class="settings-toggle"><span><strong>Subtle audio cues</strong><small>Gentle session cues.</small></span><input id="edging-audio-subtle" type="checkbox" '+(audioPrefs.subtle?'checked':'')+'></label><label class="settings-toggle"><span><strong>Spoken coaching</strong><small>Spoken prompts when available.</small></span><input id="edging-audio-spoken" type="checkbox" '+(audioPrefs.spoken?'checked':'')+'></label><label class="settings-toggle"><span><strong>Vibration cues</strong><small>Haptic feedback when supported.</small></span><input id="edging-audio-vibration" type="checkbox" '+(audioPrefs.vibration?'checked':'')+'></label><button class="button secondary" id="edging-audio-save">Save audio settings</button></div><div class="kegel-panel" data-layout-id="edging-privacy"><h3>Privacy & discreet mode</h3><p class="muted small-copy">Optional six-digit PIN lock. The section conceals itself when the app is backgrounded or you leave this section. This protects screen access; it does not encrypt the underlying browser database.</p>'+(privacy.enabled?'<label class="edging-setting">Confirm PIN to disable lock<input id="edging-disable-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Six-digit PIN"></label><button class="button secondary" id="edging-privacy-disable">Disable privacy lock</button>':'<label class="edging-setting">Create six-digit PIN<input id="edging-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="Six digits"></label><label class="edging-setting">Confirm PIN<input id="edging-pin-confirm" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="Repeat PIN"></label><p class="muted small-copy">Discreet concealment is enabled automatically with the PIN lock.</p><button class="button secondary" id="edging-privacy-save">Enable privacy lock</button>')+'</div><div class="kegel-panel" data-layout-id="edging-backup-data"><h3>Encrypted Backup & Data</h3><p class="muted small-copy">Create a password-encrypted backup of Edging session history, challenge attempts, relaxation records and Quick Start settings. Keep your passphrase somewhere safe; it cannot be recovered. Your privacy PIN is device-specific and is not included.</p><label class="edging-setting">Backup passphrase (12+ characters)<input id="edging-backup-passphrase" type="password" autocomplete="new-password" minlength="12" placeholder="Enter a strong passphrase"></label><button class="button secondary" id="edging-backup-export">Export encrypted backup</button><label class="edging-setting">Restore encrypted backup<input id="edging-backup-file" type="file" accept="application/json,.json"></label><label class="edging-setting">Restore method<select id="edging-backup-mode"><option value="merge">Merge — keep existing records</option><option value="replace">Replace — erase current Personal Training records first</option></select></label><button class="button secondary" id="edging-backup-import">Restore backup</button><p class="muted small-copy">Restore is local to this browser. Merge skips records with IDs already present. Replace removes current Personal Training records before restoring the selected backup.</p><button class="button text-button" id="edging-delete-all">Delete All Edging Data</button><p class="muted small-copy">Permanently removes Edging sessions, challenge attempts, relaxation history, settings and saved notes from this browser. This cannot be undone.</p></div><p class="privacy-note">Session records are stored locally in this browser. A privacy PIN is an access barrier, not database encryption. Keep the Edging backup passphrase separate from the exported file.</p></section>';
 root.querySelector("#edging-relax-start")?.addEventListener("click",()=>{
 void keepScreenAwake();
 const minutes=Number(root.querySelector("#edging-relax-duration")?.value||2);
 if(!Number.isInteger(minutes)||minutes<1||minutes>30){notice="Choose a relaxation duration from 1 to 30 minutes.";renderEdging(root);return;}
 relaxation={startedAt:new Date().toISOString(),durationSeconds:minutes*60,remainingSeconds:minutes*60,phase:"running",phaseStartedAt:new Date().toISOString()};
 notice="";renderRelaxationActive();startClock();
});
root.querySelector("#edging-checkin-save")?.addEventListener("click",async()=>{
 const record=records.find(item=>item.id===pendingCheckInId);
 if(!record)return;
 await putRecord("edging",{...record,checkIn:{feeling:root.querySelector("#edging-checkin-feeling").value,note:root.querySelector("#edging-checkin-note").value.trim(),savedAt:new Date().toISOString()}});
 pendingCheckInId=null;notice="Your optional check-in was saved.";await renderEdging(root);
});
root.querySelector("#edging-checkin-skip")?.addEventListener("click",async()=>{pendingCheckInId=null;notice="Check-in skipped.";await renderEdging(root);});
root.querySelector("#edging-backup-export")?.addEventListener("click",async()=>{
 const passphrase=root.querySelector("#edging-backup-passphrase").value;
 try{
  const records=await getAllRecords("edging");
  const audio=await getRecord("settings","edging-audio");
  const envelope=await encryptEdgingBackup({app:"Optimum Form",section:"Edging",version:1,records,audio:audio?.value||null},passphrase);
  const blob=new Blob([JSON.stringify(envelope,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="optimum-form-edging-backup.json";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
  notice="Encrypted Personal Training backup created. Store the file and passphrase separately.";await renderEdging(root);
 }catch(error){notice=error.message;await renderEdging(root);}
});
root.querySelector("#edging-backup-import")?.addEventListener("click",async()=>{
 const file=root.querySelector("#edging-backup-file").files?.[0],passphrase=root.querySelector("#edging-backup-passphrase").value,mode=root.querySelector("#edging-backup-mode").value;
 if(!file){notice="Choose an encrypted Personal Training backup file first.";await renderEdging(root);return;}
 if(file.size>25*1024*1024){notice="This backup is larger than the 25 MB safety limit.";await renderEdging(root);return;}
 try{
  const envelope=JSON.parse(await file.text()),payload=await decryptEdgingBackup(envelope,passphrase);
  const current=await getAllRecords("edging");
  if(mode==="replace"){
   if(!window.confirm("Replace all current Personal Training records with the selected backup? This cannot be undone.")){notice="Restore cancelled. No Personal Training records were changed.";await renderEdging(root);return;}
   for(const record of current)await deleteRecord("edging",record.id);
  }
  const existing=new Set(mode==="merge"?current.map(record=>record.id):[]);
  let restored=0;
  for(const record of payload.records){if(!existing.has(record.id)){await putRecord("edging",record);existing.add(record.id);restored++;}}
  if(mode==="replace")await deleteRecord("settings","edging-audio");
  if(payload.audio)await putRecord("settings",{id:"edging-audio",value:payload.audio,updatedAt:new Date().toISOString()});
  pendingCheckInId=null;notice=restored+" Personal Training records restored. Your device privacy PIN was not changed.";await renderEdging(root);
 }catch(error){notice=error.message==="Unexpected end of JSON input"?"The selected backup file is incomplete or invalid.":error.message;await renderEdging(root);}
});
root.querySelector("#edging-delete-all")?.addEventListener("click",async()=>{
 if(!window.confirm("Permanently delete all Personal Training session history, challenge attempts, relaxation records, notes and settings from this device? This cannot be undone."))return;
 stopClock();void allowScreenToSleep();session=null;relaxation=null;pendingCheckInId=null;
 for(const record of await getAllRecords("edging"))await deleteRecord("edging",record.id);
 await deleteRecord("settings","edging-audio");await deleteRecord("settings","edging-privacy");
 privacy={enabled:false,discreet:false,credential:null};privacyUnlocked=false;settings={...defaults};audioPrefs={subtle:true,spoken:false,vibration:false};
 notice="All Personal Training data was deleted from this device.";await renderEdging(root);
});
root.querySelector("#edging-audio-save")?.addEventListener("click",async()=>{
 audioPrefs={subtle:root.querySelector("#edging-audio-subtle").checked,spoken:root.querySelector("#edging-audio-spoken").checked,vibration:root.querySelector("#edging-audio-vibration").checked};
 await putRecord("settings",{id:"edging-audio",value:audioPrefs,updatedAt:new Date().toISOString()});
 notice="Personal Training audio preferences saved on this device.";await renderEdging(root);
});
root.querySelector("#edging-privacy-save")?.addEventListener("click",async()=>{
 const pin=root.querySelector("#edging-pin")?.value||"",confirmPin=root.querySelector("#edging-pin-confirm")?.value||"";
 if(pin!==confirmPin){notice="The PIN entries do not match.";await renderEdging(root);return;}
 try{
  const credential=await createPrivacyCredential(pin);
  privacy={enabled:true,discreet:true,credential};
  await putRecord("settings",{id:"edging-privacy",credential,discreet:privacy.discreet,updatedAt:new Date().toISOString()});
  privacyUnlocked=true;notice="Privacy lock enabled. Your PIN is never stored in readable form.";await renderEdging(root);
 }catch(error){notice=error.message;await renderEdging(root);}
});
root.querySelector("#edging-privacy-disable")?.addEventListener("click",async()=>{
 const pin=root.querySelector("#edging-disable-pin")?.value||"";
 if(!await verifyPrivacyCredential(pin,privacy.credential)){notice="That PIN was not accepted.";await renderEdging(root);return;}
 await deleteRecord("settings","edging-privacy");privacy={enabled:false,discreet:false,credential:null};privacyUnlocked=true;notice="Privacy lock disabled.";await renderEdging(root);
});
root.querySelector("#edging-save-settings").addEventListener("click",async()=>{const value=Number(root.querySelector("#edging-rest-target").value);if(!Number.isInteger(value)||value<30||value>600){notice="Choose a rest target between 30 and 600 seconds.";await renderEdging(root);return;}settings={restSeconds:value};await putRecord("edging",{id:"quick-start",kind:"settings",value:settings});notice="Personal Training Quick Start settings saved.";await renderEdging(root);});
 root.querySelector("#edging-start").addEventListener("click",()=>{prepareTrainingAudio();session={mode:"regular",startedAt:new Date().toISOString(),phase:"initial",phaseStartedAt:new Date().toISOString(),measured:false,activeSeconds:0,restSeconds:0,cycles:0};void keepScreenAwake();notice="";renderActive();startClock();});
 root.querySelector("#edging-challenge-start").addEventListener("click",()=>{if(!challenge.available)return;prepareTrainingAudio();session={mode:"challenge",targets:{...challenge.targets},startedAt:new Date().toISOString(),phase:"active",phaseStartedAt:new Date().toISOString(),measured:true,activeSeconds:0,restSeconds:0,cycles:1};void keepScreenAwake();notice="";renderActive();startClock();});
 root.querySelectorAll("[data-delete-edging]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("edging",button.dataset.deleteEdging);notice="Session removed from history.";await renderEdging(root);}));
 root.querySelectorAll("[data-delete-challenge]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("edging",button.dataset.deleteChallenge);notice="Challenge attempt deleted. Future benchmarks will be recalculated.";await renderEdging(root);}));
 root.querySelectorAll("[data-delete-relax]").forEach(button=>button.addEventListener("click",async()=>{await deleteRecord("edging",button.dataset.deleteRelax);notice="Relaxation record deleted.";await renderEdging(root);}));
 await applyPageLayout(root,"edging");
}
