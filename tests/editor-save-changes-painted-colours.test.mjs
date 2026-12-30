import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("welded custom-part Save Changes serializes painted vertex colours and material settings", () => {
  const start = main.indexOf("function saveCombinedPart()");
  const end = main.indexOf("function loadCreatedPart()", start);
  assert.ok(start >= 0 && end > start, "combined-part save function must be present");
  const save = main.slice(start, end);
  assert.match(save, /getAttribute\("color"\)/);
  assert.match(save, /colors:Array\.from\(color\.array\)/);
  assert.match(save, /colorItemSize:color\.itemSize/);
  assert.match(save, /colorNormalized:!!color\.normalized/);
  assert.match(save, /colorArrayType:color\.array\.constructor\.name/);
  assert.match(save, /materials:captureBodyComponentMaterials\(welded\)/);
  assert.match(save, /localStorage\.setItem\(partsCreatedKey,serialized\)/);
});

test("reloading a welded custom part restores its saved vertex colours and material configuration", () => {
  const start = main.indexOf("function loadCreatedPart()");
  const end = main.indexOf("function selectPartsMesh", start);
  assert.ok(start >= 0 && end > start, "created-part loader must be present");
  const load = main.slice(start, end);
  assert.match(load, /record\.geometry\.colors!==undefined/);
  assert.match(load, /colorTypes\[record\.geometry\.colorArrayType\]/);
  assert.match(load, /record\.geometry\.colors\.length===geometry\.getAttribute\("position"\)\.count\*itemSize/);
  assert.match(load, /new THREE\.BufferAttribute\(new ColorArray\(record\.geometry\.colors\),itemSize,!!record\.geometry\.colorNormalized\)/);
  assert.match(load, /restoreBodyComponentMaterials\(mesh,record\.materials\)/);
  assert.match(load, /item\.vertexColors=true;item\.color\?\.set\("#ffffff"\)/);
});

test("Save Changes continues to update the selected custom part in place without changing Save as New Part", () => {
  const start = main.indexOf('$("#control-save-changes")?.addEventListener');
  const end = main.indexOf('$("#control-save-new")?.addEventListener', start);
  assert.ok(start >= 0 && end > start);
  const handler = main.slice(start, end);
  assert.match(handler, /saveCombinedPart\(\)/);
  assert.match(handler, /savePartsVersion\(\)/);
  assert.match(handler, /saveSelectedBodyComponent\(recordIndex\)/);
  assert.match(html, /Save as New Part \/ Model/);
});
