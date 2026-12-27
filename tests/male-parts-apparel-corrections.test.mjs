import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("male appearance selectors support multi-item clothing and colour", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(html, /data-appearance-kind="clothing" data-appearance-sex="male" multiple/);
  assert.match(html, /data-appearance-color="male"/);
  assert.match(html, /value="long-pants"/);
  assert.match(options, /control\.multiple\?\[\.\.\.control\.selectedOptions\]/);
  assert.match(options, /value:selections\[sex\]\[kind\]/);
  assert.match(renderer, /const selected=\[\.\.\.new Set\(/);
  assert.match(renderer, /state\.clothingColor/);
});

test("shorts do not fall through to the primitive shirt generator", async () => {
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(renderer, /function makePrimitiveClothing[\s\S]*?if\(!\["training-tank","t-shirt","hoodie","tracksuit"\]\.includes\(style\)\)return/);
  assert.match(renderer, /shorts waistband/);
  assert.match(renderer, /style==="long-pants"/);
});

test("male appearance parts and Parts & Apparel support one-at-a-time selection and drag placement", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(html, /Visible item · show one at a time/);
  assert.match(html, /value="none" selected/);
  assert.match(html, /value="external">External anatomy/);
  assert.match(main, /beginMaleAppearanceDrag/);
  assert.match(main, /moveMaleAppearanceDrag/);
  assert.match(main, /partsTool==="move"/);
  assert.match(main, /object\.visible=false/);
});

test("bald skull uses the smooth skull material rather than the patterned crown texture", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /const mesh=new THREE\.Mesh\(geometry,boneMaterial\)/);
  assert.doesNotMatch(main, /if\(isSkull\)applySkullHoneycomb\(geometry\)/);
});

test("lower-body garments reject triangles weighted to arm bones", async () => {
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(renderer, /bonePredicate=null/);
  assert.match(renderer, /lowerBodyTriangle/);
  assert.match(renderer, /allowed\/total>=\.82/);
  assert.match(renderer, /const lowerBodyBone=/);
  assert.match(renderer, /upperleg\\d\*\\\.\[lr\]/);
});

test("embedded source hair meshes stay hidden in the bald default", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /Hair\/scalp accessories embedded in a source anatomy export/);
  assert.match(main, /hair\|wig\|toupee\|scalp\.\?cap/);
  assert.match(main, /sourceAppearanceHidden=true/);
});

test("female appearance selectors mirror multi-item clothing and colour in both workspaces", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  assert.equal((html.match(/data-appearance-kind="clothing" data-appearance-sex="female" multiple size="5"/g)||[]).length, 2);
  assert.equal((html.match(/data-appearance-color="female"/g)||[]).length, 2);
});


test("Legacy 1 attachment gets pointer priority over the body-surface picker", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /function handlePartsPointerDown\(event\)\{\s*\/\/ Legacy 1 is an attachment under the Male root, not part of the body mesh list\.\s*\/\/ Give it first pick priority so the general skin selector cannot swallow its drag\.\s*if\(activeSection==="male"&&legacyAnatomyRoot\.visible\)\{beginMaleAppearanceDrag\(event\);if\(maleAppearanceDrag\)return;\}/);
});


test("Legacy 1 genital accent isolates the distal penis cap and excludes pubic hair", async () => {
  const skin = await read("../optimum-3d-editor/src/male-skin.js");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(skin, /const sensitive=new Set\(\["FMA322817"\]\)/);
  assert.match(skin, /const pubicHairParts=new Set\(\["FMA54319"\]\)/);
  assert.match(skin, /legacyPenileHeadAtMin=low\.distanceTo\(targetCenter\)>high\.distanceTo\(targetCenter\)/);
  assert.match(skin, /legacyPenileThreshold=legacyPenileHeadAtMin\?min\[legacyPenileAxis\]\+size\[legacyPenileAxis\]\*\.2:max\[legacyPenileAxis\]-size\[legacyPenileAxis\]\*\.2/);
  assert.match(skin, /sectionKey=isGlans\?"legacy-1-glans":"legacy-1-shaft"/);
  assert.match(skin, /const legacyPartIds=new Set\(\["FMA322817"\]\)/);
  assert.match(skin, /surfaceDetail:isGlans\?"penis-head":null/);
  assert.match(main, /skinPartBoneMap\["FMA322817"\]/);
  assert.match(main, /sourcePartIds:\["FMA322817"\]/);
  assert.doesNotMatch(main, /FMA18247/);
});
