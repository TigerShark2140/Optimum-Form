import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skin = readFileSync(new URL('../optimum-3d-editor/src/male-skin-continuous.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../optimum-3d-editor/src/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../optimum-3d-editor/index.html', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/validate.yml', import.meta.url), 'utf8');

test('male skin is rebuilt as one welded, continuously skinned body surface', () => {
  assert.match(main, /male-skin-continuous\.js\?v=1/);
  assert.match(skin, /continuousUnifiedSurface:true/);
  assert.match(skin, /createSection\("body",skinMaterial\)/);
  assert.match(skin, /bodySkinnedMeshes:1/);
  assert.match(skin, /independentJointShells:0/);
  assert.match(skin, /independentJointCaps:0/);
  assert.match(skin, /pointKey\(sourcePoint\)/);
  assert.match(skin, /influenceSums/);
  assert.match(skin, /skinWeight/);
});

test('male skin retains the complete neutral pelvic cover and optional Legacy 1 attachment', () => {
  assert.match(skin, /createSection\("neutral-pelvis-base",skinMaterial\)/);
  assert.match(skin, /createSection\("legacy-1-shaft",legacyShaftMaterial\)/);
  assert.match(skin, /createSection\("legacy-1-glans",glansMaterial\)/);
  assert.match(skin, /FMA322817/);
  assert.match(skin, /FMA54319/);
});

test('male skin uses procedural pore, roughness and bump textures with sculpted chest and abdominal relief', () => {
  assert.match(skin, /new THREE\.CanvasTexture\(colour\)/);
  assert.match(skin, /roughnessMap/);
  assert.match(skin, /bumpMap/);
  assert.match(skin, /bumpScale/);
  assert.match(skin, /const muscleRelief=/);
  assert.match(skin, /pecY/);
  assert.match(skin, /abY/);
  assert.match(skin, /mesh\.castShadow=true;mesh\.receiveShadow=true/);
  assert.match(main, /renderer\.shadowMap\.enabled=true/);
  assert.match(main, /key\.castShadow=true/);
});

test('CI checks the unified skin topology and exercises the body mesh in articulated poses', () => {
  assert.match(workflow, /continuousUnifiedSurface/);
  assert.match(workflow, /independentJointShells/);
  assert.match(workflow, /skinSections\(\)\['body'\]/);
  assert.match(workflow, /skinDeformationProbe/);
  assert.match(html, /src="\.\/src\/main\.js\?v=329"/);
});
