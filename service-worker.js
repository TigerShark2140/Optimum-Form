const CACHE_NAME = "optimum-form-shell-v47";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./styles/app.css",
  "./src/app.js",
  "./src/modules/workout.js",
  "./src/modules/schedule.js",
  "./src/modules/reminders.js",
  "./src/modules/nutrition.js",
  "./src/data/foods.js",
  "./src/modules/kegel.js",
  "./src/modules/edging.js",
  "./src/modules/edging-challenge.js",
  "./src/modules/edging-privacy.js",
  "./src/modules/edging-backup.js",
  "./src/modules/progress.js",
  "./src/modules/backup.js",
  "./src/modules/training-cues.js",
  "./src/core/database.js",
  "./assets/app-icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});


function readPushEligibility(activityId) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("optimum-form",1);
    request.onerror=()=>reject(request.error||new Error("Local reminder data unavailable"));
    request.onsuccess=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains("schedule")||!db.objectStoreNames.contains("settings")){db.close();resolve(false);return;}
      const tx=db.transaction(["schedule","settings"],"readonly");
      const schedule=tx.objectStore("schedule");
      const activityRequest=schedule.get(activityId);
      const statusRequest=schedule.get("training-status");
      const preferencesRequest=tx.objectStore("settings").get("preferences");
      tx.oncomplete=()=>{
        const activity=activityRequest.result;
        const status=statusRequest.result?.status||"active";
        const remindersEnabled=Boolean(preferencesRequest.result?.value?.scheduleReminders);
        const today=new Date();
        const dateKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
        const training=["workout","recovery","kegel","edging"].includes(activity?.category);
        const occurrenceReminder=activity?.occurrenceOverrides?.[dateKey]?.reminderEnabled??activity?.reminderEnabled;
        const completed=(activity?.completedDates||[]).includes(dateKey);
        const skipped=(activity?.skippedDates||[]).includes(dateKey);
        const eligible=remindersEnabled&&activity?.kind==="activity"&&occurrenceReminder===true&&!completed&&!skipped&&!(status==="paused"&&training);
        db.close();
        resolve(eligible);
      };
      tx.onerror=()=>{db.close();reject(tx.error||new Error("Could not read local reminder settings"));};
      tx.onabort=()=>{db.close();reject(tx.error||new Error("Local reminder check was cancelled"));};
    };
  });
}

self.addEventListener("push",(event)=>{
  event.waitUntil((async()=>{
    try{
      const payload=event.data?.json();
      const activityId=typeof payload?.activityId==="string"?payload.activityId:"";
      if(!activityId||!(await readPushEligibility(activityId)))return;
      await self.registration.showNotification("Optimum Form",{
        body:"A scheduled activity is due.",
        icon:"./assets/app-icon.svg",
        badge:"./assets/app-icon.svg",
        tag:"optimum-form-schedule-"+activityId,
        renotify:false,
        data:{url:"./"}
      });
    }catch(error){
      // Invalid or unavailable local state fails closed: no notification is shown.
    }
  })());
});

self.addEventListener("notificationclick",(event)=>{
  event.notification.close();
  const target=new URL("./",self.location.origin).href;
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for(const client of windows){
      if("focus" in client){await client.focus();return;}
    }
    if(self.clients.openWindow)await self.clients.openWindow(target);
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
      return cached || networkFetch;
    })
  );
});