import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const stagingStart = main.indexOf("const stageItems=[]");
const stagingEnd = main.indexOf("const stageRaycaster", stagingStart);
const staging = main.slice(stagingStart, stagingEnd);

test("Staging reads only valid saved created-part triangle geometry", () => {
  assert.match(staging, /const stageCreatedParts=\(\)=>\{[\s\S]*?optimum-3d-editor-created-parts-v1/);
  assert.match(staging, /const geometry=row\.geometry\|\|\{\},positions=geometry\.positions/);
  assert.match(staging, /positions\.length>=9/);
  assert.match(staging, /positions\.length%9===0/);
  assert.match(staging, /positions\.length\/9<=20000/);
  assert.match(staging, /positions\.every\(value=>Number\.isFinite\(value\)\)/);
});

test("saved parts are added as independent selectable scene objects", () => {
  const add = staging.slice(staging.indexOf("const stageAddPart="), staging.indexOf("const stageAdd=async"));
  assert.match(add, /new THREE\.BufferGeometry\(\)/);
  assert.match(add, /new THREE\.Float32BufferAttribute\(positions,3\)/);
  assert.match(add, /root\.userData\.stagePart=true/);
  assert.match(add, /kind:"part"/);
  assert.match(add, /partRef:\{name:record\.name,category:record\.category\|\|"body-parts",target:record\.target\}/);
  assert.match(add, /stageItems\.length>=12/);
  assert.match(add, /stageItems\.push\(item\)/);
});

test("part selection disables model-only pose controls", () => {
  assert.match(staging, /const poseDisabled=disabled\|\|item\.kind==="part"/);
  assert.match(staging, /stage-angle.*disabled=poseDisabled/);
  assert.match(staging, /stage-joint.*disabled=poseDisabled/);
  assert.match(staging, /stage-axis.*disabled=poseDisabled/);
});

test("saved scenes persist part identity and its independent transform", () => {
  const saveStart = staging.indexOf('document.getElementById("stage-save-scene")');
  const loadStart = staging.indexOf('document.getElementById("stage-load-scene")', saveStart);
  const save = staging.slice(saveStart, loadStart);
  assert.match(save, /kind:"part",name:item\.name,partRef:item\.partRef/);
  assert.match(save, /position:item\.root\.position\.toArray\(\)/);
  assert.match(save, /rotation:item\.root\.rotation\.toArray\(\)/);
  assert.match(save, /scale:item\.root\.scale\.toArray\(\)/);
  assert.match(save, /localStorage\.setItem\(stageScenesKey,JSON\.stringify\(rows\)\)/);
  assert.match(save, /Add at least one model or saved part before saving a scene/);
});

test("scene loading preflights required parts and device limits before clearing the current scene", () => {
  const loadStart = staging.indexOf('document.getElementById("stage-load-scene")');
  const load = staging.slice(loadStart, staging.indexOf("stageRefreshScenes();stageRefreshParts();", loadStart));
  assert.match(load, /!Array\.isArray\(saved\.items\)\|\|!saved\.items\.length/);
  assert.match(load, /saved\.items\.length>12/);
  assert.match(load, /saved\.items\.filter\(item=>item\.kind!=="part"\)\.length>4/);
  assert.match(load, /const availableParts=stageCreatedParts\(\)/);
  assert.match(load, /const missingPart=saved\.items\.find/);
  assert.ok(load.indexOf("const missingPart=") < load.indexOf("const previousItems=stageItems.slice()"), "part preflight must happen before replacing the current scene");
  assert.match(load, /The current scene was left unchanged/);
});

test("scene preflight rejects malformed transforms and ambiguous part references before clearing", () => {
  const loadStart = staging.indexOf('document.getElementById("stage-load-scene")');
  const load = staging.slice(loadStart, staging.indexOf("stageRefreshScenes();stageRefreshParts();", loadStart));
  assert.match(load, /const partMatches=data=>availableParts\.filter/);
  assert.match(load, /partMatches\(data\)\.length!==1/);
  assert.match(load, /const validVector=\(value,length\)=>/);
  assert.match(load, /data\.scale\?\.some\(value=>Math\.abs\(value\)<1e-6\)/);
  assert.match(load, /!validJointRows\(data\.pivots\|\|\[\]\)/);
  assert.match(load, /!validJointRows\(data\.bodyJoints\|\|\[\]\)/);
  assert.match(load, /That saved scene contains an invalid object or transform/);
  assert.ok(load.indexOf("const invalidObject=") < load.indexOf("const previousItems=stageItems.slice()"), "transform validation must happen before replacing the current scene");
});

test("loading a saved scene resolves parts by name, category and target, then restores transforms", () => {
  const loadStart = staging.indexOf('document.getElementById("stage-load-scene")');
  const load = staging.slice(loadStart, staging.indexOf("stageRefreshScenes();stageRefreshParts();", loadStart));
  assert.match(load, /data\.kind==="part"&&data\.partRef/);
  assert.match(load, /const partMatches=data=>availableParts\.filter\(part=>part\.name===data\.partRef\?\.name/);
  assert.match(load, /\(part\.category\|\|"body-parts"\)===data\.partRef\?\.category/);
  assert.match(load, /part\.target===data\.partRef\?\.target/);
  assert.match(load, /const partRecord=partMatches\(data\)\[0\],partItem=stageAddPart\(partRecord,data\.rigModelRef\|\|null\)/);
  assert.match(load, /partItem\.root\.position\.fromArray/);
  assert.match(load, /partItem\.root\.rotation\.fromArray/);
  assert.match(load, /partItem\.root\.scale\.fromArray/);
  assert.match(load, /stageUpdateRiggedPartBind\(partItem\)/);
});

test("failed staged model loads cannot reuse a previously selected scene item", () => {
  const addStart = staging.indexOf("const stageAdd=async(sex,profile=null)=>");
  const frameStart = staging.indexOf("const stageFrame=()=>", addStart);
  const add = staging.slice(addStart, frameStart);
  assert.match(add, /The male skin could not be loaded\.";return null/);
  assert.match(add, /if\(!loaded\)\{stageStatus\.textContent="The saved model skin could not be loaded\.[^;]*;return null;\}/);
  assert.ok(add.indexOf("await setFemaleBodyModel(profile.bodyModelId)") < add.indexOf("const source=stageCurrentRoot(sex)"), "the source root must be resolved after the saved skin finishes loading");
  assert.ok(add.indexOf("await setMaleBodyModel(profile.bodyModelId)") < add.indexOf("const source=stageCurrentRoot(sex)"), "the source root must be resolved after the saved skin finishes loading");
  assert.match(add, /return item;/);
  const loadStart = staging.indexOf('document.getElementById("stage-load-scene")');
  const load = staging.slice(loadStart, staging.indexOf("stageRefreshScenes();stageRefreshParts();", loadStart));
  assert.match(load, /const item=await stageAdd\(data\.sex/);
  assert.match(load, /if\(!item\|\|item\.kind==="part"\|\|item\.name!==data\.name\)/);
  assert.match(load, /if\(!item\|\|item\.kind==="part"\|\|item\.name!==data\.name\)\{loadFailed=true;break;\}/);
  assert.doesNotMatch(load, /const item=stageItems\[stageItems\.length-1\]/);
});

test("the Staging saved-parts selector refreshes after new parts are saved", () => {
  assert.match(staging, /window\.addEventListener\("optimum-created-parts-updated",stageRefreshParts\)/);
  assert.match(staging, /document\.getElementById\("staging-tab"\)\.addEventListener\("click",stageRefreshParts\)/);
});

test("opening Staging does not delete saved profiles or scenes that reference unavailable models", () => {
  assert.doesNotMatch(staging, /localStorage\.setItem\(stageProfilesKey,JSON\.stringify\(savedProfiles\.filter/);
  assert.doesNotMatch(staging, /localStorage\.setItem\(stageScenesKey,JSON\.stringify\(cleaned\)\)/);
});

test("Staging labels saved parts as scene objects rather than male models", () => {
  assert.match(staging, /option\.textContent=\(item\.kind==="part"\?"Saved part · ":item\.sex==="female"\?"Female · ":"Male · "\)\+item\.name/);
  assert.match(staging, /Choose a scene object/);
  assert.match(main, /<strong>Scene objects<\/strong>/);
});

test("removing or replacing a staged saved part disposes its private geometry and materials", () => {
  assert.match(staging, /const stageDisposeItem=item=>\{[\s\S]*?item\.root\.removeFromParent\(\)/);
  assert.match(staging, /if\(item\.kind!=="part"\)return/);
  assert.match(staging, /node\.geometry\?\.dispose\?\.\(\)/);
  assert.match(staging, /materials\.forEach\(material=>material\?\.dispose\?\.\(\)\)/);
  assert.match(staging, /removeItems\.forEach\(item=>stageDisposeItem\(item\)\)/);
  assert.match(staging, /previousItems\.forEach\(stageDisposeItem\)/);
});

test("Staging validates saved skin-weight payloads before listing parts",()=>{
 assert.match(staging,/hasIndices=Array\.isArray\(geometry\.skinIndices\),hasWeights=Array\.isArray\(geometry\.skinWeights\)/);
 assert.match(staging,/geometry\.skinIndices\.length===positions\?\.length\/3\*4/);
 assert.match(staging,/geometry\.skeletonBoneNames\.length>0/);
 assert.match(staging,/geometry\.skinWeights\.every\(value=>Number\.isFinite\(value\)&&value>=0\)/);
});

test("Staging binds saved welded skin to the matching model's cloned skeleton",()=>{
 const add=staging.slice(staging.indexOf("const stageAddPart="),staging.indexOf("const stageDisposeItem="));
 assert.match(add,/matchingRigs=stageItems\.filter\(item=>item\.kind!==\"part\"&&item\.sex===record\.sex&&item\.modelId===record\.modelId\)/);
 assert.match(add,/new THREE\.SkinnedMesh\(geometry,material\)/);
  assert.match(add,/const sourceBoneNames=record\.geometry\.skeletonBoneNames\|\|\[\],candidates=\[\]/);
  assert.match(add,/candidates\.sort\(\(a,b\)=>a\.names\.length-b\.names\.length\)/);
  assert.match(add,/sourceBoneNames\.every\(name=>names\.includes\(name\)\)/);
  assert.match(add,/const boneIndexMap=sourceBoneNames\.map\(name=>stageBoneIndex\.get\(name\)\)/);
 assert.match(add,/new Set\(sourceBoneNames\)\.size!==sourceBoneNames\.length/);
 assert.doesNotMatch(add,/boneNames\.length!==sourceBoneNames\.length/);
 assert.match(add,/boneIndexMap\.some\(index=>!Number\.isInteger\(index\)\)/);
 assert.match(add,/const mappedSkinIndices=\[\]/);\n assert.match(add,/mappedSkinIndices\.push\(\.\.\.skinIndices\.map\(index=>boneIndexMap\[index\]\)\)/);
 assert.match(add,/new THREE\.Uint16BufferAttribute\(mappedSkinIndices,4\)/);
 assert.match(add,/rigItem\.root\.add\(root\)/);
 assert.match(add,/mesh\.bind\(skeleton,referenceMesh\.bindMatrix\.clone\(\)\.multiply\(root\.matrix\)\)/);
 assert.match(add,/rigBinding:hasSkin\?\{mesh,skeleton,baseBindMatrix:referenceMesh\.bindMatrix\.clone\(\)\}:null/);
 assert.match(add,/rigModelRef:rigItem\?\{stageId:rigItem\.stageId,sex:rigItem\.sex,modelId:rigItem\.modelId\}:null/);
});

test("Staging restores static saved-part bone attachment and its saved transform",()=>{
 const add=staging.slice(staging.indexOf("const stageAddPart="),staging.indexOf("const stageDisposeItem="));
 assert.match(add,/node\.isBone&&node\.name===record\.anchorBoneName/);
 assert.match(add,/anchorBone\.add\(root\)/);
 assert.match(add,/root\.position\.fromArray\(record\.anchorTransform\?\.position/);
 assert.match(add,/root\.quaternion\.fromArray\(record\.anchorTransform\?\.quaternion/);
 assert.match(add,/root\.scale\.fromArray\(record\.anchorTransform\?\.scale/);
});

test("Staging removes rig-dependent saved parts when their source model is removed",()=>{
 assert.match(staging,/removeItems=selected\.kind===\"part\"\?\[selected\]:stageItems\.filter\(item=>item===selected\|\|item\.rigModelRef\?\.stageId&&item\.rigModelRef\.stageId===selected\.stageId/);
 assert.match(staging,/item\.root\.removeFromParent\(\)/);
});

test("Staging preflights required rig models and loads models before their saved parts",()=>{
 const loadStart=staging.indexOf('document.getElementById("stage-load-scene")');
 const load=staging.slice(loadStart,staging.indexOf("stageRefreshScenes();stageRefreshParts();",loadStart));
 assert.match(load,/const missingRiggedPart=saved\.items\.find/);
 assert.match(load,/const matchingModels=saved\.items\.filter\(model=>model\.kind===\"model\"&&model\.sex===record\.sex&&model\.modelId===record\.modelId\)/);
 assert.match(load,/const pending=\[\.\.\.saved\.items\.filter\(item=>item\.kind===\"model\"\),\.\.\.saved\.items\.filter\(item=>item\.kind===\"part\"\)\]/);
});

test("Staging scene loads are transactional and restore the previous scene after any object fails",()=>{
 const loadStart=staging.indexOf('document.getElementById("stage-load-scene")');
 const load=staging.slice(loadStart,staging.indexOf("stageRefreshScenes();stageRefreshParts();",loadStart));
 assert.match(load,/const previousItems=stageItems\.slice\(\),previousSelected=stageSelected/);
 assert.match(load,/previousTopLevel=previousItems\.filter/);
 assert.match(load,/const retainedSceneChildren=new Set\(scene\.children\)/);
 assert.match(load,/for\(const child of \[\.\.\.scene\.children\]\)if\(!retainedSceneChildren\.has\(child\)\)child\.removeFromParent\(\)/);
 assert.match(load,/let loadFailed=false/);
 assert.match(load,/try\{for\(const data of pending\)/);
 assert.match(load,/catch\(error\)\{loadFailed=true;loadFailureReason=error\?\.message\|\|String\(error\);\}/);
 assert.match(load,/if\(loadFailed\)\{[\s\S]*previousItems\.forEach\(item=>stageItems\.push\(item\)\)/);
 assert.match(load,/previousTopLevel\.forEach\(item=>scene\.add\(item\.root\)\)/);
 assert.match(load,/The previous scene was restored unchanged/);
 assert.match(load,/previousItems\.forEach\(stageDisposeItem\)/);
});

test("Staging scene references preserve the exact model instance for each attached part",()=>{
 assert.match(staging,/stageId:stageMakeId\(\)/);
 assert.match(staging,/stageId:item\.stageId/);
 assert.match(staging,/rigModelRef:item\.rigModelRef/);
 assert.match(staging,/rigModelRef\?\.stageId\?matchingRigs\.find\(item=>item\.stageId===rigModelRef\.stageId\)/);
 assert.match(staging,/matchingRigs\.length===1\?matchingRigs\[0\]:null/);
 assert.match(staging,/Select the exact model this saved part belongs to before adding it/);
});

test("Staging rejects ambiguous legacy part references but restores exact rig identity in new scenes",()=>{
 assert.match(staging,/matchingModels\.length!==1/);
 assert.match(staging,/data\.rigModelRef\?\.stageId\?!matchingModels\.some\(model=>model\.stageId===data\.rigModelRef\.stageId\)/);
 assert.match(staging,/if\(data\.stageId\)item\.stageId=data\.stageId/);
});

test("Staging attached saved parts move using world-space controls and drag offsets",()=>{
 assert.match(staging,/const stageWorldPosition=item=>item\.root\.getWorldPosition\(new THREE\.Vector3\(\)\)/);
 assert.match(staging,/const stageUpdateRiggedPartBind=item=>\{const binding=item\?\.rigBinding/);
 assert.match(staging,/stageSelected\.root\.scale\.setScalar\(value\);stageUpdateRiggedPartBind\(stageSelected\)/);
 assert.match(staging,/binding\.baseBindMatrix\.clone\(\)\.multiply\(item\.root\.matrix\)/);
 assert.match(staging,/const stageSetWorldPosition=\(item,position\)=>\{const local=position\.clone\(\);if\(item\.root\.parent\)\{item\.root\.parent\.updateWorldMatrix\(true,true\);item\.root\.parent\.worldToLocal\(local\);\}item\.root\.position\.copy\(local\);stageUpdateRiggedPartBind\(item\);\}/);
 assert.match(staging,/const world=stageWorldPosition\(stageSelected\);world\[key\]=value;stageSetWorldPosition\(stageSelected,world\)/);
 assert.match(main,/offset:stageWorldPosition\(item\)\.sub\(stageHit\)/);
 assert.match(main,/const desired=stageHit\.clone\(\)\.add\(stageDrag\.offset\);stageSetWorldPosition\(stageDrag\.item,desired\)/);
});

test("Parts appearance widgets enforce exclusive Male/Female visibility",()=>{
 assert.match(main,/window\.dispatchEvent\(new Event\(\"optimum-appearance-hosts-refresh\"\)\)/);
 assert.doesNotMatch(main,/const hidden=activeSection!==\"parts\"\|\|sex!==panelSex/);
 assert.match(main,/viewerPartsSexSelect\?\.addEventListener\(\"change\",\(\)=>\{\s*viewerPartsSex=viewerPartsSexSelect\.value;\s*refreshViewerPartSelectors\(viewerPartsSex\);/);
});
test("Staging diagnostics expose rig identity and compare independence only between full models",()=>{
 assert.match(main,/stageId:item\.stageId\|\|null/);
 assert.match(main,/rigModelRef:item\.rigModelRef\|\|null/);
 assert.match(main,/skeletonBoneNames:\[\.\.\.skeletons\.values\(\)\]/);
 assert.match(main,/boneNames:\[\.\.\.bones\]\.map\(bone=>bone\.name\)/);
 assert.match(main,/rigBindMatrix:item\.rigBinding\?\.mesh\.bindMatrix\.elements\.slice\(\)\|\|null/);
 assert.match(main,/rigBound:!!item\.rigBinding/);
 assert.match(main,/rigSharesHostSkeleton=model\.kind==="part"&&model\.rigBound/);
 assert.match(main,/modelRigs=models\.filter\(model=>model\.kind!=="part"\)/);
});

test("Staging scene saves only named pivots and body joints that can be restored by name",()=>{
 const saveStart=staging.indexOf('document.getElementById("stage-save-scene")');
 const save=staging.slice(saveStart,staging.indexOf('document.getElementById("stage-load-scene")',saveStart));
 assert.match(save,/pivots:stagePivots\(item\.sex\)\.all\.filter\(source=>typeof source\.name==="string"&&source\.name\.length>0\)/);
 assert.ok(save.includes('(item.sex==="female"?femalePosingBody:malePosingBody)?.all?.filter(source=>typeof source.name==="string"&&source.name.length>0)'));
 assert.equal((save.match(/rotation:item\.map\.get\(source\)\?\.rotation\.toArray\(\)\.slice\(0,3\)\|\|\[0,0,0\]/g)||[]).length,2,"Euler rotations must serialize as XYZ triples, not four-value Three.js arrays");
});

test("Staging scene saves model, part, pivot and body-joint Euler rotations as three-value XYZ vectors", () => {
  const saveStart = staging.indexOf('document.getElementById("stage-save-scene")');
  const save = staging.slice(saveStart, staging.indexOf('document.getElementById("stage-load-scene")', saveStart));
  assert.equal((save.match(/rotation:item\.map\.get\(source\)\?\.rotation\.toArray\(\)\.slice\(0,3\)\|\|\[0,0,0\]/g) || []).length, 2);
  assert.equal(save.split("rotation:item.root.rotation.toArray().slice(0,3)").length - 1, 2, "model and part root Euler rotations must serialize as XYZ triples");
});
