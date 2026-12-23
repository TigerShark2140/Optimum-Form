import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const main=readFileSync(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");

test("selected body surface extracts to an independent articulated mesh",()=>{
 assert.match(main,/function selectSurfaceAt\(event\)/);
 assert.match(main,/partsCurrentFaceMap\?\.\[currentFace\]/);
 assert.match(main,/surfaceSelection\.faces\.add\(face\)/);
 assert.match(main,/function extractSelectedSurface\(\)/);
 assert.match(main,/if\(!source\.isSkinnedMesh\|\|!source\.skeleton\)/);
 assert.match(main,/new THREE\.BufferGeometry\(\)/);
 assert.match(main,/new ArrayType\(faces\.length\*3\*attribute\.itemSize\)/);
 assert.match(main,/extracted\.bind\(source\.skeleton,source\.bindMatrix\)/);
 assert.match(main,/extractedSurface:true/);
 assert.match(main,/source\.parent\?\.add\(extracted\)/);
 assert.match(main,/The source body was left unchanged/);
 assert.match(main,/extractedMeshes:meshes\.filter\(mesh=>mesh\.userData\?\.extractedSurface\|\|mesh\.userData\?\.restoredBodyComponentName\)/);
 assert.match(main,/surfaceSelectStrokeActive/);
 assert.match(html,/id="parts-extract-brush"/);
 assert.match(html,/id="parts-extract-surface"/);
 assert.match(html,/id="parts-extract-status"/);
 assert.match(html,/value="extract">Select surface to extract/);
});

test("indexed source meshes are normalized before face selection and extraction",()=>{
 // Raycaster face indices refer to the rendered (possibly indexed) geometry.
 // The editor converts its editable base to non-indexed triangles so that
 // each face has a stable three-vertex range for brush selection/extraction.
 assert.match(main,/mesh\.geometry\.index\?mesh\.geometry\.toNonIndexed\(\):mesh\.geometry\.clone\(\)/);
 assert.match(main,/partsCurrentFaceMap=Array\.from\(\{length:mesh\.userData\.partsBaseGeometry\.getAttribute\("position"\)\.count\/3/);
 // After erasing/hiding faces, the visible face index must map back to the
 // original base triangle before a surface is selected for extraction.
 assert.match(main,/const baseFace=currentFace>=0\?\(mesh\.userData\.partsCurrentFaceMap\?\.\[currentFace\]\?\?currentFace\):-1/);
 // Extraction copies triangles from the normalized base geometry, not from
 // the reduced display geometry, preserving the selected source surface.
 assert.match(main,/const base=source\.userData\.partsBaseGeometry,position=base\.getAttribute\("position"\),indices=\[\]/);
 assert.match(main,/for\(const face of faces\).*indices\.push\(face\*3,face\*3\+1,face\*3\+2\)/);
 assert.match(main,/for\(const \[key,attribute\] of Object\.entries\(base\.attributes\)\)geometry\.setAttribute\(key,copySelectedAttribute\(attribute\)\)/);
});
