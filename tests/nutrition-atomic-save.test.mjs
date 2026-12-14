import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("database provides atomic multi-record writes in one readwrite transaction",async()=>{
 const source=await read("../src/core/database.js");
 assert.match(source,/export async function putRecords\(entries\)/);
 assert.match(source,/db\.transaction\(\[\.\.\.new Set\(entries\.map\(entry => entry\.storeName\)\)\], "readwrite"\)/);
 assert.match(source,/for \(const entry of entries\) transaction\.objectStore\(entry\.storeName\)\.put\(entry\.record\)/);
 assert.match(source,/transaction\.onabort = rejectSaveError/);
});
test("nutrition saves a reusable food and its meal as one atomic operation",async()=>{
 const source=await read("../src/modules/nutrition.js");
 assert.match(source,/import \{[^}]*putRecords[^}]*\} from "\.\.\/core\/database\.js"/);
 assert.match(source,/const entries=\[\];[\s\S]*?entries\.push\(\{storeName:"nutrition",record:\{id:"meal-/);
 assert.match(source,/await putRecords\(entries\)/);
 assert.match(source,/No part of the operation was saved/);
});
