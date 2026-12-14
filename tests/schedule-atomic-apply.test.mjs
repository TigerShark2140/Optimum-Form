import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("schedule template and alternating rotation application save all activities atomically",async()=>{
 const source=await read("../src/modules/schedule.js");
 assert.match(source,/import \{[^}]*putRecords[^}]*\} from "\.\.\/core\/database\.js"/);
 assert.equal((source.match(/await putRecords\(createdRecords\.map\(record=>\(\{storeName:"schedule",record\}\)\)\)/g)||[]).length,2);
 assert.match(source,/No new activities were saved/);
 assert.match(source,/allRecords\.push\(\.\.\.createdRecords\)/);
});
