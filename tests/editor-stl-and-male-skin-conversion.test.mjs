import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { parseSTLGeometry } from "../optimum-3d-editor/src/stl-part-loader.js";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

function binaryTriangle() {
  const buffer = new ArrayBuffer(134);
  const view = new DataView(buffer);
  view.setUint32(80, 1, true);
  const vertices = [[0,0,0],[1,0,0],[0,1,0]];
  let offset = 96;
  for (const vertex of vertices) {
    for (const value of vertex) { view.setFloat32(offset, value, true); offset += 4; }
  }
  return buffer;
}

test("binary STL converts into a renderable triangle geometry", () => {
  const geometry = parseSTLGeometry(THREE, binaryTriangle());
  assert.equal(geometry.userData.sourceFormat, "binary-stl");
  assert.equal(geometry.userData.triangleCount, 1);
  assert.equal(geometry.getAttribute("position").count, 3);
  assert.ok(geometry.boundingBox.max.x === 1 && geometry.boundingBox.max.y === 1);
  geometry.dispose();
});

test("first uploaded male STL decodes from its real repository binary", async () => {
  const file = await readFile(new URL("../optimum-3d-editor/src/male-parts/We_Are_Beautiful_–_148876-PLRN-1_–_surface.stl", import.meta.url));
  const triangles = file.readUInt32LE(80);
  assert.equal(file.length, 84 + triangles * 50);
  const geometry = parseSTLGeometry(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  assert.equal(geometry.userData.sourceFormat, "binary-stl");
  assert.equal(geometry.userData.triangleCount, triangles);
  geometry.dispose();
});

test("second uploaded male STL decodes from its real repository binary", async () => {
  const file = await readFile(new URL("../optimum-3d-editor/src/male-parts/We_Are_Beautiful_–_200102-PLNN-1_–_solid.stl", import.meta.url));
  const triangles = file.readUInt32LE(80);
  assert.equal(file.length, 84 + triangles * 50);
  const geometry = parseSTLGeometry(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  assert.equal(geometry.userData.sourceFormat, "binary-stl");
  assert.equal(geometry.userData.triangleCount, 195628);
  geometry.dispose();
});

test("third uploaded male STL decodes from its real repository binary", async () => {
  const file = await readFile(new URL("../optimum-3d-editor/src/male-parts/We_Are_Beautiful_–_200102-PSNX-1_–_surface.stl", import.meta.url));
  const triangles = file.readUInt32LE(80);
  assert.equal(file.length, 84 + triangles * 50);
  const geometry = parseSTLGeometry(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  assert.equal(geometry.userData.sourceFormat, "binary-stl");
  assert.equal(geometry.userData.triangleCount, 37798);
  geometry.dispose();
});

test("ASCII STL converts into a renderable triangle geometry", () => {
  const text = "solid test\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid test";
  const geometry = parseSTLGeometry(THREE, new TextEncoder().encode(text).buffer);
  assert.equal(geometry.userData.sourceFormat, "ascii-stl");
  assert.equal(geometry.userData.triangleCount, 1);
  assert.equal(geometry.getAttribute("position").count, 3);
  geometry.dispose();
});

test("STL parser rejects malformed and non-finite geometry", () => {
  assert.throws(() => parseSTLGeometry(THREE, new ArrayBuffer(16)), /neither a valid binary file nor a readable ASCII STL/);
  const buffer = binaryTriangle();
  new DataView(buffer).setFloat32(96, Number.NaN, true);
  assert.throws(() => parseSTLGeometry(THREE, buffer), /invalid vertex coordinates/);
});

test("Parts & Apparel offers the first male STL as a separately selectable item", () => {
  assert.match(main, /import \{ loadSTLPart \} from "\.\/stl-part-loader\.js\?v=1"/);
  assert.match(main, /stl-male-148876/);
  assert.match(main, /loadSTLIntoPartsWorkspace/);
  assert.match(main, /target\.startsWith\("stl-"\)/);
  assert.match(html, /id="parts-target"/);
});

test("alternate male skin transfers the new model onto the approved male master rig", () => {
  assert.match(main, /"free-rigged-male-v1":\{file:"free_rigged_male_basemesh\.glb"/);
  assert.match(main, /function bindAlternateMaleSkin\(root,visibleMeshes\)/);
  assert.match(main, /function syncMaleBodyVisibility\(\)/);
  assert.match(main, /maleStaticModels\.get\(maleBodyModelId\)\?\.visibleMeshes/);
  assert.match(html, /<option value="free-rigged-male-v1">Male model 2<\/option>/);
});
