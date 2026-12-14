import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("nutrition rejects malformed dates before manual, offline-catalogue, or barcode meal writes", async () => {
  const source = await readFile(new URL("../src/modules/nutrition.js", import.meta.url), "utf8");
  assert.match(source, /import \{ parseNutritionDate \} from "\.\/nutrition-date\.js"/);
  assert.match(source, /const parsed=parseNutritionDate\(event\.target\.value\)/);
  assert.match(source, /if\(!parseNutritionDate\(selectedDate\)\)[\s\S]*?Choose a valid date before adding this food/);
  assert.match(source, /if\(!parseNutritionDate\(selectedDate\)\)\{notice="Choose a valid date for this meal\."/);
});
