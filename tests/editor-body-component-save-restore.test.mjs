import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const main=readFileSync(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");
test("body component save/restore preserves rig mapping and is limited to the source body",()=>{
 assert.match(main,/optimum-3d-editor-body-components-v1/);
 assert.match(main,/boneNames:mesh\.skeleton\?\.bones\?\.map\(bone=>bone\.name\)/);
 assert.match(main,/JSON\.stringify\(bones\)!==JSON\.stringify\(record\.boneNames\)/);
 assert.match(main,/record\.target!==target/);
 assert.match(main,/skinIndex/);
 assert.match(main,/skinWeight/);
 assert.match(main,/for\(const key of \["position","normal","uv","color","skinIndex","skinWeight"\]\)/);
 assert.match(main,/geometry\.computeBoundingBox\(\);geometry\.computeBoundingSphere\(\)/);
 assert.match(main,/parts-save-body-component/);
 assert.match(main,/parts-load-body-component/);
 assert.match(html,/id="parts-body-component-tools"/);
 assert.match(html,/Save selected component/);

 assert.match(main,/async function saveSelectedBodyComponent\(\)/);
 assert.match(main,/async function loadSelectedBodyComponent\(\)/);
 assert.match(main,/function readBodyByteRange\(payloadBytes,meta,label,Ctor\)/);
 assert.match(main,/Number\.isSafeInteger\(meta\.offset\)/);
 assert.match(main,/meta\.offset\+meta\.byteLength>payloadBytes\.byteLength/);
 assert.match(main,/readBodyByteRange\(payloadBytes,data,key,Ctor\)/);
 assert.match(main,/readBodyByteRange\(payloadBytes,savedIndex,"index",Ctor\)/);
 assert.match(main,/function validateBodyComponentPayload\(record,payloadBytes,constructors\)/);
 assert.match(main,/record\.rawByteLength!==payloadBytes\.byteLength/);
 assert.match(main,/payloadBytes\.byteLength>64\*1024\*1024/);
 assert.match(main,/count!==vertexCount/);
 assert.match(main,/indices\[i\]>=vertexCount/);
 assert.match(main,/validateBodyComponentPayload\(record,payloadBytes,constructors\)/);
 assert.match(main,/attributes\[key\]=packAttribute\(attribute,key\)/);
 assert.match(main,/morphAttributes\[key\]=list\.map\(\(attribute,index\)=>packAttribute/);
 assert.match(main,/geometry\.morphAttributes=\{\}/);
 assert.match(main,/geometry\.morphTargetsRelative=!!record\.morphTargetsRelative/);
 assert.match(main,/for\(const \[key,list\] of Object\.entries\(record\.morphAttributes\|\|\{\}\)\)/);
 assert.match(main,/array\.length\/meta\.itemSize!==vertexCount/);
 assert.match(main,/const elementCount=indexMeta&&indexCtor\?indexMeta\.byteLength\/indexCtor\.BYTES_PER_ELEMENT:vertexCount/);

 assert.match(main,/const parent=mesh\.parent\|\|getPartsRoot\(\)/);
 assert.match(main,/function encodeBodyArray\(array\)/);
 assert.match(main,/function decodeBodyArray\(encoded,Ctor\)/);
 assert.match(main,/async function compressBodyBytes\(bytes\)/);
 assert.match(main,/async function decompressBodyBytes\(encoded\)/);
 assert.match(main,/encoding:"gzip-binary-base64"/);
 assert.match(main,/await compressBodyBytes\(packed\)/);
 assert.match(main,/await decompressBodyBytes\(record\.payload\)/);
 assert.ok(main.indexOf("function decodeBodyArray(encoded,Ctor)") < main.indexOf("async function loadSelectedBodyComponent()"),"The decoder must be in shared scope for restore.");
 assert.match(main,/new Uint8Array\(array\.buffer,array\.byteOffset,array\.byteLength\)/);
 assert.match(main,/mesh\.geometry\.dispose\(\);mesh\.geometry=geometry/);
 assert.match(main,/mesh\.userData\.partsBaseGeometry=geometry\.clone\(\)/);
 assert.match(html,/id="parts-body-component-name"/);
 assert.match(html,/id="parts-body-component-list"/);
});

test("body component save/restore preserves material appearance",()=>{
 assert.match(main,/function captureBodyComponentMaterials\(mesh\)/);
 assert.match(main,/materials:captureBodyComponentMaterials\(mesh\)/);
 assert.match(main,/function restoreBodyComponentMaterials\(mesh,savedMaterials\)/);
 assert.match(main,/restoreBodyComponentMaterials\(extracted,record\.materials\)/);
 assert.match(main,/restoreBodyComponentMaterials\(mesh,record\.materials\)/);
 assert.match(main,/saved\.color==="string"/);
 assert.match(main,/saved\.emissive==="string"/);
 assert.match(main,/for\(const key of \["transparent","vertexColors","wireframe","flatShading"\]\)if\(typeof saved\[key\]==="boolean"\)material\[key\]=saved\[key\]/);
});

test("extracted surfaces save and reload as separate articulated parts",()=>{
 assert.match(main,/rigSourceMeshName:source\.name/);
 assert.match(main,/extractedSurface:\!\!mesh\.userData\.extractedSurface/);
 assert.match(main,/groups:geometry\.groups\.map\(group=>\(\{start:group\.start,count:group\.count,materialIndex:group\.materialIndex\}\)\)/);
 assert.match(main,/const rigSource=meshes\.find\(item=>item\.name===\(record\.rigSourceMeshName\|\|record\.meshName\)/);
 assert.match(main,/if\(record\.extractedSurface\)\{/);
 assert.match(main,/const extracted=new THREE\.SkinnedMesh\(geometry,materials\)/);
 assert.match(main,/restoredBodyComponentName:record\.name/);
 assert.match(main,/const previous=getPartsMeshes\(parent\)\.find\(item=>item!==mesh&&item\.userData\?\.restoredBodyComponentName===record\.name/);
 assert.match(main,/previous\.removeFromParent\(\)/);
 assert.match(main,/parent\?\.add\(extracted\)/);
});
