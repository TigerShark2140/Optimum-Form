import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("universal paint picker changes only the brush tone, never appearance or clothing selections", () => {
  const start = main.indexOf("const syncUniversalPaintTone=");
  const end = main.indexOf("// Delegate events", start);
  assert.ok(start >= 0 && end > start, "paint tone handler must be present");
  const handler = main.slice(start, end);
  assert.match(handler, /window\.__optimumUniversalPaintTone=picker\.value/);
  assert.doesNotMatch(handler, /__optimumAppearance/);
  assert.doesNotMatch(handler, /clothingColor/);
  assert.doesNotMatch(handler, /setParts\?/);
  assert.doesNotMatch(handler, /\.set\?\./);
});

test("paint picker input and change events cannot invoke the standalone appearance preview", () => {
  const start = main.indexOf("const syncUniversalPaintTone=");
  const end = main.indexOf("rotateViewButton?.addEventListener", start);
  const pickerFlow = main.slice(start, end);
  assert.match(pickerFlow, /document\.addEventListener\("input",event=>\{if\(event\.target\?\.id==="control-paint-colour"\)syncUniversalPaintTone\(\);\},true\)/);
  assert.match(pickerFlow, /document\.addEventListener\("change",event=>\{if\(event\.target\?\.id==="control-paint-colour"\)syncUniversalPaintTone\(\);\},true\)/);
  assert.doesNotMatch(pickerFlow, /optimum-appearance-change/);
});

test("paint operation retains face-local vertex colour writes", () => {
  const start = main.indexOf("function ensurePaintableMesh");
  const end = main.indexOf("function selectSurfaceAt", start);
  const painter = main.slice(start, end);
  assert.match(painter, /geometry\.toNonIndexed\(\)/);
  assert.match(painter, /originalBaseTone=mesh\.userData\.paintBaseTone\|\|sourceMaterial\?\.color\?\.getStyle\?\.\(\)\|\|baseTone/);
  assert.match(painter, /new THREE\.Color\(originalBaseTone\)/);
  assert.doesNotMatch(painter, /const tone=new THREE\.Color\(baseTone\)/);
  assert.match(painter, /if\(singleFaceOnly&&face!==hitFace\)continue/);
  assert.match(painter, /for\(const vertex of faceVertices\(face\)\)/);
  assert.match(painter, /mask\[vertex\]=1/);
});
