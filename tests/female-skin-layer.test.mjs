import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const loader = await readFile(new URL("../optimum-3d-editor/src/posing-body-loader.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("female skin uses the native rigged GLB body instead of the retired procedural shell", () => {
  assert.match(main, /female-base-mesh-base_female\.glb/);
  assert.doesNotMatch(main, /buildFemaleSkin|from "\.\/female-skin\.js/);
  assert.match(main, /syncFemaleBodyVisibility\(\)/);
  assert.match(main, /pose\("aPose","female"\)/);
  assert.match(main, /noClothing:true/);
  assert.match(main, /underwearMeshCount:0/);
});

test("female native breast bones drive size, lift and spacing controls", () => {
  assert.match(loader, /const breastBones = kind === "female"/);
  assert.match(loader, /findBone\(rigBones, \["breast\." \+ side, "breast" \+ side, "breast_" \+ side, "breast-" \+ side\]\)/);
  assert.match(loader, /setBreast\(sizeValue = 1, lift = 0, separation = 1\)/);
  assert.match(loader, /nippleMaterial/);
  assert.match(loader, /nipple-pigment/);
  assert.doesNotMatch(loader, /femaleBodyDetailMaterial|body-slit-pigment/);
  assert.match(loader, /rest\.bone\.scale\.copy\(rest\.scale\)\.multiplyScalar\(size\)/);
  assert.match(loader, /rest\.bone\.position\.x \+= rest\.side \* \(spread - 1\) \* \.035/);
  assert.match(loader, /rest\.bone\.position\.y \+= rise/);
  assert.match(main, /femalePosingBody\?\.setBreast/);
  assert.match(main, /applyFemaleBreastControls/);
  assert.match(main, /breastControls:section==="female"/);
  assert.match(main, /profile\.breastControls/);
});

test("male and female skin views expose separate body model selectors", () => {
  assert.match(html, /id="male-body-model-selector"/);
  assert.match(html, /id="female-body-model-selector"/);
  assert.match(html, /value="base-male-v1"/);
  assert.match(html, /value="base-female-v1"/);
  assert.match(main, /function syncBodyModelSelectors\(\)/);
  assert.match(main, /bodyModelId:section==="female"/);
  assert.match(main, /profile\.bodyModelId/);
});

test("female skin view hides the skeleton and keeps clothing separate", () => {
  assert.match(main, /femaleRoot\.traverse\(o=>\{if\(o\.userData\?\.skeletonLayer\)o\.visible=creatorActive&&activeSection==="female"\?true:\!\(activeSection==="female"&&activeLayer==="skin"\);\}\)/);
  assert.match(html, /id="female-breast-size"/);
  assert.match(html, /id="female-breast-lift"/);
  assert.match(html, /id="female-breast-spacing"/);
  assert.match(main, /femaleAppearance\.setClothingVisible\(activeSection==="female"&&activeLayer==="skin"\)/);
});


test("female skin and anatomical colour details share fine surface roughness", () => {
  assert.match(loader, /const roughnessCanvas = document\.createElement\("canvas"\)/);
  assert.match(loader, /const roughnessCtx = roughnessCanvas\.getContext\("2d"/);
  assert.match(loader, /roughnessCtx\.putImageData\(roughness, 0, 0\)/);
  assert.match(loader, /const roughnessMap = new THREE\.CanvasTexture\(roughnessCanvas\)/);
  assert.match(loader, /return \{ map, bumpMap, roughnessMap \}/);
  assert.match(loader, /roughnessMap: skinRoughnessMap/);
  assert.match(loader, /femaleVaginalDetailMaterial = new THREE\.MeshStandardMaterial/);
  assert.match(loader, /nippleMaterial = new THREE\.MeshStandardMaterial/);
  assert.match(loader, /texture\.repeat\.set\(2\.4, 2\.4\)/);
});

test("female anatomical surface detail is found in one yielding vertex pass", () => {
  const start = loader.indexOf("// Find all three points in one pass.");
  const end = loader.indexOf("if (lowerPoint && centerPoint && upperPoint)", start);
  assert.ok(start >= 0 && end > start);
  const scan = loader.slice(start, end);
  assert.equal((scan.match(/for \(let index = 0; index < source\.position\.count; index\+\+\)/g) || []).length, 1);
  assert.match(scan, /const targetYs = \[centerY - 0\.03, centerY, centerY \+ 0\.03\]/);
  assert.match(scan, /scannedVertices % 8192 === 0/);
  assert.match(scan, /const \[lowerPoint, centerPoint, upperPoint\] = bestPoints/);
});
