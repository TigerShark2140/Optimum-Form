import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skin = readFileSync(new URL('../optimum-3d-editor/src/male-skin-continuous.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../optimum-3d-editor/src/male-skin.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/validate.yml', import.meta.url), 'utf8');

test('male skin is rebuilt as one welded, continuously skinned body surface', () => {
  assert.match(main, /male-skin-continuous\.js\?v=36/);
  assert.match(skin, /continuousUnifiedSurface:true/);
  assert.match(skin, /new THREE\.SkinnedMesh\(geometry,material\)/);
  assert.match(skin, /mergeBodySections/);
  assert.match(skin, /Weld by position alone across UV seams/);
  assert.match(skin, /bodySkinnedMeshes:1/);
  assert.match(skin, /independentJointShells:0/);
  assert.match(skin, /independentJointCaps:0/);
  assert.match(skin, /const createShoulderWeb=\(\)=>\{\}/);
  assert.match(skin, /axillaryWebCount:shoulderPatchSpecs.length/);
  assert.match(skin, /shoulderWebTriangles/);
  assert.match(skin, /shoulder-web/);
  assert.match(skin, /positionKey\(point\)/);
  assert.match(skin, /weightSums/);
  assert.match(skin, /skinWeight/);
  assert.match(skin, /normalFallbackVertices/);
  assert.match(skin, /sourceNormalReferences/);
  assert.match(skin, /faceNormal\.dot\(reference\)<0\)faceNormal\.negate\(\)/);
  assert.match(skin, /Math\.max\(\.5,count\*\.45\)/);
});

test('male skin retains the complete neutral pelvic cover and optional Legacy 1 attachment', () => {
  assert.match(skin, /"neutral-pelvis-base"/);
  assert.match(skin, /"legacy-1-shaft"/);
  assert.match(skin, /"legacy-1-glans"/);
  assert.match(source, /FMA322817/);
  assert.match(source, /FMA54319/);
  assert.match(source, /FMA54241/);
  assert.equal((source.match(/scalpHairParts\.has\(partId\)/g) || []).length, 2);
  assert.match(source, /\bhair\b|hairstyle|hair style|\bbeard\b|mustache|moustache|sideburn|stubble/i);
  assert.match(source, /shoulderRootOverlap \? 0\.125 : THREE\.MathUtils\.clamp\(axis\.length\(\)\*\.17,\.08,\.105\)/);
});

test('male skin uses procedural pore, roughness and bump textures with sculpted chest and abdominal relief', () => {
  assert.match(skin, /new THREE\.CanvasTexture\(colour\)/);
  assert.match(skin, /roughnessMap/);
  assert.match(skin, /bumpMap/);
  assert.match(skin, /bumpScale/);
  assert.match(skin, /function muscleRelief/);
  assert.match(skin, /pecY/);
  assert.match(skin, /abY/);
  assert.match(skin, /body\.castShadow=false;body\.receiveShadow=false/);
  assert.match(main, /renderer\.shadowMap\.enabled=true/);
  assert.match(main, /key\.castShadow=true/);
});

test('CI checks the unified skin topology and exercises the body mesh in articulated poses', () => {
  assert.match(workflow, /continuousUnifiedSurface/);
  assert.match(workflow, /independentJointShells/);
  assert.match(workflow, /skinSections\(\)\['body'\]/);
  assert.match(workflow, /skinDeformationProbe/);
  assert.match(html, /src="\.\/src\/main\.js\?v=412"/);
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


test('female skin exposes the requested ears, breast details and external anatomy', () => {
  const female = readFileSync(new URL('../optimum-3d-editor/src/female-skin.js', import.meta.url), 'utf8');
  assert.match(main, /female-skin\.js\?v=3[01]/);
  for (const detail of ['Female skin · ear ','Areola ','Nipple ','Labia majora ','Labia minora ','Clitoral hood','Vaginal slit · distinct natural tone','Urethral opening']) assert.ok(female.includes(detail), 'Missing female skin detail: ' + detail);
  assert.match(female, /pubic hair/);
  assert.match(female, /userData\.femaleSkinLayer=true/);
  assert.match(female, /mesh\.scale\.set\(radius,length\*1\.45,radius\*\.98\)/);
  assert.match(female, /neckBottom/);
});

test('Legacy 1 is reparented outside the hidden pelvis skeleton in Parts view', () => {
  assert.match(main, /root\.userData\.legacyPelvicMount=pelvisPivot/);
  assert.match(main, /function syncLegacyAttachmentParent\(\)/);
  assert.match(main, /partsOwnsLegacy\?maleRoot:mount/);
  assert.match(main, /syncLegacyAttachmentParent\(\)/);
});
