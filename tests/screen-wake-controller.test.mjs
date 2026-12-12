import test from "node:test";
import assert from "node:assert/strict";
import { createScreenWakeController } from "../src/modules/screen-wake.js";

function eventTarget(){
 const listeners=new Map();
 return {
  addEventListener(name,callback){const list=listeners.get(name)||[];list.push(callback);listeners.set(name,list);},
  async dispatch(name){for(const callback of listeners.get(name)||[])await callback();}
 };
}

test("screen wake releases a late lock request after the user ends the session",async()=>{
 const documentRef=eventTarget();documentRef.visibilityState="visible";
 let resolveRequest,releaseCount=0;
 const navigatorRef={wakeLock:{request:()=>new Promise(resolve=>{resolveRequest=resolve;})}};
 const controller=createScreenWakeController({navigatorRef,documentRef,windowRef:eventTarget()});
 const pending=controller.keepScreenAwake();
 await controller.allowScreenToSleep();
 const lock={released:false,addEventListener(){},async release(){this.released=true;releaseCount++;}};
 resolveRequest(lock);
 assert.equal(await pending,false);
 assert.equal(lock.released,true);
 assert.equal(releaseCount,1);
});

test("screen wake is reacquired when the page becomes visible again",async()=>{
 const documentRef=eventTarget();documentRef.visibilityState="visible";
 let requests=0;
 const locks=[];
 const navigatorRef={wakeLock:{async request(){
  requests++;
  const lock={released:false,listener:null,addEventListener(name,callback){if(name==="release")this.listener=callback;},async release(){if(this.released)return;this.released=true;this.listener?.();}};
  locks.push(lock);return lock;
 }}};
 const controller=createScreenWakeController({navigatorRef,documentRef,windowRef:eventTarget()});
 assert.equal(await controller.keepScreenAwake(),true);
 documentRef.visibilityState="hidden";
 await locks[0].release();
 await documentRef.dispatch("visibilitychange");
 assert.equal(requests,1);
 documentRef.visibilityState="visible";
 await documentRef.dispatch("visibilitychange");
 assert.equal(requests,2);
 assert.equal(locks[1].released,false);
 await controller.allowScreenToSleep();
});
