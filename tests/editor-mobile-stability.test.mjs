import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../editor-source/optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../editor-source/optimum-3d-editor/index.html", import.meta.url), "utf8");
const loader = await readFile(new URL("../editor-source/optimum-3d-editor/src/posing-body-loader.js", import.meta.url), "utf8");

test("normal editor opens in skin mode while retaining the internal articulation rig", () => {
  assert.ok(main.includes('let activeLayer="skin"'));
  assert.ok(main.includes("makePivot("));
  assert.ok(main.includes("loadAnatomyModel("));
  assert.ok(main.includes("mesh.visible=false"));
  assert.ok(main.includes("setPosingBodyJoint"));
});

test("skeleton layer controls are hidden while skeleton geometry remains hidden in skin mode", () => {
  assert.ok(html.includes('class="layer-tabs" role="tablist" aria-label="Model layers" hidden'));
  assert.ok(main.includes('if(object.userData?.skeletonLayer)object.visible=false;'));
  assert.ok(main.includes('femaleRoot.traverse(object=>{if(object.userData?.skeletonLayer)object.visible=false;});'));
});

test("reduced-graphics devices generate quarter-pixel-count skin textures", () => {
  assert.ok(loader.includes("const size = reducedGraphics ? 256 : 512"));
});
