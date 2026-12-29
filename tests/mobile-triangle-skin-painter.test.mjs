import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Control Centre exposes separate brush paint, single-triangle paint and delete tools", () => {
  assert.match(html, /id="control-paint-toggle"/);
  assert.match(html, /id="control-paint-triangle"/);
  assert.match(html, /id="control-delete-triangle"/);
  assert.match(html, /id="control-reset-paint"/);
  assert.match(html, /id="parts-paint-brush"[^>]*value="0\.006"/);
  assert.match(html, /id="control-centre-brush"[^>]*value="0\.006"/);
  assert.match(main, /\$\("#control-paint-triangle"\)\?\.addEventListener/);
  assert.match(main, /\$\("#control-delete-triangle"\)\?\.addEventListener/);
});

test("single-triangle painting expands indexed geometry to isolate shared vertices", () => {
  const start = main.indexOf("function ensurePaintableMesh");
  const end = main.indexOf("let paintStrokeActive", start);
  const painter = main.slice(start, end);
  assert.match(painter, /geometry\.toNonIndexed\(\)/);
  assert.match(painter, /mesh\.geometry=geometry=expanded/);
});

test("single-triangle paint mode only changes the face hit by the raycaster", () => {
  assert.match(main, /function paintPartsAt\(event,singleFaceOnly=false\)/);
  assert.match(main, /if\(singleFaceOnly&&face!==hitFace\)continue;/);
  assert.match(main, /if\(tool==="paint-face"\)\{paintPartsAt\(event,true\);return;\}/);
});

test("triangle colours and masks are retained in the source face map and undo snapshots", () => {
  assert.match(main, /partsBasePaintMask/);
  assert.match(main, /baseColor\.array\[vertex\*3\]=Math\.round\(toneColor\.r\*255\)/);
  assert.match(main, /state\.baseGeometry=mesh\.userData\.partsBaseGeometry\?\.clone\?\.\(\)\|\|null/);
  assert.match(main, /state\.basePaintMask=mesh\.userData\.partsBasePaintMask/);
});

test("painted triangle colours persist through named model save and reload", () => {
  assert.match(main, /bodyMeshPaint:bodyMeshes\.flatMap/);
  assert.match(main, /for\(const saved of profile\.bodyMeshPaint\|\|\[\]\)/);
  assert.match(main, /geometry\.setAttribute\("color",new THREE\.Uint8BufferAttribute\(colors,3,true\)\)/);
});

test("single-triangle deletion maps the hit face to its original face and uses undo", () => {
  const start = main.indexOf("function deleteSingleTriangleAt");
  const end = main.indexOf("function erasePartsAt", start);
  const deleter = main.slice(start, end);
  assert.match(deleter, /baseFace=mesh\.userData\.partsCurrentFaceMap\?\.\[currentFace\]\?\?currentFace/);
  assert.match(deleter, /erased\.add\(baseFace\)/);
  assert.match(deleter, /eraserUndoStack\.push\(snapshot\)/);
});

test("Reset Paint restores the original selected skin tone and is undoable", () => {
  assert.match(main, /function controlCentreResetPaint\(\)/);
  assert.match(main, /baseMask\.fill\(0\)/);
  assert.match(main, /eraserUndoStack\.push\(captureEraserState\(mesh,true\)\)/);
});


test("body-component saves triangle paint as sparse colour overrides", () => {
  assert.match(main, /function compactPaintGeometry\(source\)/);
  assert.match(main, /Object\.is\(value,-0\)\?"-0":String\(value\)/);
  assert.doesNotMatch(main, /Math\.round\(value\*100000\)/);
  assert.match(main, /function prepareBodyComponentGeometry\(mesh\)/);
  assert.match(main, /function storeBodyComponentPayload\(id,payload\)/);
  assert.match(main, /catch\(storageError\)\{try\{await deleteBodyComponentPayload\(payloadKey\);\}catch\(cleanupError\)\{console\.warn\(/);
  assert.match(main, /if\(oldPayloadKey&&oldPayloadKey!==payloadKey\)\{try\{await deleteBodyComponentPayload\(oldPayloadKey\);\}catch\(cleanupError\)\{console\.warn\(/);
  assert.match(main, /payloadStorage:"indexeddb",payloadKey/);
  assert.match(main, /record\.payloadStorage==="indexeddb"\?await readBodyComponentPayload\(record\.payloadKey\):record\.payload/);
  assert.match(main, /for\(const \[key,attribute\] of Object\.entries\(geometry\.attributes\)\)attributes\[key\]=packAttribute\(attribute,key\)/);
  assert.match(main, /const constructors=\{Float32Array,Float64Array,Uint16Array,Uint32Array,Int16Array,Int32Array,Int8Array,Uint8Array,Uint8ClampedArray\}/);
  assert.match(main, /paintOverrides\.push\(\[face,/);
  assert.match(main, /geometry\.deleteAttribute\("color"\)/);
  assert.match(main, /const prepared=prepareBodyComponentGeometry\(mesh\),geometry=prepared\.geometry,paintOverrides=prepared\.paintOverrides/);
  assert.match(main, /record=\{version:7,[\s\S]*?paintOverrides/);
  assert.match(main, /record\.version>=6&&Array\.isArray\(record\.paintOverrides\)/);
  assert.match(main, /record\.version<7&&Array\.isArray\(entry\)&&entry\.length===4/);
  assert.match(main, /entry\.length===\(legacy\?4:10\)/);
  assert.match(main, /value>=0&&value<=255/);
  assert.match(main, /Saved triangle paint points outside the component geometry/);
  assert.match(main, /partsBasePaintMask:basePaintMask/);
});

test("Control Centre offers a direct colour picker used by both paint modes", () => {
  assert.match(html, /id="control-paint-colour"[^>]*type="color"/);
  assert.match(main, /wheelWasSelected=controlPaintColour\?\.dataset\.userSelected==="true"/);
  assert.match(main, /controlTone=wheelWasSelected\?controlPaintColour\.value:\(controlPaintColour\?\.value!=="#c9917c"\?controlPaintColour\.value:null\),tone=controlTone\|\|window\.__optimumUniversalPaintTone\|\|appearanceState/);
  assert.match(main, /document\.addEventListener\("input",event=>\{if\(event\.target\?\.id==="control-paint-colour"\)syncUniversalPaintTone\(\);\},true\)/);
});

test("single-face paint uses per-face vertices so adjacent triangles keep independent colours", () => {
  const start = main.indexOf("function ensurePaintableMesh");
  const end = main.indexOf("let paintStrokeActive", start);
  const painter = main.slice(start, end);
  assert.match(painter, /geometry\.toNonIndexed\(\)/);
  assert.match(main, /if\(singleFaceOnly&&face!==hitFace\)continue;/);
  assert.match(main, /if\(tool==="paint-face"\)\{paintPartsAt\(event,true\);return;\}/);
});

test("painted base geometry normalizes existing vertex colours before writing byte RGB values", () => {
  const start = main.indexOf("function paintPartsAt(");
  const end = main.indexOf("function selectSurfaceAt(", start);
  const painter = main.slice(start, end);
  assert.match(painter, /basePosition&&\(!baseColor\|\|!\(baseColor\.array instanceof Uint8Array&&baseColor\.itemSize===3&&baseColor\.normalized\)\)/);
  assert.match(painter, /source\.normalized\?value:value\/integerScale/);
  assert.match(painter, /THREE\.MathUtils\.clamp\(normalized,0,1\)\*255/);
  assert.match(painter, /baseColor=new THREE\.Uint8BufferAttribute\(baseColors,3,true\)/);
});
