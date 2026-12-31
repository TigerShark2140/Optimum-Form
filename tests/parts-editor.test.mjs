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

test('retired Legacy 1 source anatomy is not loaded into male skin', () => {
  assert.match(skin, /const sensitive=new Set\(\["FMA322817","FMA18247"\]\)/);
  assert.equal((skin.match(/if\(sensitive\.has\(partId\)\)/g)||[]).length,2);
  assert.doesNotMatch(skin, /buildLegacyAverage|legacyGlansSplit|legacy-1-shaft|legacy-1-glans/i);
  assert.match(main, /legacyAverageSource=\{loaded:false,retired:true\}/);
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


test('Legacy 1 is removed from the Parts target selector', () => {
  assert.doesNotMatch(html, /value="legacy-1"|Legacy 1/i);
  assert.match(html, /<option value="none" selected>Select an object/);
  assert.match(html, /<option value="external">External anatomy/);
  assert.match(main, /saved\.target==="external"/);
});
test('retired Legacy 1 surface is not reattached during male skin loading', () => {
  assert.doesNotMatch(main, /legacySectionKeys=\["legacy-1-shaft","legacy-1-glans"\]/);
  assert.doesNotMatch(main, /legacyAnatomySourceRoot\.attach\(section\)/);
});
test("Parts target selection keeps the independent external anatomy assembly", async () => {
  assert.match(main, /externalAnatomyRoot/);
  assert.match(main, /partsTargetSelect\?\.value==="external"/);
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

test("named part versions preserve sparse paint overrides and restore them on reload", () => {
  assert.match(main, /function capturePartsPaint\(mesh\)/);
  assert.match(main, /paintOverrides\.push\(\[face,/);
  assert.match(main, /function restorePartsPaint\(mesh,data\)/);
  assert.match(main, /restorePartsPaint\(mesh,data\);rebuildPartsGeometry\(mesh\)/);
  assert.match(main, /version:3,name,target:partsTargetSelect\.value/);
  assert.match(main, /base\.setAttribute\("color",new THREE\.Uint8BufferAttribute\(colors,3,true\)\)/);
  assert.match(main, /mesh\.userData\.partsBasePaintMask=mask/);
});

test("saving an existing named part keeps that exact version selected", () => {
  assert.match(main, /existing=saves\.findIndex\(item=>item\.name\.toLowerCase\(\)===name\.toLowerCase\(\)&&item\.target===partsTargetSelect\.value\),saveIndex=existing>=0\?existing:saves\.length/);
  assert.match(main, /partsSavedSelect\.value=String\(saveIndex\)/);
});
test("named part versions restore root and individual mesh rotation and scale", () => {
  assert.match(main, /rootRotation:root\.rotation\.toArray\(\)/);
  assert.match(main, /rootScale:root\.scale\.toArray\(\)/);
  assert.match(main, /rotation:mesh\.rotation\.toArray\(\),scale:mesh\.scale\.toArray\(\)/);
  assert.match(main, /root\.rotation\.fromArray\(save\.rootRotation\|\|\[0,0,0\]\)/);
  assert.match(main, /mesh\.rotation\.fromArray\(data\.rotation\|\|\[0,0,0\]\)/);
  assert.match(main, /mesh\.scale\.fromArray\(data\.scale\|\|\[1,1,1\]\)/);
});


test('the same Model Part Selector stays available across every editor tab', () => {
  assert.match(main, /viewerPartSelector\.hidden=false/);
  assert.match(main, /viewerPartsSexSelect\.parentElement\.hidden=activeSection==="male"\|\|activeSection==="female"/);
  assert.match(main, /refreshViewerSavedPartsOptions\(sex\)/);
  assert.match(html, /id="viewer-part-selector"/);
  assert.match(html, /id="viewer-part-add-select"/);
  assert.match(html, /id="control-save-category"/);
  for (const category of ["body-parts","genitalia","breasts","clothing","hair","eyes","other"]) assert.match(html, new RegExp('option value="'+category+'"'));
});

test('created saved parts attach in the model root coordinate space so they render in the active viewer', () => {
  assert.match(main, /const bodyRoot=activeSection==="male"\?\(malePosingBody\?\.scene\|\|maleRoot\):\(femalePosingBody\?\.scene\|\|femaleRoot\),anchorBone=record\.anchorBoneName\?resolveCategoryAnchorBone\(bodyRoot,record\.anchorCategory\|\|record\.category,record\.anchorBoneName\):null,parent=anchorBone\|\|bodyRoot/);
  assert.doesNotMatch(main, /parent=anchorBone\|\|source\?\.parent\|\|bodyRoot/);
});
test('saved external edits restore their edited state before appearing in the male viewer', () => {
  assert.match(main, /else if\(saved\.target==="external"\)\{[\s\S]*?partsTargetSelect\.value="external"[\s\S]*?loadPartsVersion\(\)[\s\S]*?externalAnatomyRoot\.visible=true/);
});
test('saved model parts load into the Parts & Apparel workspace from the shared selector', () => {
  assert.match(main, /async function loadViewerSavedPart\(choice,sex\)/);
  assert.match(main, /await activatePartsTarget\(target\)/);
  assert.match(main, /loadSelectedBodyComponent\(\)/);
  assert.match(main, /loadCreatedPart\(\)/);
  assert.match(main, /loadPartsVersion\(\)/);
  assert.match(main, /if\(activeSection==="parts"\|\|activeSection==="staging"\|\|activeSection==="model-creator"\)/);
});
