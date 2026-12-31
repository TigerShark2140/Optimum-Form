import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("custom model parts and STL parts have separate dropdowns and Add Part buttons", () => {
  assert.ok(html.includes('id="viewer-part-genitalia"'));
  assert.ok(html.includes('id="viewer-model-part-add"'));
  assert.ok(html.includes('id="viewer-part-add-select"'));
  assert.ok(html.includes('id="viewer-part-add"'));
  assert.ok(js.includes("function refreshViewerSavedPartsOptions(sex=viewerPartsSex)"));
  assert.ok(js.includes('addGroup("Custom edited parts",readCreatedParts(),"created"'));
  assert.ok(js.includes('addGroup("Saved model components",readBodyComponents(),"body"'));
  assert.ok(js.includes("function refreshViewerPartAddOptions()"));
  const stlOptions = js.slice(js.indexOf("function refreshViewerPartAddOptions"), js.indexOf("function capturePartsWorldBounds"));
  assert.ok(stlOptions.includes("maleSTLPartCatalog.forEach"));
  assert.ok(stlOptions.includes("femaleSTLPartCatalog.forEach"));
  assert.ok(!stlOptions.includes("readCreatedParts"));
  assert.ok(!stlOptions.includes("readBodyComponents"));
  assert.ok(js.includes('$("#viewer-model-part-add")?.addEventListener("click"'));
  assert.ok(js.includes("addViewerPart(choiceOverride=null)"));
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

test("Weld Mesh can find a reused saved-part group after a second piece is added", () => {
  assert.match(js, /const groupFor=mesh=>combinedPartGroups\.find\(group=>group\.getObjectById\(mesh\.id\)===mesh\)/);
  assert.match(js, /group\.userData\.isCombinedPart=true;group\.userData\.anchorTarget=target;group\.userData\.anchorModelId=activeModelId/);
  assert.match(js, /item\.userData\?\.anchorTarget!==target/);
  assert.match(js, /const sceneGroups=\[\]/);\n  assert.match(js, /const knownGroups=\[\.\.\.new Set\(\[\.\.\.combinedPartGroups,\.\.\.sceneGroups\]\)\]/);\n  assert.match(js, /const candidates=knownGroups\.filter/);
  assert.match(js, /if\(candidates\.length===1\)/);
  assert.match(js, /if\(group\)\{if\(!combinedPartGroups\.includes\(group\)\)combinedPartGroups\.push\(group\);group\.userData\.isCombinedPart=true/);
  assert.match(js, /Weld failed safely:/);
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

test("Model Parts picker keeps custom edited parts visible across Male and Female views", () => {
  const selector = js.slice(js.indexOf("function refreshViewerSavedPartsOptions"), js.indexOf("function refreshViewerPartSelectors"));
  assert.ok(selector.includes('addGroup("Custom edited parts",readCreatedParts(),"created"'));
  assert.ok(selector.includes('const sexLabel=recordSex==="female"?"Female":recordSex==="male"?"Male":"Shared"'));
  assert.ok(!selector.includes("recordSex!==sex"));
  assert.ok(selector.includes('addGroup("Saved model components",readBodyComponents(),"body"'));
  assert.ok(selector.includes('addGroup("Saved edits",readPartsSaves(),"saved"'));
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
