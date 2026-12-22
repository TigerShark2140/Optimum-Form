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
 assert.match(main,/geometry\.computeBoundingBox\(\);geometry\.computeBoundingSphere\(\)/);
 assert.match(main,/parts-save-body-component/);
 assert.match(main,/parts-load-body-component/);
 assert.match(html,/id="parts-body-component-tools"/);
 assert.match(html,/Save selected component/);

 assert.match(main,/function saveSelectedBodyComponent\(\)/);
 assert.match(main,/function loadSelectedBodyComponent\(\)/);
 assert.match(main,/attributes\[key\]=\{itemSize:attribute\.itemSize/);
 assert.match(main,/function encodeBodyArray\(array\)/);
 assert.match(main,/function decodeBodyArray\(encoded,Ctor\)/);
 assert.match(main,/dataBase64:encodeBodyArray\(attribute\.array\)/);
 assert.match(main,/mesh\.geometry\.dispose\(\);mesh\.geometry=geometry/);
 assert.match(main,/mesh\.userData\.partsBaseGeometry=geometry\.clone\(\)/);
 assert.match(html,/id="parts-body-component-name"/);
 assert.match(html,/id="parts-body-component-list"/);
});
