import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("exercise demonstration photos are resized and capped before local storage", async () => {
 const workout = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
 assert.match(workout, /dataUrlOut\.length>350000/);
 assert.match(workout, /attempt<4/);
 assert.match(workout, /photo is still too large after compression/);
});

test("Progress camera stops and countdown is cancelled when leaving, hiding or unloading the screen", async () => {
 const source = await readFile(new URL("../src/modules/progress.js", import.meta.url), "utf8");
 assert.match(source, /const stopAndHideCamera=\(\)=>\{stopProgressCamera\(\);if\(cameraPanel\)cameraPanel\.hidden=true;\}/);
 assert.match(source, /document\.addEventListener\("visibilitychange",onCameraVisibilityChange\)/);
 assert.match(source, /window\.addEventListener\("optimum-form-screen-change",onCameraScreenChange\)/);
 assert.match(source, /window\.addEventListener\("pagehide",onCameraPageHide\)/);
 assert.match(source, /const stopProgressCamera=\(\)=>\{[\s\S]*stopCameraCountdown\(\);[\s\S]*track\.stop\(\)/);
});

test("Progress camera permission requests cannot activate after leaving or hiding the screen", async () => {
 const source = await readFile(new URL("../src/modules/progress.js", import.meta.url), "utf8");
 assert.match(source, /cameraRequestRevision=0/);
 assert.match(source, /const requestRevision=\+\+cameraRequestRevision/);
 assert.match(source, /requestRevision!==cameraRequestRevision\|\|document\.visibilityState==="hidden"/);
 assert.match(source, /cameraRequestRevision\+\+;stopCameraCountdown\(\)/);
});
