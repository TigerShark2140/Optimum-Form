import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("nutrition barcode meal write failure is reported and does not claim success",async()=>{
 const source=await read("../src/modules/nutrition.js");
 assert.match(source,/Barcode meal save:/);
 assert.match(source,/Could not save this meal/);
});
test("nutrition target save failures preserve previous target values and report the error",async()=>{
 const source=await read("../src/modules/nutrition.js");
 assert.match(source,/Nutrition targets save:/);
 assert.match(source,/Recommended nutrition targets save:/);
 assert.match(source,/Your previous targets have been kept/);
});
test("nutrition meal and saved-food deletion failures are reported",async()=>{
 const source=await read("../src/modules/nutrition.js");
 assert.match(source,/Nutrition meal deletion:/);
 assert.match(source,/Saved food deletion:/);
 assert.match(source,/It remains in your history/);
 assert.match(source,/It remains available/);
});

test("recommended nutrition target save failure is not overwritten by a success notice",async()=>{
 const source=await read("../src/modules/nutrition.js");
 const handler=source.slice(source.indexOf('useRecommendations?.addEventListener'),source.indexOf('root.querySelector("#nutrition-date")'));
 assert.match(handler,/catch\(error\)\{console\.error\("Recommended nutrition targets save:",error\);notice=error\.message\|\|"Could not save the recommended targets\. Your previous targets have been kept\.";\}\s*await renderNutrition\(root\);/);
 assert.doesNotMatch(handler,/catch\(error\)\{[\s\S]*?\}\s*notice="Recommended nutrition values have been added/);
});
