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
