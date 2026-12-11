export function createScreenWakeController({navigatorRef,documentRef,windowRef}={}) {
 let wakeLock=null,wanted=false,pending=null,requestRevision=0;
 const visible=()=>documentRef?.visibilityState==="visible";
 async function keepScreenAwake(){
  wanted=true;
  if(!navigatorRef?.wakeLock||!visible())return false;
  if(wakeLock&&!wakeLock.released)return true;
  if(pending)return pending;
  const revision=requestRevision;
  let retryAfterStale=false;
  pending=navigatorRef.wakeLock.request("screen").then(lock=>{
   if(!wanted||revision!==requestRevision||!visible()){
    void lock.release().catch(()=>{});
    retryAfterStale=wanted&&revision!==requestRevision&&visible();
    return false;
   }
   wakeLock=lock;
   lock.addEventListener("release",()=>{
    if(wakeLock===lock)wakeLock=null;
    if(wanted&&visible())void keepScreenAwake();
   },{once:true});
   return true;
  }).catch(()=>false).finally(()=>{
   pending=null;
   if(retryAfterStale&&wanted&&visible())void keepScreenAwake();
  });
  return pending;
 }
 async function allowScreenToSleep(){
  wanted=false;
  requestRevision++;
  const lock=wakeLock;
  wakeLock=null;
  if(lock){try{await lock.release();}catch{}}
 }
 if(documentRef?.addEventListener)documentRef.addEventListener("visibilitychange",()=>{
  if(wanted&&visible())void keepScreenAwake();
 });
 if(windowRef?.addEventListener)windowRef.addEventListener("pagehide",()=>{
  wanted=false;
  requestRevision++;
  const lock=wakeLock;
  wakeLock=null;
  if(lock)void lock.release().catch(()=>{});
 });
 return {keepScreenAwake,allowScreenToSleep};
}
const controller=createScreenWakeController({
 navigatorRef:typeof navigator!=="undefined"?navigator:null,
 documentRef:typeof document!=="undefined"?document:null,
 windowRef:typeof window!=="undefined"?window:null
});
export const keepScreenAwake=controller.keepScreenAwake;
export const allowScreenToSleep=controller.allowScreenToSleep;
