import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("profile and setup-complete marker are committed atomically",async()=>{
 const app=await read("../src/app.js");
 assert.match(app,/import \{[^}]*putRecords[^}]*\} from "\.\/core\/database\.js"/);
 assert.match(app,/await putRecords\(\[\s*\{storeName:"settings",record:\{id:"profile"/);
 assert.match(app,/\{storeName:"settings",record:\{id:"setupComplete",value:true/);
 assert.doesNotMatch(app,/await putRecord\("settings",\{id:"profile"/);
});
