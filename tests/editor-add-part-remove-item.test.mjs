import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("one combined parts library lists original STL and saved edited parts", () => {
  assert.ok(html.includes('id="viewer-part-add-select"'));
  assert.ok(html.includes('id="control-save-category"'));
  assert.ok(html.includes('value="genitalia"'));
  assert.ok(html.includes('value="eyes"'));
  assert.ok(html.includes('value="hair"'));
  assert.ok(html.includes('id="viewer-part-add-select"'));
  assert.ok(html.includes('id="viewer-part-add"'));
  assert.ok(js.includes("function refreshViewerSavedPartsOptions(){refreshViewerPartAddOptions();}"));
  assert.ok(js.includes("function refreshViewerPartAddOptions()"));
  const picker = js.slice(js.indexOf("function refreshViewerPartAddOptions"), js.indexOf("function capturePartsWorldBounds"));
  assert.ok(picker.includes("[...maleSTLPartCatalog,...femaleSTLPartCatalog]"));
  assert.ok(picker.includes('addGroup("Created / edited parts",readCreatedParts(),"created"'));
  assert.ok(picker.includes('addGroup("Saved body components",readBodyComponents(),"body"'));
  assert.ok(picker.includes('addGroup("Saved edits",readPartsSaves(),"saved"'));
  assert.ok(!html.includes('id="viewer-model-part-add"'));
  assert.ok(js.includes("addViewerPart(choiceOverride=null)"));
});
test("packed created parts remain available to the active-model attachment picker", () => {
  const start = js.indexOf("const refreshComponentLibrary=");
  const end = js.indexOf("const encodePaintBytes=", start);
  assert.ok(start >= 0 && end > start);
  const refresh = js.slice(start, end);
  assert.ok(refresh.includes("record.geometry?.positions?.length||record.geometry?.packed?.positions?.length"));
});

test("shared Parts Library adds saved parts without a Male/Female selector gate", () => {
  const addStart = js.indexOf("async function addViewerPart");
  const addEnd = js.indexOf('$("#viewer-part-add")', addStart);
  const addHandler = js.slice(addStart, addEnd);
  assert.ok(addStart >= 0 && addEnd > addStart);
  assert.doesNotMatch(addHandler, /Switch the Parts selector to the matching model/);
  assert.doesNotMatch(addHandler, /\(target==="female-body"\?"female":"male"\)!==viewerPartsSex/);
  const createdStart = js.indexOf("function loadCreatedPart");
  const createdEnd = js.indexOf("function ", createdStart + 10);
  const createdLoader = js.slice(createdStart, createdEnd);
  assert.doesNotMatch(createdLoader, /\(record.target==="female-body"\?"female":"male"\)!==viewerPartsSex/);
});
test("Model Parts Add Part restores saved edit snapshots in their matching viewer target", () => {
  assert.match(js, /kind==="saved"\?readPartsSaves\(\):\[\]/);
  assert.match(js, /if\(kind==="saved"\)\{/);
  assert.match(js, /populatePartsSaves\(\);[\s\S]*?loadPartsVersion\(\)/);
  assert.ok(js.includes('if(!/^(body|created|saved):[0-9]+$/.test(choice))'));
});

test("added parts remain independent until the user explicitly connects them", () => {
  assert.match(js, /function offsetAddedPartAside\(object,referenceBounds\)/);
  assert.match(js, /function selectAddedPart\(mesh\)/);
  const start=js.indexOf("function selectAddedPart(mesh)");
  const end=js.indexOf("async function addViewerPart",start);
  const addSelection=js.slice(start,end);
  assert.match(addSelection, /selectPartsMesh\(mesh\)/);
  assert.doesNotMatch(addSelection, /connectSelectedParts\(\)/);
  assert.doesNotMatch(addSelection, /group\.attach/);
  assert.match(js, /group\.attach\(first\);group\.attach\(second\)/);
  assert.match(js, /group\.attach\(addition\)/);
  assert.match(js, /Each piece remains independently adjustable/);
});

test("Remove Item removes only the selected custom part from the viewer", () => {
  assert.match(html, /id="control-remove-item"/);
  assert.match(js, /\$\("#control-remove-item"\)\?\.addEventListener\("click"/);
  assert.match(js, /The selected base model is protected/);
  assert.match(js, /Its saved library copy and original STL file remain available/);
});

test("Weld Mesh recovers a still-attached assembly after selection refresh", () => {
  const start=js.indexOf("async function weldSelectedAssembly()");
  const end=js.indexOf("function removeSelectedFromAssembly()",start);
  assert.ok(start>=0&&end>start);
  const weld=js.slice(start,end);
  for (const fragment of [
    "const sceneGroups=[]",
    "root.traverse(object=>",
    "object.userData?.isCombinedPart",
    "const knownGroups=[...new Set([...combinedPartGroups,...sceneGroups])]",
    "const candidates=knownGroups.filter",
    "if(candidates.length===1)",
    "combinedPartGroups.push(group)",
    "Weld failed safely:"
  ]) assert.ok(weld.includes(fragment),"Missing weld recovery behaviour: "+fragment);
});


test("Control Centre has an overall item-size slider immediately below brush size", () => {
  const brushIndex = html.indexOf("Brush Size");
  const sizeIndex = html.indexOf('id="control-centre-item-size"');
  assert.ok(brushIndex >= 0 && sizeIndex > brushIndex);
  assert.match(html.slice(brushIndex, sizeIndex), /Brush Size/);
  const sizeLabelIndex = html.indexOf("Overall Item Size");
  assert.ok(sizeLabelIndex > brushIndex && sizeIndex > sizeLabelIndex);
  assert.match(js, /controlCentreItemSize\?\.addEventListener\("input"/);
  assert.match(js, /target\.scale\.setScalar\(size\)/);
});

test("hair, eyes, and individual clothing options can be selected as complete items", () => {
  assert.match(js, /function getCurrentAppearanceSelectableRoots\(\)/);
  assert.match(js, /roots\.clothing\?\.visible\?/);
  assert.match(js, /function resolveAppearanceSelectionTarget\(object\)/);
  assert.match(js, /\.\.\.getCurrentAppearanceSelectableRoots\(\)/);
  assert.match(js, /appearanceTarget\|\|hit\.object/);
  assert.match(js, /const selectable=activeSection==="parts"\|\|activeSection==="male"\|\|activeSection==="female"/);
});

test("skin-tone selection also primes the universal paint colour", () => {
  assert.match(js, /if\(selection\?\.skinTone\)\{const paintWheel=/);
  assert.match(js, /paintWheel\.dataset\.userSelected="false"/);
  assert.match(js, /window\.__optimumUniversalPaintTone=selection\.skinTone/);
});


test("adding an STL to a Parts appearance preview uses a standalone assembly and keeps the body hidden", () => {
  assert.match(html, /option value="assembly">Standalone parts assembly · no body/);
  assert.match(js, /const partsAssemblyRoot=new THREE\.Group\(\)/);
  assert.match(js, /if\(partsTargetSelect\.value==="assembly"\)return partsAssemblyRoot/);
  assert.match(js, /target="assembly";partsTargetSelect\.value=target;await activatePartsTarget\(target\)/);
  assert.match(js, /femaleSTL=target\.startsWith\("stl-female-"\),assembly=target==="assembly",previewSex=partsPreviewSelection\.sex/);
  assert.match(js, /maleRoot\.visible=assembly\?previewSex==="male"/);
  assert.match(js, /femaleRoot\.visible=femaleBody\|\|\(assembly&&previewSex==="female"\)/);
  assert.match(js, /const preview=assembly&&previewSex==="male"/);
  assert.match(js, /Standalone parts assembly · no body/);
});

test("Parts appearance preview remains visible and selectable beside newly added items", () => {
  assert.match(js, /function getPartsAppearancePreviewRoot\(\)/);
  assert.match(js, /getPartsAppearancePreviewRoot\(\)\?\[getPartsAppearancePreviewRoot\(\)\]:\[\]/);
  assert.match(js, /activeSection==="parts"&&partsTargetSelect\?\.value==="assembly"\?resolvePartsAppearanceSelectionTarget\(hit\.object\):null/);
  assert.match(js, /if\(referenceBounds\.isEmpty\(\)&&partsTargetSelect\?\.value==="assembly"\)/);
  assert.match(js, /function framePartsAssembly\(\)/);
  assert.match(js, /if\(target==="assembly"\)\{framePartsAssembly\(\);\}/);
});

test("combined Parts Library keeps custom edited parts visible without a sex filter", () => {
  const selector = js.slice(js.indexOf("function refreshViewerPartAddOptions"), js.indexOf("function capturePartsWorldBounds"));
  assert.ok(selector.includes("[...maleSTLPartCatalog,...femaleSTLPartCatalog]"));
  assert.ok(selector.includes('addGroup("Created / edited parts",readCreatedParts(),"created"'));
  assert.ok(selector.includes('addGroup("Saved body components",readBodyComponents(),"body"'));
  assert.ok(selector.includes('addGroup("Saved edits",readPartsSaves(),"saved"'));
  assert.ok(!selector.includes("recordSex!==sex"));
});

test("overall item size slider starts at its exact midpoint with room to shrink or enlarge", () => {
  assert.ok(html.includes('id="parts-overall-scale" type="range" min="0.25" max="1.75" step="0.01" value="1"'));
  assert.ok(js.includes("clamp(root.scale.x,.25,1.75)"));
});

test("saved edits are added as independent copies rather than restored over the target model", () => {
  assert.ok(js.includes("selectedMeshIndex:meshes.indexOf(selectedPartMesh)"));
  assert.ok(js.includes("function createSavedEditAssemblyItem(save,sourceRoot,sourceMeshes)"));
  assert.ok(js.includes("partsAssemblyRoot.add(addition)"));
  assert.ok(js.includes("savedEditCopy:true"));
});
test("adding an STL always uses the standalone Parts assembly and the assembly is hidden outside Parts & Apparel", () => {
  const addStart=js.indexOf("async function addViewerPart");
  const addEnd=js.indexOf("function ",addStart+30);
  const addPart=js.slice(addStart,addEnd);
  assert.ok(addPart.includes("const root=partsAssemblyRoot"));
  assert.ok(js.includes('partsAssemblyRoot.visible=parts&&partsTargetSelect?.value==="assembly"'));
});


test("unified library sends saved and created parts to the active model attachment workflow", () => {
  const addStart = js.indexOf("async function addViewerPart");
  const addEnd = js.indexOf('$("#viewer-part-add")', addStart);
  const addHandler = js.slice(addStart, addEnd);
  assert.ok(addHandler.includes('if(activeSection==="male"||activeSection==="female")') && addHandler.includes("await loadViewerSavedPart(choice,activeSection);return;"));
  const attachStart = js.indexOf('$("#model-part-attach")?.addEventListener');
  const attachEnd = js.indexOf('$("#model-part-unselect")', attachStart);
  const attachHandler = js.slice(attachStart, attachEnd);
  assert.ok(attachStart >= 0 && attachEnd > attachStart);
  assert.doesNotMatch(attachHandler, /record\.sex&&record\.sex!=="other"&&record\.sex!==activeSection/);
  assert.match(attachHandler, /const source=bodyRoot\.getObjectByProperty\("isMesh",true\)/);
  assert.match(attachHandler, /saved\.target==="male-body"\|\|saved\.target==="female-body"/);
  assert.match(attachHandler, /matching model rig is unavailable|rig is compatible/);
});


test("saved full-edit snapshots never restore over an active Male or Female model", () => {
  const start = js.indexOf("async function addViewerPart");
  const end = js.indexOf('$("#viewer-part-add")', start);
  const handler = js.slice(start, end);
  const savedGuard = handler.indexOf('if(kind==="saved")');
  const route = handler.indexOf("await loadViewerSavedPart(choice,activeSection)");
  assert.ok(savedGuard >= 0 && route > savedGuard);
  assert.match(handler.slice(savedGuard, route), /full saved edit snapshot, not a standalone part/);
  assert.match(handler.slice(savedGuard, route), /return;/);
  assert.doesNotMatch(handler.slice(savedGuard, route), /loadPartsVersion\(\)/);
});


test("created custom parts are not blocked by saved model-version metadata in active tabs", () => {
  const start = js.indexOf('$("#model-part-attach")?.addEventListener');
  const end = js.indexOf('$("#model-part-unselect")', start);
  const handler = js.slice(start, end);
  const createdStart = handler.indexOf('if(choice.startsWith("created:"))');
  const createdEnd = handler.indexOf('const saved=readPartsSaves()', createdStart);
  const created = handler.slice(createdStart, createdEnd);
  assert.ok(createdStart >= 0 && createdEnd > createdStart);
  assert.doesNotMatch(created, /record\.modelId&&activeModelId/);
  assert.match(created, /if\(record\.anchorBoneName&&!anchorBone\)/);
  assert.match(created, /The saved attachment bone is not available on this model/);
});


test("active model attachment accepts packed created-part geometry and restores vertex colours", () => {
  const start = js.indexOf('$("#model-part-attach")?.addEventListener');
  const end = js.indexOf('$("#model-part-unselect")', start);
  const handler = js.slice(start, end);
  const createdStart = handler.indexOf('if(choice.startsWith("created:"))');
  const createdEnd = handler.indexOf('const saved=readPartsSaves()', createdStart);
  const created = handler.slice(createdStart, createdEnd);
  assert.match(created, /record\.geometry\?\.packed\?\.positions/);
  assert.match(created, /unpackWeldedGeometry\(record\.geometry\)/);
  assert.match(created, /decodedGeometry\.colors/);
  assert.match(created, /new THREE\.Float32BufferAttribute\(decodedGeometry\.positions,3\)/);
});
