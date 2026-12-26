import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const loader = await readFile(new URL("../optimum-3d-editor/src/posing-body-loader.js", import.meta.url), "utf8");

test("normal editor opens in skin mode while retaining the internal articulation rig", () => {
  assert.match(main, /let activeLayer="skin"/);
  assert.match(main, /makePivot\(/);
  assert.match(main, /loadAnatomyModel\(/);
  assert.match(main, /setPosingBodyJoint/);
});

test("skeleton layer controls are hidden from the normal interface", () => {
  assert.match(html, /class="layer-tabs" role="tablist" aria-label="Model layers" hidden/);
  assert.match(main, /skeletonLayer\\)o\\.visible=parts\\?\\([^;]*male&&activeLayer==="skin"\\)/);
  assert.match(main, /o\.userData\?\.skeletonLayer\)o\.visible=!(female&&activeLayer==="skin")/);
});

test("reduced-graphics devices generate quarter-pixel-count skin textures", () => {
  assert.match(loader, /const size = reducedGraphics \? 256 : 512/);
});
