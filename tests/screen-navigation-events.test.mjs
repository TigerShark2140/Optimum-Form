import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
const workout=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
test("screen navigation normalizes Anatomy Centre aliases and notifies modules before replacing the screen",()=>{
 const start=app.indexOf("function showScreen(name, options={})");
 const end=app.indexOf("\nfunction ",start+12);
 const showScreen=app.slice(start,end>start?end:start+1800);
 assert.match(showScreen,/\["anatomy-atlas", "muscle-recovery", "rehabilitation"\]/);
 assert.match(showScreen,/name = "anatomy-centre"/);
 assert.match(showScreen,/if\(currentScreen&&currentScreen!==name\)window\.dispatchEvent\(new CustomEvent\("optimum-form-screen-change",\{detail:\{screen:name,previous:currentScreen\}\}\)\)/);
 assert.ok(showScreen.indexOf('name = "anatomy-centre"') < showScreen.indexOf('optimum-form-screen-change'));
 assert.match(workout,/function handleWorkoutScreenChange\(event\)/);
 assert.match(workout,/event\.detail\?\.previous!== "workout"\|\|event\.detail\?\.screen=== "workout"/);
});
