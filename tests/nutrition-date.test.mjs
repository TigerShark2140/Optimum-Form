import test from "node:test";
import assert from "node:assert/strict";
import { parseNutritionDate } from "../src/modules/nutrition-date.js";

test("nutrition dates accept real calendar dates and reject impossible or malformed dates",()=>{
 assert.equal(parseNutritionDate("2026-12-11") instanceof Date,true);
 assert.equal(parseNutritionDate("2024-02-29") instanceof Date,true);
 for(const value of ["2026-02-29","2026-02-30","2025-02-29","2026-13-01","2026-00-10","2026-04-31","26-12-11","2026-12-11T12:00:00Z",""])assert.equal(parseNutritionDate(value),null,value);
});
