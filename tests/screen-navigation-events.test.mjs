import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
const workout=await readFile(new URL("../src/modules/workout.js",import.meta.url),"utf8");
test("screen navigation notifies session modules before replacing the current screen",()=>{
 assert.match(app,/function showScreen\(name, options=\{\}\)\s*\{\s*if\(currentScreen&&currentScreen!==name\)window\.dispatchEvent\(new CustomEvent\("optimum-form-screen-change",\{detail:\{screen:name,previous:currentScreen\}\}\)\)/);
 assert.match(workout,/function handleWorkoutScreenChange\(event\)/);
 assert.match(workout,/event\.detail\?\.previous!=="workout"\|\|event\.detail\?\.screen==="workout"/);
});
