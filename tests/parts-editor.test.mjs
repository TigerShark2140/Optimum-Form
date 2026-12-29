import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const skin = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');
const continuousSkin = readFileSync(new URL('../optimum-3d-editor/src/male-skin-continuous.js', import.meta.url), 'utf8');
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Parts & Apparel exposes localized sculpting, component transforms and named saves', () => {
  for (const id of ['parts-target','parts-tool','parts-component','parts-brush','parts-overall-scale','control-save-name','control-save-category','parts-save','parts-saved-list','parts-load']) {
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
  assert.doesNotMatch(html, /data-widget-id="external-anatomy"/);
  assert.doesNotMatch(html, /data-widget-id="interchangeable-assembly"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-male-model"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-female-model"/);
  assert.match(html, /data-widget-id="female-breast-controls"/);
  assert.match(html, /data-widget-id="appearance-male-parts"/);
  assert.match(html, /data-widget-id="appearance-female-parts"/);
  assert.match(html, /data-widget-id="apparel-placement"/);
  const rigPanel = html.slice(html.indexOf('aria-label="Skeleton pose controls"'), html.indexOf('</aside>', html.indexOf('aria-label="Skeleton pose controls"')));
  assert.match(rigPanel, /data-widget-id="saved-models"/);
  assert.doesNotMatch(rigPanel, /data-widget-id="parts-library"/);
  assert.match(html, /<div hidden aria-hidden="true"><select id="model-part-library"/);
  assert.match(main, /partsHideMain=true/);
  assert.match(main, /externalAnatomyRoot\.visible=parts\?\(partsTargetSelect\?\.value==="external"&&!partsBoneView\)/);
  assert.match(main, /if\(!getPartsMeshes\(externalAnatomyRoot\)\.length\|\|externalAnatomyRoot\.children\.every\(child=>child\.userData\?\.stlPart\)\)/);
  assert.match(main, /if\(section==="parts"&&activeSection!=="parts"&&!partsWorkspaceInitialized\)\{if\(partsTargetSelect\)partsTargetSelect\.value="none";partsTool="select"/);
  assert.match(main, /widget\.hidden=partsWidget\?\!\(parts&&viewerPartsSex==="male"\):\!male/);
  assert.match(main, /widget\.hidden=partsWidget\?\!\(parts&&viewerPartsSex==="female"\):\!female/);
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
  assert.match(skin, /THREE\.MathUtils\.clamp\(axis\.length\(\)\*\.17,\.08,\.105\)/);
  assert.match(skin, /\[1,\.42\]/);
  assert.doesNotMatch(skin, /jointPads/);
});


test('Legacy 1 is optional and no separate neutral pelvic base is retained', async () => {
  assert.match(html, /<option value="none" selected>Neutral anatomy/);
  assert.match(html, /<option value="legacy-1">Legacy 1/);
  assert.match(main, /interchangeable:true,neutralBaseFallback:false/);
  assert.match(main, /if\(preset==="none"\)/);
  assert.match(main, /externalAnatomyAttached=legacyReady/);
  assert.match(main, /optionalAnatomy:section==="male"&&externalAnatomyAttached/);
  assert.match(main, /saved\.target==="external"\|\|saved\.target==="legacy-1"/);
  assert.match(main, /syncLegacyPelvicSurfaceVisibility\(\)/);
  assert.match(continuousSkin, /const excluded=new Set\(\["neutral-pelvis-base"\]\)/);
});

test('Legacy 1 recovered surface is explicitly enabled before it is attached', () => {
  assert.match(main, /section\.visible=true;\s*const isGlans=section===skin\.sections\["legacy-1-glans"\];\s*section\.traverse\(object=>\{[\s\S]*?object\.visible=true/);
  assert.match(main, /legacyAnatomySourceRoot\.attach\(section\)/);
  assert.match(main, /legacyAnatomyRoot\.attach\(section\)/);
});

test("Parts target selection loads and synchronizes the Legacy 1 attachment", async () => {
  assert.match(main, /externalAnatomySelect\.value="legacy-1";\s*selectExternalAnatomy\(\)/);
});

test("Parts eraser always includes the hit triangle after face-map edits", () => {
  assert.match(main, /const hitCurrentFace=Number\.isInteger\(hit\.faceIndex\)\?hit\.faceIndex:-1,hitBaseFace=hitCurrentFace>=0\?\(mesh\.userData\.partsCurrentFaceMap\?\.\[hitCurrentFace\]\?\?hitCurrentFace\):-1/);
  assert.match(main, /let effectiveHitFace=hitBaseFace;[\s\S]*?if\(effectiveHitFace<0\)\{[\s\S]*?effectiveHitFace=face/);
  assert.match(main, /face===effectiveHitFace\|\|centroid\.distanceTo\(center\)<=radius/);
});

test("skin-tone painting uses the selected appearance tone until the universal wheel is explicitly changed", () => {
  assert.match(main, /wheelWasSelected=controlPaintColour\?\.dataset\.userSelected==="true"/);
  assert.match(main, /controlTone=wheelWasSelected\?controlPaintColour\.value/);
  assert.match(main, /document\.addEventListener\("input",event=>\{if\(event\.target\?\.id==="control-paint-colour"\)syncUniversalPaintTone\(\);\},true\)/);
  assert.match(main, /document\.addEventListener\("change",event=>\{if\(event\.target\?\.id==="control-paint-colour"\)syncUniversalPaintTone\(\);\},true\)/);
  assert.match(main, /const picker=\$\("#control-paint-colour"\)/);
  assert.match(main, /tone=controlTone\|\|window\.__optimumUniversalPaintTone\|\|appearanceState\?\.\[sex\]\?\.skinTone/);
});
