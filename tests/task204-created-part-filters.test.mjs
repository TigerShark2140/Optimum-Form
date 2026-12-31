import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("created parts can be filtered by category and model without changing saved record indices", () => {
  assert.match(html, /id="parts-created-category-filter"/);
  assert.match(html, /id="parts-created-sex-filter"/);
  assert.match(main, /const partsCreatedCategoryFilter=\$\("#parts-created-category-filter"\),partsCreatedSexFilter=\$\("#parts-created-sex-filter"\)/);
  assert.match(main, /parts\.map\(\(part,index\)=>\(\{part,index\}\)\)/);
  assert.match(main, /option\.value=String\(index\)/);
  assert.match(main, /partCategory===category/);
  assert.match(main, /partSex===sex/);
  assert.match(main, /part\.target==="male-body"\|\|part\.target==="legacy-1"\?"male":part\.target==="female-body"\?"female":"other"/);
});

test("newly saved parts retain their sex and category metadata for filtering", () => {
  assert.match(main, /const target=partsTargetSelect\.value;/);
  assert.match(main, /const sex=target==="male-body"\|\|target==="legacy-1"\?"male":target==="female-body"\?"female":"other"/);
  assert.match(main, /version:7,name,category,sex,target,modelId/);
  assert.match(main, /partsCreatedCategoryFilter\?\.addEventListener\("change",refreshSavedPartFilters\)/);
  assert.match(main, /partsCreatedSexFilter\?\.addEventListener\("change",refreshSavedPartFilters\)/);
});

test("saved-part filters remain backward compatible with older local records", () => {
  assert.match(main, /part\.category\|\|"body-parts"/);
  assert.match(main, /part\.sex\|\|\(part\.target===/);
  assert.match(main, /part\.category\|\|"Body Parts"/);
});

test("body components require a category and are filtered by category and model", () => {
  assert.match(html, /id="control-save-category"/);
  assert.doesNotMatch(html, /id="parts-body-component-category"/);
  assert.match(main, /category=partsNewPartCategory\?\.value\|\|""/);
  assert.match(main, /Choose a category before saving this body component/);
  assert.match(main, /version:7,encoding:"gzip-binary-base64",payloadStorage:"indexeddb",payloadKey,rawByteLength:packed\.byteLength,name,category,sex,target/);
  assert.match(main, /recordCategory===category/);
  assert.match(main, /recordSex===sex/);
  assert.match(main, /refreshSavedPartFilters=\(\)=>\{populateCreatedParts\(\);populateBodyComponents\(\);\}/);
});

test("created parts require an explicit category and do not collide across targets",()=>{
  assert.match(html,/id="control-save-category"/);
  assert.doesNotMatch(html,/id="parts-new-part-category"/);
  assert.match(main,/const category=partsNewPartCategory\?\.value\|\|""/);
  assert.match(main,/Choose a category before saving this part/);
  assert.match(main,/p\.target===target/);
  assert.match(main,/currentParts\.findIndex\(p=>p\.name\.toLowerCase\(\)===name\.toLowerCase\(\)&&\(p\.category\|\|"body-parts"\)===category&&p\.target===target\)/);
});
