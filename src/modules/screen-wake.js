let wakeLock=null,wanted=false,pending=null;

export async function keepScreenAwake(){
 wanted=true;
 if(!("wakeLock" in navigator)||document.visibilityState!=="visible")return false;
 if(wakeLock&&!wakeLock.released)return true;
 if(pending)return pending;
 pending=navigator.wakeLock.request("screen").then(lock=>{
  wakeLock=lock;
  lock.addEventListener("release",()=>{
   if(wakeLock===lock)wakeLock=null;
   if(wanted&&document.visibilityState==="visible")void keepScreenAwake();
  },{once:true});
  return true;
 }).catch(()=>false).finally(()=>{pending=null;});
 return pending;
}

export async function allowScreenToSleep(){
 wanted=false;
 const lock=wakeLock;
 wakeLock=null;
 if(lock){try{await lock.release();}catch{}}
}

if(typeof document!=="undefined")document.addEventListener("visibilitychange",()=>{
 if(wanted&&document.visibilityState==="visible")void keepScreenAwake();
});
if(typeof window!=="undefined")window.addEventListener("pagehide",()=>{
 wanted=false;
 const lock=wakeLock;
 wakeLock=null;
 if(lock)void lock.release().catch(()=>{});
});
