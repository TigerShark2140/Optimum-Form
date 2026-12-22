import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const options = readFileSync(new URL('../optimum-3d-editor/src/appearance-options.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');

test('Parts & Apparel appearance controls keep their own in-memory selections', () => {
  assert.match(options, /const partsSelections=structuredClone\(DEFAULTS\)/);
  assert.match(options, /parts=isPartsControl\(control\),store=parts\?partsSelections:selections/);
  assert.match(options, /if\(!parts\)save\(\)/);
  assert.match(options, /host:parts\?"parts":"model"/);
  assert.match(options, /syncSex\(sex,"model"\)/);
});

test('Parts preview isolates one selected appearance item without showing the full model', () => {
  assert.match(main, /function updatePartsAppearancePreview\(detail\)/);
  assert.match(main, /appearance\?\.apply\(\{\[detail\.kind\]:detail\.value\}\)/);
  assert.match(main, /root\.traverse\(object=>\{if\(object\.isMesh\)object\.visible=false;\}\)/);
  assert.match(main, /preview=roots\.hair/);
  assert.match(main, /preview\.traverse\(object=>\{if\(object\.isMesh\)object\.visible=true;\}\)/);
  assert.match(main, /preview=roots\.eyes/);
  assert.match(main, /item\.userData\?\.clothingStyle===style/);
  assert.match(main, /Selected .*standalone Parts preview/);
  assert.match(main, /activeSection==="parts"&&partsPreviewSelection\.kind==="genitalia"/);
});

test('leaving Parts restores the saved Male and Female appearance selections', () => {
  assert.match(main, /activeSection==="parts"&&section!=="parts"\)\{const saved=window\.__optimumAppearance\?\.state\?\.\(\)/);
  assert.match(main, /applyAppearanceSelection\("male",saved\.male\)/);
  assert.match(main, /applyAppearanceSelection\("female",saved\.female\)/);
  assert.match(main, /activeSection!=="parts"&&window\.__optimumAppearance/);
});

test('Parts & Apparel keeps its existing separate controls and editor layout', () => {
  assert.match(html, /data-appearance-host="parts" data-appearance-panel="male"/);
  assert.match(html, /data-appearance-host="parts" data-appearance-panel="female"/);
  assert.match(html, /id="parts-target"/);
  assert.match(html, /id="parts-save-new-part"/);
  assert.match(html, /id="parts-zoom-in"/);
});
