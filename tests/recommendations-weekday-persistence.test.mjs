import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("weekly recommendations retain their intended weekday and save as one transaction",async()=>{
 const source=await read("../src/modules/recommendations.js");
 assert.match(source,/import \{[^}]*putRecords[^}]*\} from "\.\.\/core\/database\.js"/);
 assert.match(source,/function dateForDay\(startDate,day\)/);
 assert.match(source,/date:dateForDay\(startDate,item\.day\)/);
 assert.match(source,/await putRecords\(changes\)/);
 assert.match(source,/storeName:"settings",record:\{id:"trainingRecommendations"/);
 assert.doesNotMatch(source,/date:startDate,time:item\.time/);
 assert.doesNotMatch(source,/await putRecord\("schedule"/);
});
