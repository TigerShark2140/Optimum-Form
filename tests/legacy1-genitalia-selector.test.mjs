import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("saved genitalia components are moved out of the Male sidebar and into Model Part Selector", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.doesNotMatch(html, /data-widget-id="parts-library"/);
  assert.match(html, /<section class="viewer-part-selector" id="viewer-part-selector"/);
  assert.match(html, /<label>Model Parts<select id="viewer-part-genitalia"/);
  assert.match(html, /<div hidden aria-hidden="true"><select id="model-part-library"/);
  assert.match(main, /function appendSavedGenitaliaOptions\(select,sex\)/);
  const helper = main.slice(main.indexOf("function appendSavedGenitaliaOptions"), main.indexOf("function refreshViewerPartSelectors"));
  for (const store of ["readBodyComponents()", "readCreatedParts()", "readPartsSaves()"]) assert.ok(helper.includes(store));
  assert.match(helper, /target==="male-body"\|\|target==="legacy-1"\|\|target==="external"/);
  assert.match(helper, /group\.label="Saved model parts and edits"/);
  assert.ok(main.includes("if(kind===\"genitalia\"&&/^(body|created|saved):[0-9]+$/.test(select.value))"));
  assert.match(main, /\$\("#model-part-attach"\)\?\.click\(\)/);
});

test("choosing Legacy 1 from the model selector selects the whole pelvic attachment for dragging", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf('if(preset==="legacy-1"){');
  const end = main.indexOf("\n }", start);
  const handler = main.slice(start, end);
  assert.match(handler, /setLegacyAnatomyVisible\(legacyReady&&/);
  assert.match(handler, /syncLegacyAttachmentParent\(\)/);
  assert.match(handler, /attachedPartMeshes\.male=attachedPartMeshes\.male\.filter\(item=>item!==legacyAnatomyRoot\)/);
  assert.match(handler, /attachedPartMeshes\.male\.push\(legacyAnatomyRoot\)/);
  assert.match(handler, /setAttachedPartSelection\(legacyAnatomyRoot\)/);
  assert.match(main, /sourceReady:legacyAnatomyRoot\.userData\?\.legacyId===1&&legacyAnatomyRoot\.userData\?\.skinnedMeshCount>0/);
  assert.match(main, /if\(externalAnatomySelect\.value==="legacy-1"&&activeSection==="male"&&activeLayer==="skin"\)selectExternalAnatomy\(\)/);
  assert.match(main, /if\(activeSection==="male"&&activeLayer==="skin"&&externalAnatomySelect\.value==="legacy-1"&&legacyAnatomyRoot\.children\.length\)selectExternalAnatomy\(\)/);
  assert.match(main, /const dragObject=legacyTarget\?legacyAnatomyRoot:hit\.object/);
  assert.match(main, /partsDragState\.mesh\.position\.copy\(local\)/);
});

test("Weld Mesh joins the placed assembly to its category bone and preserves that exact attachment on save and reload", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /function resolveCategoryAnchorBone\(root,category,preferredBoneName=/);
  assert.match(main, /genitalia:\["pelvis","root","hips","hip"\]/);
  assert.match(main, /breasts:\["chest","spine"\]/);
  assert.match(main, /hair:\["head","neck"\]/);
  assert.match(main, /anchorBone\.attach\(group\)/);
  assert.match(main, /function weldSelectedAssembly\(\)[\s\S]*?if\(!group\)[\s\S]*?makeIndependentEditableCopy\(source\)/);
  assert.match(main, /const sourceSection=activeSection;[\s\S]*?partsTargetSelect\.value=desired/);
  const weldHandler = main.slice(main.indexOf('$("#control-weld-mesh")'), main.indexOf('$("#parts-load-created-part")'));
  assert.ok(weldHandler.indexOf('if(sourceSection!=="parts")$("#parts-tab")?.click()') < weldHandler.indexOf("partsTargetSelect.value=desired"), "the Parts tab must open before its initialization can reset the selected target");
  assert.match(main, /group\.userData\.anchorBoneName=anchorBone\.name/);
  assert.match(main, /anchorTransform:group\.userData\.anchorBoneName\?/);
  assert.match(main, /modelId,anchorBoneName:group\.userData\.anchorBoneName/);
  assert.match(main, /record\.modelId&&activeModelId&&record\.modelId!==activeModelId/);
  assert.match(main, /resolveCategoryAnchorBone\(maleRoot,record\.anchorCategory\|\|record\.category,record\.anchorBoneName\)/);
  assert.match(main, /resolveCategoryAnchorBone\(bodyRoot,record\.anchorCategory\|\|record\.category,record\.anchorBoneName\)/);
  assert.match(main, /mesh\.quaternion\.fromArray\(record\.anchorTransform\.quaternion/);
  const restore = main.slice(main.indexOf("function loadCreatedPart()"), main.indexOf("function selectPartsMesh("));
  assert.match(restore, /resolveCategoryAnchorBone\(root,record\.anchorCategory\|\|record\.category,record\.anchorBoneName\)/);
  assert.match(restore, /group\.quaternion\.fromArray\(record\.anchorTransform\.quaternion/);
  assert.match(restore, /record\.modelId&&activeModelId&&record\.modelId!==activeModelId/);
  assert.match(main, /Choose the new part's category before welding/);
  assert.doesNotMatch(await read("../optimum-3d-editor/index.html"), /id="weld-position-[xyz]"/);
});

test("bone-attached Legacy 1 welds remain selectable without breaking their skeleton parent", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const editor = main.slice(main.indexOf("function getCurrentEditableMeshes()"), main.indexOf("function resetIndependentEditableCopy()"));
  assert.match(editor, /combinedPartGroups[\s\S]*?filter\(group=>group\.userData\?\.anchorTarget===target&&/);
  assert.match(editor, /flatMap\(group=>getPartsMeshes\(group\)\)/);
  assert.match(editor, /new Set\(\[\.\.\.rootMeshes,\.\.\.anchoredMeshes\]\)/);
  assert.match(editor, /mesh\.userData\?\.isWeldedPart\?mesh:makeIndependentEditableCopy\(mesh\)/);
  assert.match(main, /anchorBone\.attach\(group\)/);
});

test("bone-attached saved parts stay scoped to the exact model version", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const editor = main.slice(main.indexOf("function getCurrentEditableMeshes()"), main.indexOf("function resetIndependentEditableCopy()"));
  assert.match(editor, /const activeModelId=target==="female-body"\?femaleBodyModelId:target==="male-body"\|\|target==="legacy-1"\?maleBodyModelId/);
  assert.match(editor, /group\.userData\.anchorModelId===activeModelId/);
  const weld = main.slice(main.indexOf("function weldSelectedAssembly()"), main.indexOf("function removeSelectedFromAssembly()"));
  assert.match(weld, /anchorModelId=partsTargetSelect\.value==="female-body"\?femaleBodyModelId:maleBodyModelId/);
  assert.match(weld, /anchorTarget===target[\s\S]*?anchorModelId===activeModelId/);
  const load = main.slice(main.indexOf("function loadCreatedPart()"), main.indexOf("function selectPartsMesh()"));
  assert.match(load, /anchorModelId:record\.modelId\|\|""/);
});

test("Weld Mesh only reuses an assembly created for the active model target", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const weld = main.slice(main.indexOf("function weldSelectedAssembly()"), main.indexOf("function removeSelectedFromAssembly()"));
  assert.match(weld, /combinedPartGroups\.find\(item=>selectedPartMesh&&item\.getObjectById\(selectedPartMesh\.id\)===selectedPartMesh&&item\.userData\.anchorTarget===target&&/);
  assert.doesNotMatch(weld, /combinedPartGroups\.find\(item=>item\.parent===root\|\|/);
  const assembly = main.slice(main.indexOf("function connectSelectedParts()"), main.indexOf("function resolveCategoryAnchorBone("));
  assert.match(assembly, /userData=\{isCombinedPart:true,anchorTarget:target,anchorModelId:activeModelId\}/);
});

test("Parts mesh inventory includes bone-parented saved and welded groups for the active target", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const inventory = main.slice(main.indexOf("function getPartsMeshes("), main.indexOf("function makeIndependentEditableCopy("));
  assert.match(inventory, /root===getPartsRoot\(\)/);
  assert.match(inventory, /group\.userData\?\.anchorTarget!==target/);
  assert.match(inventory, /group\.userData\?\.anchorModelId&&activeModelId&&group\.userData\.anchorModelId!==activeModelId/);
  assert.match(inventory, /group\.traverse\(object=>\{/);
  assert.match(inventory, /return \[\.\.\.new Set\(meshes\)\]/);
});

test("Weld Mesh selects only the assembly containing the currently selected mesh", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const weld = main.slice(main.indexOf("function weldSelectedAssembly()"), main.indexOf("function removeSelectedFromAssembly()"));
  assert.match(weld, /combinedPartGroups\.find\(item=>selectedPartMesh&&item\.getObjectById\(selectedPartMesh\.id\)===selectedPartMesh&&item\.userData\.anchorTarget===target/);
});

test("new assemblies capture the active target and model id before adding parts", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const assembly = main.slice(main.indexOf("function connectSelectedParts()"), main.indexOf("function resolveCategoryAnchorBone("));
  assert.match(assembly, /const root=getPartsRoot\(\),first=selectedPartMesh,target=partsTargetSelect\?\.value\|\|"none"/);
  assert.match(assembly, /const activeModelId=target==="female-body"\?femaleBodyModelId:target==="male-body"\|\|target==="legacy-1"\?maleBodyModelId/);
  assert.match(assembly, /userData=\{isCombinedPart:true,anchorTarget:target,anchorModelId:activeModelId\}/);
});

test("Save Part persists only the currently selected welded assembly for the active model", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /g=>selectedPartMesh&&g\.getObjectById\(selectedPartMesh\.id\)===selectedPartMesh/);
  assert.match(save, /g\.userData\.anchorTarget===target/);
  assert.match(save, /g\.userData\.anchorModelId===activeModelId/);
});

test("Legacy 1 tap selection prioritizes projected local bounds over the overlapping base skin", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf('canvas.addEventListener("pointerdown",event=>');
  const end = main.indexOf('if(!rotateObjectMode&&(activeSection==="male"||activeSection==="female")', start);
  const handler = main.slice(start, end);
  assert.match(handler, /Always give its projected[\s\S]*?footprint priority/);
  assert.match(handler, /mesh.geometry.computeBoundingBox\(\);mesh.updateWorldMatrix\(true,false\)/);
  assert.match(handler, /mesh.localToWorld\(new THREE\.Vector3\(x,y,z\)\)\.project\(camera\)/);
  assert.match(handler, /if\(event.clientX>=left&&event.clientX<=right&&event.clientY>=top&&event.clientY<=bottom\|\|Math.hypot\(event.clientX-centerX,event.clientY-centerY\)<=48\)hit=\{object:legacyAnatomyRoot\}/);
  assert.doesNotMatch(handler, /if\(!hit\)\{/);
});
