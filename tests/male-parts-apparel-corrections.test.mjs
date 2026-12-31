import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("male appearance selectors support multi-item clothing and colour", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(html, /data-appearance-kind="clothing" data-appearance-sex="male" multiple/);
  assert.match(html, /id="control-paint-colour"/);
  assert.doesNotMatch(html, /data-appearance-color=/);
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

test("appearance editing remains in Parts & Apparel while redundant model-tab widgets are removed", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(html, /data-widget-id="appearance-male-parts"/);
  assert.match(html, /data-widget-id="appearance-female-parts"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-male-model"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-female-model"/);
  assert.doesNotMatch(html, /data-widget-id="parts-library"/);
  assert.match(html, /<div hidden aria-hidden="true"><select id="model-part-library"/);
  assert.match(html, /id="viewer-part-add-select"/);
  assert.match(html, /id="control-save-category"/);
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

test("female appearance selectors remain available in Parts & Apparel", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  assert.equal((html.match(/data-appearance-kind="clothing" data-appearance-sex="female" multiple size="5"/g)||[]).length, 1);
  assert.equal((html.match(/data-appearance-color="female"/g)||[]).length, 0);
});
