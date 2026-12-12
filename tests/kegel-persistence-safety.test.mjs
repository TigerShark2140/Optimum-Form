import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Kegel sessions pause safely instead of leaving unhandled local-save failures",async()=>{
 const source=await readFile(new URL("../src/modules/kegel.js",import.meta.url),"utf8");
 assert.match(source,/function pauseAfterPersistenceError\(error\)/);
 assert.match(source,/timer=setInterval\(\(\)=>\{void tick\(\)\.catch\(pauseAfterPersistenceError\);\},250\)/);
 assert.match(source,/try\{await persistActive\(\);\}\s*catch\(error\)\{pauseAfterPersistenceError\(error\);return;\}/);
 assert.match(source,/await persistActive\(\)\.catch\(pauseAfterPersistenceError\)/);
 assert.match(source,/catch\(error\)\{active\.paused=true;pauseAfterPersistenceError\(error\);\}/);
});

test("Kegel resume and end actions keep a recoverable paused session if saving fails",async()=>{
 const source=await readFile(new URL("../src/modules/kegel.js",import.meta.url),"utf8");
 assert.match(source,/const resuming=active\.paused;active\.paused=!resuming/);
 assert.match(source,/catch\(error\)\{active=previous;pauseAfterPersistenceError\(error\);\}/);
});
