import { getRecord } from "../core/database.js";

let audioContext=null;
const canVibrate=()=>typeof navigator!=="undefined"&&typeof navigator.vibrate==="function";

function getTrainingAudioContext(){
 const AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!AudioContextClass)return null;
 if(!audioContext||audioContext.state==="closed")audioContext=new AudioContextClass();
 return audioContext;
}

function emitTrainingTone(frequency=660,peak=0.12,duration=0.18){
 if(!audioContext||audioContext.state!=="running")return false;
 const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
 const now=audioContext.currentTime;
 oscillator.type="sine";
 oscillator.frequency.value=frequency;
 gain.gain.setValueAtTime(0.0001,now);
 gain.gain.exponentialRampToValueAtTime(peak,now+0.015);
 gain.gain.exponentialRampToValueAtTime(0.0001,now+duration);
 oscillator.connect(gain);
 gain.connect(audioContext.destination);
 oscillator.start(now);
 oscillator.stop(now+duration+0.01);
 return true;
}

// Call directly from a user-initiated action. Resume any non-running context,
// including an iOS-interrupted one, and recreate it if the browser closed it.
export function prepareTrainingAudio(){
 try{
  const context=getTrainingAudioContext();
  if(!context)return false;
  if(context.state!=="running")void context.resume().catch(()=>{});
  return true;
 }catch{return false;}
}

// This test tone is deliberately started from the Test Sound button's tap,
// without waiting for IndexedDB or another asynchronous operation.
export function playTrainingTestTone(){
 try{
  const context=getTrainingAudioContext();
  if(!context)return false;
  if(context.state==="running")return emitTrainingTone(660,0.14,0.24);
  void context.resume().then(()=>emitTrainingTone(660,0.14,0.24)).catch(()=>{});
  return true;
 }catch{return false;}
}


let cachedTrainingPreferences={audioCues:true,spokenCoaching:false,vibration:false};
export function primeTrainingAudioPreferences(value){
 cachedTrainingPreferences={...cachedTrainingPreferences,...(value||{})};
}

// Keep the cue path synchronous once a session starts. On iOS, waiting for
// IndexedDB before resuming Web Audio can lose the original tap gesture.
export function playKegelPhaseCue(phase){
 const preferences=cachedTrainingPreferences;
 const squeezing=phase==="longHold"||phase==="quickSqueeze";
 const playNotes=()=>{
  if(!preferences.audioCues||!audioContext||audioContext.state!=="running")return;
  try{
   const notes=squeezing?[880,1108.73,1396.91]:[392,311.13,261.63];
   notes.forEach((frequency,index)=>{
    const start=audioContext.currentTime+index*0.22;
    const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
    oscillator.type=squeezing?"sine":"triangle";
    oscillator.frequency.setValueAtTime(frequency,start);
    gain.gain.setValueAtTime(0.0001,start);
    gain.gain.exponentialRampToValueAtTime(squeezing?0.13:0.15,start+0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001,start+0.19);
    oscillator.connect(gain);gain.connect(audioContext.destination);
    oscillator.start(start);oscillator.stop(start+0.205);
   });
  }catch{}
 };
 if(preferences.audioCues){
  try{
   const context=getTrainingAudioContext();
   if(context){
    if(context.state==="running")playNotes();
    else void context.resume().then(playNotes).catch(()=>{});
   }
  }catch{}
 }
 const message=squeezing?"Gently squeeze":"Release completely";
 if(preferences.spokenCoaching&&typeof speechSynthesis!=="undefined"&&typeof SpeechSynthesisUtterance!=="undefined"){
  try{speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(message);utterance.rate=0.92;utterance.volume=0.75;speechSynthesis.speak(utterance);}catch{}
 }
 if(preferences.vibration&&canVibrate()){try{navigator.vibrate([35,45,35]);}catch{}}
}

export async function playTrainingCue(message,{area="workout",tone="default"}={}) {
 let preferences={audioCues:true,spokenCoaching:false,vibration:false};
 try {
  if(area==="edging"){
   const saved=await getRecord("settings","edging-audio");
   const value=saved?.value||{};
   preferences={audioCues:value.subtle!==false,spokenCoaching:Boolean(value.spoken),vibration:Boolean(value.vibration)};
  }else{
   const saved=await getRecord("settings","preferences");
   preferences={...preferences,...(saved?.value||{})};
  }
 } catch {
  // Optional cues must never interrupt a workout or timed session if storage is unavailable.
  preferences={audioCues:false,spokenCoaching:false,vibration:false};
 }
 if(preferences.audioCues){
  try{
   const context=getTrainingAudioContext();
   if(context){
    if(context.state!=="running")await context.resume();
    const frequency=tone==="lower"?520:tone==="lift"?820:area==="kegel"?520:660;
    emitTrainingTone(frequency,0.12,0.18);
   }
  }catch{}
 }
 if(preferences.spokenCoaching&&typeof speechSynthesis!=="undefined"&&typeof SpeechSynthesisUtterance!=="undefined"){
  try{speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(String(message));utterance.rate=0.92;utterance.volume=0.75;speechSynthesis.speak(utterance);}catch{}
 }
 if(preferences.vibration&&canVibrate()){
  try{navigator.vibrate(area==="kegel"?[35,45,35]:[55]);}catch{}
 }
}

export function stopTrainingSpeech(){
 if(typeof speechSynthesis!=="undefined")speechSynthesis.cancel();
}
