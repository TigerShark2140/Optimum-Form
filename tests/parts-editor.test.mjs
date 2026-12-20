import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const skin = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');

test('Parts & Apparel exposes localized sculpting, component transforms and named saves', () => {
  for (const id of ['parts-target','parts-tool','parts-component','parts-brush','parts-overall-scale','parts-save-name','parts-save','parts-saved-list','parts-load']) {
    assert.match(html, new RegExp('id="'+id+'"'));
  }
  assert.match(main, /erasePartsAt/);
  assert.match(main, /partsErasedFaces/);
  assert.match(main, /partsBaseGeometry/);
  assert.match(main, /partsTransformInputs/);
  assert.match(main, /capturePartsState/);
  assert.match(main, /optimum-3d-editor-named-parts-v2/);
});

test('Parts & Apparel exposes viewport model and pelvis-skeleton toggles without the old checkboxes', () => {
  assert.match(html, /id="parts-remove-main"/);
  assert.match(html, /id="parts-skeleton-toggle"/);
  assert.doesNotMatch(html, /id="parts-hide-main"|id="parts-bone-view"/);
  assert.match(main, /partsRemoveMainButton/);
  assert.match(main, /partsSkeletonButton/);
  assert.match(html, /id="parts-joint-angle"/);
  assert.match(main, /partsBoneView/);
  assert.match(main, /partsHideMain/);
  assert.match(main, /maleJoints\[partsJointSelect\.value\]/);
  assert.match(main, /Male pelvis articulation/);
  assert.match(html, /value="pelvis"/);
});

test('Legacy 1 keeps recovered source triangles and applies differentiated skin materials', () => {
  assert.match(skin, /FMA322817/);
  assert.match(skin, /FMA54319/);
  assert.match(skin, /MeshPhysicalMaterial/);
  assert.match(skin, /isGlans/);
  assert.match(skin, /glansTone/);
  assert.match(skin, /partLabels/);
});


test('male skin adds a fitted bald scalp and defined ears without misplaced eye geometry, with low-profile joint sleeves', () => {
  assert.match(skin, /Smooth bald scalp contour/);
  assert.match(skin, /Left defined ear/);
  assert.match(skin, /Right defined ear/);
  assert.match(skin, /sharedJointSeam/);
  assert.match(skin, /if\(sharedTorsoSeam\)\{/);
  assert.match(skin, /sleeveExtensionCount\+\+/);
  assert.match(skin, /THREE\.MathUtils\.clamp\(axis\.length\(\)\*\.06,\.025,\.035\)/);
  assert.match(skin, /\[1,\.12\]/);
  assert.doesNotMatch(skin, /white eye surface|eyeMaterial/);
  assert.match(skin, /sleeveExtension=extensionDistance/);
  assert.doesNotMatch(skin, /jointPads/);
});
