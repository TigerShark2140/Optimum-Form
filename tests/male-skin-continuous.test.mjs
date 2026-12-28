import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const loader = readFileSync(new URL('../optimum-3d-editor/src/posing-body-loader.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/validate.yml', import.meta.url), 'utf8');
const maleSkin = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');

test('male and female body models use their native articulated GLB skin surfaces', () => {
  assert.match(main, /male-base-mesh-base_male\.glb/);
  assert.match(main, /female-base-mesh-base_female\.glb/);
  assert.match(main, /loadPosingBody\(/);
  assert.match(loader, /object\.isSkinnedMesh/);
  assert.match(loader, /bodyNodes/);
  assert.match(loader, /setPosingBodyJoint/);
  assert.match(loader, /optimumRestQuaternion/);
  assert.match(main, /function syncMaleBodyVisibility\(\)/);
  assert.match(main, /malePosingBody\.scene\.visible=skinVisible&&baseOrOverlay/);
  assert.match(main, /function syncFemaleBodyVisibility\(\)/);
  assert.match(main, /femalePosingBody\.scene\.visible=skinVisible&&baseOrOverlay/);
});

test('optional Legacy 1 remains separate from the new male base body', () => {
  assert.match(main, /legacyAnatomyRoot/);
  assert.match(main, /legacyAnatomyPart/);
  assert.match(main, /malePosingBody\.scene\.visible/);
  assert.match(main, /legacyAnatomyRoot\.visible=/);
  assert.match(main, /externalAnatomyRoot\.visible=/);
});

test('native body models use skin colour, pore relief and device-aware shadow materials', () => {
  assert.match(loader, /function makeSkinTextures/);
  assert.match(loader, /new THREE\.CanvasTexture\(canvas\)/);
  assert.match(loader, /new THREE\.CanvasTexture\(bumpCanvas\)/);
  assert.match(loader, /bumpMap: skinBumpMap/);
  assert.match(loader, /roughnessMap: skinRoughnessMap/);
  assert.match(loader, /new THREE\.CanvasTexture\(roughnessCanvas\)/);
  assert.match(loader, /roughnessCtx\.putImageData\(roughness, 0, 0\)/);
  assert.match(loader, /bumpScale: 0\.0022/);
  assert.match(loader, /roughness: 0\.72/);
  assert.match(loader, /object\.castShadow = !reducedGraphics/);
  assert.match(loader, /object\.receiveShadow = !reducedGraphics/);
  assert.match(main, /renderer\.shadowMap\.enabled=active/);
  assert.match(main, /setEditorShadows\(savedShadowSetting!=="off"\)/);
});

test('CI checks the native base-body surfaces and exercises their articulated rigs', () => {
  assert.match(workflow, /bodyState\(\)/);
  assert.match(workflow, /bodyDeformationProbe/);
  assert.match(workflow, /native breast bones/);
  assert.match(main, /male-base-mesh-base_male\.glb/);
  assert.match(main, /female-base-mesh-base_female\.glb/);
  assert.match(html, /src="\.\/src\/main\.js\?v=\d+"/);
  assert.match(main, /posing-body-loader\.js\?v=\d+/);
});


test('Parts & Apparel stays blank until an object is selected', () => {
  assert.match(main, /function syncPartsEmptyState\(\)/);
  assert.match(main, /canvas\.style\.display=empty\?"none":"block"/);
  assert.match(main, /maleRoot\.visible=!empty/);
  assert.match(main, /syncPartsEmptyState\(\)/);
  assert.match(workflow, /model-canvas.*isVisible\(\).*other-placeholder/);
});

test('pants and shorts are clipped to the lower-body anatomy envelope', () => {
  const apparel = readFileSync(new URL('../optimum-3d-editor/src/appearance-renderer.js', import.meta.url), 'utf8');
  assert.match(apparel, /pelvisRegion\.min\.y-=Math\.max\(\.035,ps\.y\*\.16\)/);
  assert.match(apparel, /\(_centroid,points\)=>points\.every\(point=>pelvisRegion\.containsPoint\(point\)\|\|legRegions\.some\(region=>region\.containsPoint\(point\)\)\)/);
});


test('female base body uses the native female GLB with separate breast controls', () => {
  const loader = readFileSync(new URL('../optimum-3d-editor/src/posing-body-loader.js', import.meta.url), 'utf8');
  assert.match(main, /female-base-mesh-base_female\.glb/);
  assert.doesNotMatch(main, /buildFemaleSkin|from "\.\/female-skin\.js/);
  assert.match(loader, /breastBones = kind === "female"/);
  assert.match(loader, /setBreast\(sizeValue = 1, lift = 0, separation = 1\)/);
  assert.match(main, /underwearMeshCount:0/);
  assert.match(main, /pose\("aPose","female"\)/);
});

test('Legacy 1 is reparented outside the hidden pelvis skeleton in Parts view', () => {
  assert.match(main, /root\.userData\.legacyPelvicMount=pelvisPivot/);
  assert.match(main, /function syncLegacyAttachmentParent\(\)/);
  assert.match(main, /partsOwnsLegacy\?maleRoot:mount/);
  assert.match(main, /syncLegacyAttachmentParent\(\)/);
});


test('male unified-surface normal fallback corrects reversed source triangle winding', () => {
  const continuous = readFileSync(new URL('../optimum-3d-editor/src/male-skin-continuous.js', import.meta.url), 'utf8');
  assert.match(continuous, /const sourceNormalReferences=Array\.from\(\{length:baseVertexCount\}/);
  assert.match(continuous, /sourceNormalReferences\[ia\]\.clone\(\)\.add\(sourceNormalReferences\[ib\]\)\.add\(sourceNormalReferences\[ic\]\)/);
  assert.match(continuous, /faceNormal\.dot\(reference\)<0\)faceNormal\.negate\(\)/);
  assert.match(continuous, /normal\.length\(\)<Math\.max\(\.5,count\*\.45\)/);
  assert.match(main, /male-skin-continuous\.js\?v=42/);
});

test('Legacy 1 splits the single FMA322817 source surface into separate shaft and glans meshes', () => {
  assert.match(maleSkin, /legacyExternalBounds/);
  assert.match(maleSkin, /legacyGlansFraction=\.24/);
  assert.match(maleSkin, /glansTriangle=partId==="FMA18247"\|\|\(partId==="FMA322817"/);
  assert.match(maleSkin, /sectionKey=glansTriangle\?"legacy-1-glans"/);
  assert.match(main, /legacyGlansSplit:skin\.legacyGlansSplit/);
});


test('duplicate neutral pelvic surface is excluded from the male skin asset entirely', () => {
  const maleSkin = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');
  assert.equal((maleSkin.match(/partId==="FMA22984"&&partLabel==="neutral"\)continue/g) || []).length, 2);
  assert.doesNotMatch(main, /userData\.neutralPelvicBase/);
  assert.doesNotMatch(main, /neutralPelvicBaseMeshes/);
  assert.match(main, /duplicate neutral pelvic mesh is excluded from male-skin\.js at source/);
});
