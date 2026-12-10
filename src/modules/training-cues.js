import { getRecord } from "../core/database.js";

let audioContext=null;
const canVibrate=()=>typeof navigator!=="undefined"&&typeof navigator.vibrate==="function";

// Call directly from a user-initiated session-start action. iOS Safari may
// reject audio started later by a timer unless the AudioContext was unlocked
// during a user gesture.
export function prepareTrainingAudio(){
 try{
  const AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AudioContextClass)return false;
  audioContext=audioContext||new AudioContextClass();
  if(audioContext.state==="suspended")void audioContext.resume().catch(()=>{});
  return true;
 }catch{return false;}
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
   const AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(AudioContextClass){
    audioContext=audioContext||new AudioContextClass();
    if(audioContext.state==="suspended")await audioContext.resume();
    const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
    oscillator.type="sine";
    oscillator.frequency.value=tone==="lower"?520:tone==="lift"?820:area==="kegel"?520:660;
    gain.gain.setValueAtTime(0.0001,audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.035,audioContext.currentTime+0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001,audioContext.currentTime+0.13);
    oscillator.connect(gain);gain.connect(audioContext.destination);
    oscillator.start();oscillator.stop(audioContext.currentTime+0.14);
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
