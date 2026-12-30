import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Control Centre places the universal colour wheel and paint tools together in row four", () => {
  assert.match(html, /data-control-row="4"[\\s\\S]*?id="control-paint-colour"[\\s\\S]*?id="control-reset-paint"[\\s\\S]*?id="control-paint-triangle"[\\s\\S]*?id="control-paint-toggle"/i);
  assert.match(html, /Universal Colour Wheel/);
  assert.doesNotMatch(html, /data-appearance-detail-kind="(?:nippleColor|penisHeadColor|vaginalSlitColor)"/);
  assert.doesNotMatch(html, /data-appearance-color=/);
  assert.doesNotMatch(html, /id="control-centre-colours"/);
  const paintToneHandler = main.slice(main.indexOf("const syncUniversalPaintTone="), main.indexOf("rotateViewButton?.addEventListener", main.indexOf("const syncUniversalPaintTone=")));
  assert.ok(paintToneHandler.includes("window.__optimumUniversalPaintTone=picker.value"));
  assert.doesNotMatch(paintToneHandler, /__optimumAppearance|clothingColor|setParts/);
  assert.ok(paintToneHandler.includes('document.addEventListener("input",event=>{if(event.target?.id==="control-paint-colour")syncUniversalPaintTone();},true)'));
});

test("Parts painting supports selected assemblies and has an iPhone-safe surface hit fallback", () => {
  assert.match(main, /function paintPartsAt\(event,singleFaceOnly=false\)/);
  assert.match(main, /nearestPixels<=34\)hit=nearest/);
  assert.doesNotMatch(main, /Skin painting is available after selecting the Male or Female body target/);
  assert.match(main, /mesh\.userData\.lastPaintTone=tone/);
});

test("Rotate Object displays three visible orientation rings around the selected object's bounds", () => {
  assert.match(main, /Selected part three-axis orientation rings/);
  assert.match(main, /makeRing\("x",0x29d391/);
  assert.match(main, /makeRing\("y",0x48b6ff/);
  assert.match(main, /makeRing\("z",0x087dff/);
  assert.match(main, /target\.worldToLocal\(center\.clone\(\)\)/);
  assert.match(main, /intersectObject\(rotateGizmoRoot,true\)/);
});

test("shared Control Centre still exposes weld, extract, and rotation actions", () => {
  assert.match(html, /id="control-centre"/);
  assert.match(html, /id="control-weld-mesh"/);
  assert.match(html, /id="control-extract-surface"/);
  assert.match(html, /id="control-rotate-object"/);
  assert.match(main, /\$\("#control-weld-mesh"\)\?\.addEventListener/);
  assert.match(main, /\$\("#control-extract-surface"\)\?\.addEventListener/);
});


test("New part/model category and title occupy rows eight and nine of the Control Centre", () => {
  assert.match(html, /data-control-row="8"[^>]*for="control-save-category"/);
  assert.match(html, /data-control-row="9"[^>]*for="control-save-name"/);
  for (const oldId of ["model-save-name","parts-save-name","parts-new-part-name","parts-new-part-category","parts-body-component-name","parts-body-component-category"]) {
    assert.doesNotMatch(html, new RegExp('id="'+oldId+'"'));
  }
  assert.match(main, /partsNewPartName=\$\("#control-save-name"\),partsNewPartCategory=\$\("#control-save-category"\)/);
  assert.match(main, /bodyPartName=\$\("#control-save-name"\)/);
  assert.match(main, /const modelNameInput=\$\("#control-save-name"\)/);
  assert.match(main, /function partsMessage\(message\)\{if\(partsStatus\)partsStatus\.textContent=message;const centreStatus=\$\("#control-centre-status"\);if\(centreStatus\)centreStatus\.textContent=message;\}/);
  assert.match(main, /const setModelSaveStatus=message=>\{if\(modelStatus\)modelStatus\.textContent=message;const centreStatus=\$\("#control-centre-status"\);if\(centreStatus\)centreStatus\.textContent=message;\};/);
  assert.match(main, /try\{const rows=profileStore\(\),section=activeSection,found=rows\.findIndex\(x=>x\.name\.toLowerCase\(\)===name\.toLowerCase\(\)&&x\.section===section\),payload=captureModelProfile\(name\);/);
  assert.match(main, /try\{const saves=readPartsSaves\(\),existing=saves\.findIndex/);
  assert.match(main, /try\{const sex=target===\"male-body\"\|\|target===\"legacy-1\"\?\"male\"/);
  assert.match(main, /if\(isMainBodyPartsTarget\(\)&&selectedPartMesh\?\.userData\?\.modelEditCopy\)\{saveSelectedBodyComponent\(\);return;\}/);
  assert.match(main, /if\(isCombined\)\{saveCombinedPart\(\);return;\}/);
});
