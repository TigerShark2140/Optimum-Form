import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("assembly duplicates are independent and retain their own editable geometry", () => {
  const duplicate = main.slice(main.indexOf("function duplicateSelectedPart()"), main.indexOf("function connectSelectedParts()"));
  assert.match(duplicate, /source\.geometry\.clone\(\)/);
  assert.match(duplicate, /source\.material\.map\(m=>m\.clone\(\)\)/);
  assert.match(duplicate, /isIndependentDuplicate:true/);
  assert.match(duplicate, /root\.add\(clone\)/);
});

test("assembly weld is required before a named part can be saved", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /if\(!group\.userData\.meshUnionComplete\)/);
  assert.match(save, /if\(!name\)/);
  assert.match(save, /isWeldedPart/);
  assert.match(save, /partsCreatedKey/);
  assert.match(save, /localStorage\.setItem\(partsCreatedKey,serialized\)/);
  assert.match(save, /3500000/);
});

test("compact save uses a byte budget instead of a fixed vertex-count cutoff",()=>{\n const save=main.slice(main.indexOf("function saveCombinedPart()"),main.indexOf("function loadCreatedPart()"));\n assert.doesNotMatch(save,/position\\.count>60000/);\n assert.match(save,/packedCharacters/);\n assert.match(save,/retainedLength\\+JSON\\.stringify\\(recordBase\\)\\.length\\+packedCharacters\\+256>3500000/);\n assert.match(save,/packed:packWeldedGeometry/);\n});\n\n
test("saved welded parts preserve category, target and triangle geometry", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /const recordBase=\{version:7,name,category,sex,target,modelId,anchorBoneName:[\s\S]*?geometry:\{\.\.\.colorData,skeletonBoneNames\}/);
  assert.match(save, /p\.target===partsTargetSelect\.value/);
  assert.match(save, /triangleCount:position\.count\/3/);
  assert.match(save, /sourceCount:group\.userData\.weldedSourceCount/);
  assert.match(save, /anchorBoneName:group\.userData\.anchorBoneName/);
});

test("saved welded parts reload only to their original target as one editable mesh", () => {
  const load = main.slice(main.indexOf("function loadCreatedPart()"), main.indexOf("function selectPartsMesh("));
  assert.match(load, /record\.target!==partsTargetSelect\.value/);
  assert.match(load, /unpackWeldedGeometry\(record\?\.geometry\)[\s\S]*?new THREE\.Float32BufferAttribute\(savedGeometry\.positions,3\)/);
  assert.match(load, /isWeldedPart:true,isIndependentDuplicate:true/);
  assert.match(load, /group\.userData\.meshUnionComplete=true/);
  assert.match(load, /combinedPartGroups\.push\(group\)/);
});

test("same-named saved parts remain independent across male and female targets", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /p\.name\.toLowerCase\(\)===name\.toLowerCase\(\)[\s\S]*?\(p\.category\|\|"body-parts"\)===category[\s\S]*?p\.target===partsTargetSelect\.value/);
});

test("category-based welding anchors genitalia to the pelvis and preserves its placed transform", () => {
  const resolver = main.slice(main.indexOf("function resolveCategoryAnchorBone("), main.indexOf("function weldSelectedAssembly("));
  const weld = main.slice(main.indexOf("function weldSelectedAssembly("), main.indexOf("function removeSelectedFromAssembly("));
  assert.match(resolver, /genitalia:\["pelvis","root","hips","hip"\]/);
  assert.match(weld, /const anchorBone=resolveCategoryAnchorBone\(root,category\|\|"other"\)/);
  assert.match(weld, /getGroupToRigRootBindMatrix\(THREE,root,group,skeleton\)/);
  assert.match(weld, /result\.geometry\.applyMatrix4\(geometryToRigRoot\)/);
  assert.match(weld, /root\.attach\(child\);child\.visible=false/);
  assert.match(weld, /root\.add\(group\);group\.position\.set\(0,0,0\)/);
  assert.match(weld, /anchorBone\.attach\(group\)/);
  assert.match(weld, /group\.userData\.anchorBoneName=anchorBone\.name/);
  assert.match(weld, /group\.userData\.anchorTarget=partsTargetSelect\.value/);
});

test("saved category-bound welded parts restore their exact bone-local transform", () => {
  const load = main.slice(main.indexOf("function loadCreatedPart()"), main.indexOf("function selectPartsMesh("));
  assert.match(load, /resolveCategoryAnchorBone\(root,record\.anchorCategory\|\|record\.category,record\.anchorBoneName\)/);
  assert.match(load, /\(savedGeometry\.skinIndices\?root:\(anchorBone\|\|root\)\)\.add\(group\)/);
  assert.match(load, /group\.position\.fromArray\(record\.anchorTransform\.position\|\|\[0,0,0\]\)/);
  assert.match(load, /group\.quaternion\.fromArray\(record\.anchorTransform\.quaternion\|\|\[0,0,0,1\]\)/);
  assert.match(load, /group\.scale\.fromArray\(record\.anchorTransform\.scale\|\|\[1,1,1\]\)/);
});

test("saved welded skin preserves four influences and validates the original rig on restore",()=>{
 const save=main.slice(main.indexOf("function saveCombinedPart()"),main.indexOf("function loadCreatedPart()"));
 const load=main.slice(main.indexOf("function loadCreatedPart()"),main.indexOf("function selectPartsMesh("));
 assert.match(save,/skinIndices=welded\.isSkinnedMesh\?welded\.geometry\.getAttribute\("skinIndex"\)\.array:null/);
 assert.match(save,/skinWeights=welded\.isSkinnedMesh\?welded\.geometry\.getAttribute\("skinWeight"\)\.array:null/);
 assert.match(save,/skeletonBoneNames=welded\.isSkinnedMesh\?welded\.skeleton\.bones\.map\(bone=>bone\.name\):\[\]/);
 assert.match(load,/JSON\.stringify\(boneNames\)!==JSON\.stringify\(record\.geometry\.skeletonBoneNames\|\|\[\]\)/);
 assert.match(load,/new THREE\.SkinnedMesh\(geometry,material\)/);
 assert.match(load,/mesh\.bind\(loadedSkeleton,mesh\.matrixWorld\.clone\(\)\)/);
 assert.match(load,/savedGeometry\.skinIndices\?root:\(anchorBone\|\|root\)/);
});
