import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("schedule saves and deletes all use visible storage failure recovery",async()=>{
 const source=await read("../src/modules/schedule.js");
 assert.ok(source.includes("const persistScheduleChange=async operation=>{try{await operation();return true;}catch(error)"));
 assert.equal((source.match(/persistScheduleChange\(\(\)=>/g)||[]).length,14);
 assert.doesNotMatch(source,/await (?:putRecord|deleteRecord)\("(?:schedule|settings)",/);
 assert.match(source,/Your previous calendar data has been kept/);
});
