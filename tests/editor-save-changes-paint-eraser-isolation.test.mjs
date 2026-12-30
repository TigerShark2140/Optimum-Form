import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Parts & Apparel offers in-place Save Changes separately from Save as New Part", () => {
  assert.match(html, /id="control-save-changes"/);
  assert.match(html, /Save Changes/);
  assert.match(html, /id="control-save-new"/);
  assert.match(html, /Save as New Part \/ Model/);
  assert.match(main, /\$\("#control-save-changes"\)\?\.addEventListener\("click",async\(\)=>\{/);
});

test("Save Changes preserves the saved part name and category and routes to its original store", () => {
  const start = main.indexOf('$("#control-save-changes")?.addEventListener');
  const end = main.indexOf('$("#control-save-new")?.addEventListener', start);
  assert.ok(start >= 0 && end > start, "Save Changes handler must be present before Save as New");
  const handler = main.slice(start, end);
  assert.match(handler, /record\.name;partsNewPartCategory\.value=record\.category\|\|"body-parts"/);
  assert.match(handler, /await saveSelectedBodyComponent\(recordIndex\)/);
  assert.match(handler, /saveCombinedPart\(\)/);
  assert.match(handler, /savePartsVersion\(\)/);
  assert.match(handler, /Built-in parts cannot be overwritten/);
});

test("body-component replacement updates the selected record and cleans up its prior offline payload", () => {
  assert.match(main, /async function saveSelectedBodyComponent\(updateRecordIndex=null\)/);
  assert.match(main, /Number\.isInteger\(updateRecordIndex\)&&updateRecordIndex>=0&&updateRecordIndex<records\.length\?updateRecordIndex/);
  assert.match(main, /oldPayloadKey=existing>=0\?records\[existing\]\.payloadKey:null/);
  assert.match(main, /if\(oldPayloadKey&&oldPayloadKey!==payloadKey\)/);
  assert.match(main, /deleteBodyComponentPayload\(oldPayloadKey\)/);
});

test("switching paint, erase, or another Parts tool flushes and clears any previous stroke", () => {
  assert.match(main, /function setControlCentreTool\(tool\)\{\s*\/\/ Flush the previous stroke[\s\S]*?endSelectedPartMove\(\);paintStrokeMesh=null;paintStrokeSnapshot=null;eraserStrokeMesh=null;eraserStrokeSnapshot=null;/);
  assert.match(main, /partsToolSelect\?\.addEventListener\("change",\(\)=>\{if\(partsTool!==partsToolSelect\.value\)\{endSelectedPartMove\(\);paintStrokeMesh=null;paintStrokeSnapshot=null;eraserStrokeMesh=null;eraserStrokeSnapshot=null;\}/);
});

test("pointer actions are dispatched exclusively by the currently selected tool", () => {
  const start = main.indexOf("function handlePartsPointerDown(event)");
  const end = main.indexOf("function moveSelectedPart(event)", start);
  assert.ok(start >= 0 && end > start);
  const handler = main.slice(start, end);
  assert.match(handler, /const tool=activeSection==="parts"\?partsTool:modelMode\?modelEditTool:"off"/);
  assert.match(handler, /if\(tool==="paint"\|\|tool==="paint-face"\)/);
  assert.match(handler, /if\(tool==="erase"\)/);
  assert.match(handler, /paintStrokeActive=true/);
  assert.match(handler, /eraserStrokeActive=true/);
});

test("the eraser path never reads or applies the previously selected paint colour", () => {
  const start = main.indexOf("function erasePartsAt(event)");
  const end = main.indexOf("let partsDragState=null", start);
  assert.ok(start >= 0 && end > start);
  const eraser = main.slice(start, end);
  assert.doesNotMatch(eraser, /control-paint-colour|optimumUniversalPaintTone|lastPaintTone|paintPartsAt/);
  assert.match(eraser, /if\(eraserMode==="hide"\)hidden\.add\(face\);else erased\.add\(face\)/);
});
