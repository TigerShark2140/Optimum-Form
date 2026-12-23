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

test("indexed source meshes are normalized before extraction and keep all rig data",()=>{
 assert.match(main,/mesh\.geometry\.index\?mesh\.geometry\.toNonIndexed\(\):mesh\.geometry\.clone\(\)/);
 assert.match(main,/const base=source\.userData\.partsBaseGeometry,position=base\.getAttribute\("position"\),indices=\[\]/);
 assert.match(main,/for\(const \[key,attribute\] of Object\.entries\(base\.attributes\)\)geometry\.setAttribute\(key,copySelectedAttribute\(attribute\)\)/);
 assert.match(main,/geometry\.morphTargetsRelative=base\.morphTargetsRelative/);
 assert.match(main,/for\(const \[key,attributes\] of Object\.entries\(base\.morphAttributes\|\|\{\}\)\)geometry\.morphAttributes\[key\]=attributes\.map\(copySelectedAttribute\)/);
 assert.match(main,/const sourceGroup=base\.groups\.find\(group=>sourceOffset>=group\.start&&sourceOffset<group\.start\+group\.count\)/);
 assert.match(main,/geometry\.addGroup\(groupStart,faces\.length\*3-groupStart,groupMaterial\?\?0\)/);
 const start=main.indexOf("function extractSelectedSurface()");
 const end=main.indexOf("function erasePartsAt",start);
 assert.ok(start>=0&&end>start,"The extraction function must remain independently inspectable.");
 const extraction=main.slice(start,end);
 assert.doesNotMatch(extraction,/source\.geometry\s*=|source\.geometry\.dispose\s*\(/,"Extracting a component must not replace or dispose the original body geometry.");
 assert.match(extraction,/extracted\.bind\(source\.skeleton,source\.bindMatrix\)/);
});
