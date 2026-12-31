import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const options = readFileSync(new URL("../optimum-3d-editor/src/appearance-options.js", import.meta.url), "utf8");
const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Parts appearance controls keep independent in-memory selections", () => {
  assert.match(options, /const partsSelections=structuredClone\(selections\)/);
  assert.match(options, /partsOverrides\[sex\]\[kind\]=true/);
  assert.match(options, /else if\(!partsOverrides\[sex\]\[kind\]\)partsSelections\[sex\]\[kind\]=store\[sex\]\[kind\]/);
  assert.match(options, /function isPartsControl\(control\)/);
  assert.match(options, /parts=isPartsControl\(control\),store=parts\?partsSelections:selections/);
  assert.match(options, /if\(!parts\)save\(\)/);
  assert.match(options, /host:parts\?"parts":"model"/);
  assert.match(options, /syncSex\(sex,parts\?"parts":"model"\)/);
  assert.match(options, /partsState:\(\)=>structuredClone\(partsSelections\)/);
  assert.match(main, /activeSection==="parts"\?window\.__optimumAppearance\?\.partsState\?\.\(\):window\.__optimumAppearance\?\.state\?\.\(\)/);
});

test("Parts appearance selection displays only the chosen standalone item", () => {
  assert.match(main, /function updatePartsAppearancePreview\(detail\)/);
  assert.match(main, /appearance\?\.apply\(\{\[detail\.kind\]:detail\.value\}\)/);
  assert.match(main, /modelRoot\.traverse\(object=>\{if\(object\.isMesh\)object\.visible=false;\}\)/);
  assert.match(main, /preview\.traverse\(object=>\{if\(object\.isMesh\)object\.visible=true;\}\)/);
  assert.match(main, /item\.userData\?\.clothingStyle===style/);
  assert.match(main, /Selected .*standalone Parts preview/);
  assert.match(main, /activeSection==="parts"&&!target\.startsWith\("stl-"\)&&partsPreviewSelection\.kind==="genitalia"/);
});

test("leaving Parts restores the model appearance selections", () => {
  assert.match(main, /activeSection==="parts"&&section!=="parts"\)\{const saved=window\.__optimumAppearance\?\.state\?\.\(\)/);
  assert.match(main, /applyAppearanceSelection\("male",saved\.male\)/);
  assert.match(main, /applyAppearanceSelection\("female",saved\.female\)/);
});

test("Parts & Apparel retains its independent controls and editor layout", () => {
  assert.match(html, /data-appearance-host="parts" data-appearance-panel="male"/);
  assert.match(html, /data-appearance-host="parts" data-appearance-panel="female"/);
  assert.match(html, /id="parts-target"/);
  assert.match(html, /id="parts-save-new-part"/);
  assert.match(html, /id="control-centre"/);
  assert.match(html, /id="control-zoom-in"/);
  assert.match(html, /id="control-zoom-out"/);
  assert.doesNotMatch(html, /id="parts-zoom-in"/);
});
