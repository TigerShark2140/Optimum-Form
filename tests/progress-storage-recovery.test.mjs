import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("progress measurement save and delete failures are handled visibly",async()=>{
 const source=await read("../src/modules/progress.js");
 assert.match(source,/Custom measurement save:/);
 assert.match(source,/Custom measurement deletion:/);
 assert.match(source,/Could not save this measurement/);
 assert.match(source,/Could not delete this measurement/);
});
test("Photo Library PIN credential lookup is covered by its error handler",async()=>{
 const source=await read("../src/modules/progress.js");
 assert.match(source,/photo-library-pin-form[\s\S]*?try\{\s*const credential=await getRecord\("settings","photo-library-privacy"\)/);
});
