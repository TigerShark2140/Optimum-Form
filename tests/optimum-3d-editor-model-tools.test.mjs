import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Male and Female tabs retain editing tools while history controls live in the shared Control Centre", () => {
  for (const id of ["model-editing-widget", "model-erasing-widget", "model-edit-component", "model-edit-tool", "model-eraser-mode", "model-eraser-activate"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  for (const id of ["control-undo", "control-redo", "control-reset-erased", "control-rotate-object", "control-rotate-view"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.ok(main.includes("function getCurrentEditableMeshes()"));
  assert.ok(main.includes('activeSection==="female"?femalePosingBody:activeSection==="male"?malePosingBody:null'));
  assert.ok(main.includes('const modelMode=(activeSection==="male"||activeSection==="female")&&activeLayer==="skin"'));
  assert.ok(main.includes("function erasePartsAt(event)"));
  assert.match(main, /modelEditTool="erase"/);
  assert.match(main, /model-eraser-activate/);
});
test("female body selector retains only the three approved lightweight presets", () => {
  for (const [id,label] of [["base-female-v1","Female 1"],["free-base-female-v1","Female 2"],["realistic-female-v1","Female 3"]]) {
    assert.ok(html.includes('<option value="'+id+'">'+label+'</option>'));
  }
  for (const id of ["female-anatomy-highpoly-v1","sexy-girl-v1","female-overlay-v1"]) assert.ok(!html.includes(id));
  for (const file of ["female_anatomy__women_highpoly.glb","sexy_girl_made_for_animation_gaming_maya_etc_..glb"]) assert.ok(!main.includes(file));
  assert.ok(main.includes("free_base_body_female_nude.glb"));
  assert.ok(main.includes("realistic_female_body.glb"));
  assert.ok(main.includes("function bindAlternateFemaleSkin(root,visibleMeshes)"));
  assert.ok(main.includes("function syncFemaleBodyVisibility()"));
  assert.ok(main.includes("function syncFemaleRigControls()"));
  assert.ok(main.includes("FEMALE SKIN · NON-ARTICULATED MODEL"));
});

test("successfully rigged remaining alternate female models remain enabled in pose controls", () => {
  assert.ok(main.includes('const disabled=activeSection==="female"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.get(femaleBodyModelId)?.articulated'));
  assert.ok(main.includes("control.disabled=disabled"));
  assert.ok(main.includes("void setFemaleBodyModel(femaleBodyModelSelect.value)"));
});

test("main-model edits use isolated geometry and materials without cloning the articulation rig", () => {
  assert.match(main, /function makeIndependentEditableCopy\(source\)/);
  assert.match(main, /copy\.geometry=source\.geometry\.clone\(\)/);
  assert.match(main, /copy\.material=Array\.isArray\(source\.material\)\?source\.material\.map\(item=>item\.clone\(\)\):source\.material\.clone\(\)/);
  assert.match(main, /const copy=source\.clone\(false\)/);
  assert.match(main, /source\.visible=false/);
  assert.match(main, /modelEditCopies\.set\(source,copy\)/);
});

test("saved model profiles retain transforms and removed body faces, then reset before restore", () => {
  assert.match(main, /bodyMeshTransforms:/);
  assert.match(main, /bodyMeshEdits:/);
  assert.match(main, /erased:\[\.\.\.\(editable\.userData\.partsErasedFaces\|\|\[\]\)\]/);
  assert.match(main, /hidden:\[\.\.\.\(editable\.userData\.partsHiddenFaces\|\|\[\]\)\]/);
  assert.match(main, /const mesh=resetIndependentEditableCopy\(source\),saved=savedTransforms\.get\(source\.name\)/);
  assert.match(main, /mesh\.userData\.partsErasedFaces=new Set\(saved\.erased\|\|\[\]\)/);
  assert.match(main, /rebuildPartsGeometry\(mesh\)/);
});

test("weld recovers a still-attached assembly from the active scene when its runtime registry is stale", () => {
  const start=main.indexOf("async function weldSelectedAssembly()");
  const end=main.indexOf("function removeSelectedFromAssembly()",start);
  assert.ok(start>=0&&end>start,"The weld action must remain independently inspectable.");
  const weld=main.slice(start,end);
  for (const fragment of [
    "const sceneGroups=[]",
    "root.traverse(object=>",
    "object.userData?.isCombinedPart",
    "const knownGroups=[...new Set([...combinedPartGroups,...sceneGroups])]",
    "if(!combinedPartGroups.includes(group))combinedPartGroups.push(group)"
  ]) assert.ok(weld.includes(fragment),"Missing weld recovery behaviour: "+fragment);
});

test("custom body components are not attached until their coordinate and rig mapping is supported", () => {
  assert.match(main, /This saved component type cannot be attached to this model\./);
  assert.match(main, /if\(saved\.target==="external"\|\|saved\.target==="legacy-1"\)/);
  assert.match(main, /if\(activeSection!=="male"\)/);
  assert.match(main, /This saved anatomy component is mounted to the male model only\./);
});


test("male body selector omits the retired Male models 2, 5 and 7", () => {
  for (const [id,label] of [["base-male-v1","Male model 1"],["male-figure-study-v1","Male model 3"],["male-anatomy-figure-v1","Male model 4"],["male-by-william-v1","Male model 6"]]) {
    assert.ok(html.includes('<option value="'+id+'">'+label+'</option>'), "Missing retained selector option: "+label);
  }
  for (const id of ["free-rigged-male-v1","male-body-v1","male-overlay-v1"]) assert.ok(!html.includes(id));
  assert.ok(!main.includes('"free-rigged-male-v1":'));
  assert.ok(!main.includes('"male-body-v1":'));
  for (const file of ["male_anatomy_figure.glb", "male_by_william.glb"]) assert.ok(main.includes(file));
});

test("previously unlisted root-level male STL files are selectable", () => {
  for (const id of ["stl-male-eldkatten-phallus", "stl-male-127818-surface", "stl-male-842635-solid"]) {
    assert.ok(main.includes(id), "Missing male STL catalogue entry: " + id);
  }
});

test("female STL Parts preview uses its independent root while preserving the original Male STL root", () => {
  assert.ok(main.includes('const workspaceLoad=activeSection==="parts",sequence=workspaceLoad?++partsSTLLoadSequence:++femaleAnatomyLoadSequence,partRoot=workspaceLoad?externalAnatomyRoot:(item.sex==="female"?femalePartsRoot:externalAnatomyRoot);'));
  assert.ok(main.includes('if(partsTargetSelect.value.startsWith("stl-female-"))return externalAnatomyRoot;'));
  assert.ok(main.includes('femalePartsRoot.visible=false;'));
  assert.ok(main.includes('externalAnatomyRoot.visible=target!=="none"&&!assembly&&!legacySelected&&!maleBody&&!femaleBody&&target.startsWith("stl-")&&!partsBoneView;'));
  assert.ok(main.includes('if(partRoot===externalAnatomyRoot)externalAnatomyAttached=false;'));
});
