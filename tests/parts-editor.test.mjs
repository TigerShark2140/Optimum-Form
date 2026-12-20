import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const skin = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');
const appearance = readFileSync(new URL('../optimum-3d-editor/src/appearance-renderer.js', import.meta.url), 'utf8');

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

test('Parts & Apparel is a standalone workspace with the main model and skeleton references hidden', () => {
  assert.match(html, /Standalone part editor · main model hidden · free 3D placement/);
  assert.doesNotMatch(html, /id="parts-remove-main"|id="parts-skeleton-toggle"/);
  assert.doesNotMatch(html, /id="parts-hide-main"|id="parts-bone-view"/);
  assert.match(html, /id="parts-joint-angle"/);
  assert.match(html, /data-widget-id="external-anatomy"/);
  assert.match(html, /data-widget-id="interchangeable-assembly"/);
  assert.match(html, /data-widget-id="apparel-placement"/);
  const rigPanel = html.slice(html.indexOf('aria-label="Skeleton pose controls"'), html.indexOf('</aside>', html.indexOf('aria-label="Skeleton pose controls"')));
  assert.match(rigPanel, /data-widget-id="saved-models"/);
  assert.match(rigPanel, /data-widget-id="parts-library"/);
  assert.match(main, /partsHideMain=true/);
  assert.match(main, /selectedPosition:selectedPartMesh/);
  assert.match(html, /id="part-position-x"[^>]*min="-5" max="5"/);
  assert.match(main, /maleJoints\[partsJointSelect\.value\]/);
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


test('male skin adds no procedural skull cap or ears and retains buried joint overlap sleeves', () => {
  assert.doesNotMatch(skin, /Smooth bald scalp contour|defined ear|ear concha|ear tragus/);
  assert.match(skin, /Do not add procedural head accessories/);
  assert.match(skin, /sharedJointSeam/);
  assert.match(skin, /sleeveExtensionCount\+\+/);
  assert.match(skin, /THREE\.MathUtils\.clamp\(axis\.length\(\)\*\.14,\.065,\.085\)/);
  assert.match(skin, /\[1,\.42\]/);
  assert.doesNotMatch(skin, /jointPads/);
});


test('Legacy 1 is an optional removable component over a complete neutral pelvic base', () => {
  assert.match(html, /<option value="none" selected>Neutral anatomy/);
  assert.match(html, /<option value="legacy-1">Legacy 1/);
  assert.match(main, /interchangeable:true,neutralBaseFallback:true/);
  assert.match(main, /if\(preset==="none"\)/);
  assert.match(main, /externalAnatomyAttached=legacyAnatomyRoot\.children\.length>0/);
  assert.match(main, /optionalAnatomy:section==="male"&&externalAnatomyAttached/);
  assert.match(main, /saved\.target==="external"\|\|saved\.target==="legacy-1"/);
  assert.match(main, /syncLegacyPelvicSurfaceVisibility\(\)/);
  assert.match(skin, /neutral-pelvis-base/);
});


test('Legacy 1 stays visible in the standalone Parts & Apparel viewport while the main model is hidden', () => {
  assert.match(main, /object\.visible=isLegacy&&legacySelected&&!partsBoneView&&!partsLegacyRemoved/);
  assert.doesNotMatch(main, /object\.visible=!partsHideMain&&isLegacy&&legacySelected/);
});

test('Male and female appearance widgets expose separate hair, eye, anatomy and clothing selectors', () => {
  for (const sex of ['male','female']) {
    assert.match(html, new RegExp('data-appearance-panel="'+sex+'"'));
    for (const kind of ['hair','eyes','genitalia','clothing']) {
      assert.match(html, new RegExp('data-appearance-kind="'+kind+'" data-appearance-sex="'+sex+'"'));
    }
    assert.match(html, new RegExp('data-appearance-summary="'+sex+'"'));
  }
  assert.match(html, /value="top-bun"/);
  assert.match(html, /value="ponytail"/);
  assert.match(html, /value="ice-blue"/);
  assert.match(html, /value="legacy-1">Legacy 1/);
  assert.match(html, /value="tracksuit">Tracksuit/);
});

test('Appearance selections are stored locally and synchronized between model and Parts & Apparel widgets', () => {
  const appearance = readFileSync(new URL('../optimum-3d-editor/src/appearance-options.js', import.meta.url), 'utf8');
  assert.match(html, /src="\.\/src\/appearance-options\.js/);
  assert.match(appearance, /optimum-3d-editor-appearance-selections-v1/);
  assert.match(appearance, /localStorage\.setItem/);
  assert.match(appearance, /data-appearance-summary/);
  assert.match(appearance, /dispatchEvent\(new Event\("change"/);
});


test('appearance selectors render interchangeable hair, eyes and clothing on both model rigs', () => {
  assert.match(main, /createAppearanceSet/);
  assert.match(main, /optimum-appearance-change/);
  assert.match(html, /src="\.\/src\/appearance-options\.js/);
  for (const style of ['close-crop','crew-cut','side-part','swept-back','textured-quiff','curly-crop','medium-waves','long-straight','ponytail','top-bun']) {
    assert.match(html, new RegExp('value="'+style+'"'));
  }
  for (const colour of ['blue','ice-blue','green','hazel','amber','brown','dark-brown','grey']) {
    assert.match(html, new RegExp('value="'+colour+'"'));
  }
  assert.match(appearance, /createAppearanceSet/);
  assert.match(appearance, /makeHair/);
  assert.match(appearance, /makeEyes/);
  assert.match(appearance, /makeClothing/);
  assert.match(appearance, /appendSkinnedClothingRegion/);
  assert.match(appearance, /skinnedGarment/);
  assert.match(appearance, /new THREE\\.SkinnedMesh\\(bodyGeometry/);
  assert.match(appearance, /new THREE\\.SkinnedMesh\\(sleeveGeometry/);
  assert.match(appearance, /CylinderGeometry/);
  assert.match(appearance, /SphereGeometry/);
});
