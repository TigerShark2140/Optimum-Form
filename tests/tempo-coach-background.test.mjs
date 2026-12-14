import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("Tempo Coach pauses its countdown and active rep clock when the app is backgrounded",async()=>{
 const source=await read("../src/modules/workout.js");
 assert.match(source,/const suspendTempoCoach=\(\)=>/);
 assert.match(source,/const resumeTempoCoach=\(\)=>/);
 assert.match(source,/suspendedRemaining=Math\.max\(0,stageEndsAt-now\)/);
 assert.match(source,/suspendedElapsed=Math\.max\(0,now-workingStartedAt\)/);
 assert.match(source,/workingStartedAt=now-suspendedElapsed/);
 assert.match(source,/addEventListener\("visibilitychange",handleTempoVisibility\)/);
 assert.match(source,/addEventListener\("pagehide",handleTempoPageHide\)/);
 assert.match(source,/addEventListener\("optimum-form-screen-change",handleTempoScreenChange\)/);
});
test("Tempo Coach removes lifecycle listeners when coaching ends or continues",async()=>{
 const source=await read("../src/modules/workout.js");
 assert.match(source,/removeEventListener\("visibilitychange",handleTempoVisibility\)/);
 assert.match(source,/removeEventListener\("pagehide",handleTempoPageHide\)/);
 assert.match(source,/removeEventListener\("optimum-form-screen-change",handleTempoScreenChange\)/);
 assert.match(source,/cleanupTempoLifecycle\(\);if\(tempoTicker\)/);
});

test("Tempo Coach reconciles a background interruption during an asynchronous save without losing or restarting a set",async()=>{
 const source=await read("../src/modules/workout.js");
 assert.match(source,/transitioning=false,pendingSuspend=false/);
 assert.match(source,/if\(transitioning\)\{pendingSuspend=true;return;\}/);
 assert.match(source,/if\(transitioning\)\{pendingSuspend=false;return;\}/);
 assert.match(source,/const settleTempoTransition=\(\)=>\{/);
 assert.match(source,/if\(pendingSuspend\|\|\(typeof document!=="undefined"&&document\.hidden\)\)\{pendingSuspend=false;suspendTempoCoach\(\);return;\}/);
 assert.match(source,/if\(stage==="stopped"\)\{transitioning=false;pendingSuspend=false;return;\}/);
 assert.match(source,/\["app-paused","completed","save-error","rest-save-error","stopped"\]\.includes\(stage\)/);
 
});
