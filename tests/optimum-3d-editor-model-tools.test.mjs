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
  assert.match(html, /<option value="base-female-v1">Female 1<\\/option>/);
  assert.match(html, /<option value="free-base-female-v1">Female 2<\\/option>/);
  assert.match(html, /<option value="realistic-female-v1">Female 3<\\/option>/);
  for (const id of ["female-anatomy-highpoly-v1","sexy-girl-v1","female-overlay-v1"]) assert.doesNotMatch(html,new RegExp(id));
  for (const file of ["female_anatomy__women_highpoly.glb","sexy_girl_made_for_animation_gaming_maya_etc_..glb"]) assert.ok(!main.includes(file));
  assert.match(main, /free_base_body_female_nude\\.glb/);
  assert.match(main, /realistic_female_body\\.glb/);
  assert.match(main, /function bindAlternateFemaleSkin\\(root,visibleMeshes\\)/);
  assert.match(main, /function syncFemaleBodyVisibility\\(\\)/);
  assert.match(main, /function syncFemaleRigControls\\(\\)/);
  assert.match(main, /FEMALE SKIN · NON-ARTICULATED MODEL/);
});

test("successfully rigged remaining alternate female models remain enabled in pose controls", () => {
  assert.ok(main.includes('const disabled=activeSection==="female"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.get(femaleBodyModelId)?.articulated'));
  assert.match(main, /control\\.disabled=disabled/);
  assert.match(main, /void setFemaleBodyModel\\(femaleBodyModelSelect\\.value\\)/);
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

test("custom body components are not attached until their coordinate and rig mapping is supported", () => {
  assert.match(main, /This saved component type cannot be attached to this model\./);
  assert.match(main, /if\(saved\.target==="external"\|\|saved\.target==="legacy-1"\)/);
  assert.match(main, /if\(activeSection!=="male"\)/);
  assert.match(main, /This saved anatomy component is mounted to the male model only\./);
});


test("male body selector omits the retired Male models 2, 5 and 7", () => {
  for (const [id,label] of [["base-male-v1","Male model 1"],["male-figure-study-v1","Male model 3"],["male-anatomy-figure-v1","Male model 4"],["male-by-william-v1","Male model 6"]]) {
    assert.match(html, new RegExp('<option value="' + id + '">' + label + '<\\\\/option>'), "Missing retained selector option: " + label);
  }
  for (const id of ["free-rigged-male-v1","male-body-v1","male-overlay-v1"]) assert.doesNotMatch(html,new RegExp(id));
  for (const file of ["free_rigged_male_basemesh.glb","male_body.glb"]) assert.ok(!main.includes(file));
  for (const file of ["male_anatomy_figure.glb", "male_by_william.glb"]) assert.ok(main.includes(file));
});

test("previously unlisted root-level male STL files are selectable", () => {
  for (const id of ["stl-male-eldkatten-phallus", "stl-male-127818-surface", "stl-male-842635-solid"]) {
    assert.ok(main.includes(id), "Missing male STL catalogue entry: " + id);
  }
});
