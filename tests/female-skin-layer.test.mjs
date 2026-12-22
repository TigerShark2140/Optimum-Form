import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const skin = await readFile(new URL("../optimum-3d-editor/src/female-skin.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("female skin is built from the female articulated rig", () => {
  assert.match(main, /buildFemaleSkin\(THREE,femaleRoot\)/);
  assert.match(main, /femaleSkinLayer\?\.setVisible\(activeSection==="female"&&activeLayer==="skin"\)/);
  assert.match(skin, /Female articulated skin layer/);
  assert.match(skin, /new THREE\\.LatheGeometry\\(smoothProfile\\(torsoProfile\\),64\\)/);
  assert.match(skin, /addTube\\(shoulders\\[0\\],shoulders\\[1\\],\\.07\\);addTube\\(hips\\[0\\],hips\\[1\\],\\.085\\)/);
  assert.match(skin, /headWidth\\*\\.075,headHeight\\*\\.042,headDepth\\*\\.025/);
  assert.match(skin, /new THREE\\.LatheGeometry\\(smoothProfile\\(profile\\),48\\)/);
  assert.match(skin, /new THREE\.Vector2\(\.52,-\.5\)/);
  assert.match(skin, /new THREE\.Vector2\(\.46,\.5\)/);
  assert.match(skin, /roughnessMap/);
  assert.match(skin, /bumpMap/);
  assert.match(skin, /Female skin · ear/);
  assert.match(skin, /marching-tetrahedra/);
  if (skin.includes("fused articulated full-body female skin surface")) {
    assert.ok(skin.includes("bounds.expandByVector(new THREE.Vector3(height*.12,height*.07,height*.12))"));
    assert.ok(skin.includes("const resolution=64"));
    assert.ok(skin.includes("const points=[spine,neck,headCenter,headBase,shoulderMid,hipMid,waist,chest,...shoulders,...elbows,...wrists,...handEnds,...hips,...knees,...ankles,...footEnds]"));
    assert.ok(skin.includes("addTube(shoulders[index],elbows[index]"));
    assert.ok(skin.includes("addTube(hips[index],knees[index]"));
    assert.ok(skin.includes("for(const mesh of baseShellMeshes)"));
    assert.ok(skin.includes("noClothing:true,underwearMeshCount:0"));
    assert.ok(main.includes('pose("aPose","female")'));
  } else {
    assert.ok(skin.includes("bounds.expandByVector(new THREE.Vector3(height*.20,height*.09,height*.17))"));
    assert.ok(skin.includes("const resolution=48"));
    assert.ok(skin.includes("const points=[spine,neck,shoulderMid,hipMid,waist,chest,...shoulders,...hips]"));
    assert.doesNotMatch(skin, /addTube\(shoulder,elbow/);
  }
  assert.match(skin, /Female continuous skin surface/);
  assert.match(skin, /updatePose:rebuildBodySurface/);
  assert.match(skin, /headMesh\\.geometry=headGeometry/);
  assert.match(skin, /handDirection=wrist\.clone\(\)\.sub\(elbow\)/);
  assert.match(skin, /hipMid\.clone\(\)\.lerp\(spine/);
  assert.match(skin, /headDepth=Math\.max/);
  assert.match(skin, /jaw=y<-.05/);
  assert.match(skin, /faceFront=/);
  assert.match(skin, /Female skin · neck/);
  assert.match(skin, /Female skin · nose bridge/);
  assert.match(skin, /Female skin · eye white /);
  assert.match(skin, /Female skin · iris /);
  assert.match(skin, /Female skin · pupil /);
  assert.match(skin, /breastWidth\\*\\.085/);
  assert.match(skin, /Female skin · upper lip/);
  assert.match(skin, /Female skin · clavicle/);
  assert.match(skin, /Female skin · navel/);
  assert.doesNotMatch(skin, /Female skin · shoulder joint/); // Avoid detached spherical shoulder caps.
  assert.doesNotMatch(skin, /Female skin · knee joint/);
  assert.match(skin, /length\*1\.45/);
  assert.match(skin, /Female skin · contoured pelvis/);
  assert.match(skin, /Female skin · upper arm/);
  assert.match(skin, /Female skin · forearm/);
  assert.match(skin, /Female skin · hand/);
  assert.match(skin, /const jointPoint=/);
  assert.match(skin, /Female external anatomy · no pubic hair/);
  assert.match(skin, /Labia majora/);
  assert.match(skin, /Labia minora/);
  assert.match(skin, /Vaginal slit · distinct natural tone/);
  assert.match(skin, /Urethral opening/);
  assert.doesNotMatch(skin, /male-skin-continuous/);
});

test("female skin view hides the female skeleton and exposes breast controls", () => {
  assert.match(main, /femaleRoot\.traverse\(o=>\{if\(o\.userData\?\.skeletonLayer\)o\.visible=\!\(activeSection==="female"&&activeLayer==="skin"\);\}\)/);
  assert.match(html, /id="female-breast-size"/);
  assert.match(html, /id="female-breast-lift"/);
  assert.match(html, /id="female-breast-spacing"/);
  assert.match(main, /applyFemaleBreastControls/);
});
