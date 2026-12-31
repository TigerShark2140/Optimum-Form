import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { parseSTLGeometry } from "../optimum-3d-editor/src/stl-part-loader.js";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("twenty uploaded female STL files have separate Female Parts & Apparel catalogue entries", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const deploy = await read("../.github/workflows/deploy-pages.yml");
  const files = [
    "We_Are_Beautiful_–_191644-VUNN-1_–_solid.stl",
    "We_Are_Beautiful_–_224629-VLAN-1_–_surface.stl",
    "We_Are_Beautiful_–_238112-VLNN-1_–_surface.stl",
    "We_Are_Beautiful_–_289574-VLAN-1_–_surface.stl",
    "We_Are_Beautiful_–_320912-VLNN-1_–_solid.stl",
    "We_Are_Beautiful_–_426060-VLNP-1_–_surface.stl",
    "We_Are_Beautiful_–_591522-VLAN-1_–_surface.stl",
    "We_Are_Beautiful_–_560271-VLNN-1_–_solid.stl",
    "We_Are_Beautiful_–_482357-VLNN-1_–_solid.stl",
    "We_Are_Beautiful_–_482357-VSNN-1_–_surface.stl",
    "We_Are_Beautiful_–_489561-VLRN-1_–_surface.stl",
    "We_Are_Beautiful_–_681382-VLAP-1_–_surface.stl",
    "We_Are_Beautiful_–_755536-VLNN-1_–_solid.stl",
    "We_Are_Beautiful_–_757038-VSNN-1_–_solid.stl",
    "We_Are_Beautiful_–_755536-VLNN-1_–_surface.stl",
    "We_Are_Beautiful_–_746625-VLNP-1_–_surface.stl",
    "We_Are_Beautiful_–_746625-VLNX-1_–_surface.stl",
    "We_Are_Beautiful_–_746625-VLRN-1_–_surface.stl",
    "We_Are_Beautiful_–_883440-VLAN-1_–_surface.stl",
    "We_Are_Beautiful_–_883440-VLSN-1_–_surface.stl"
  ];
  assert.match(main, /const femaleSTLPartCatalog=\[/);
  assert.match(main, /stlPartOptionsGroup\.label="Male \+ Female STL parts · shared catalogue/);
  for (const file of files) assert.ok(main.includes(file), "Missing female STL catalogue file: " + file);
  assert.match(main, /folder:"female-parts"/);
  assert.match(main, /sex:"female"/);
  assert.match(deploy, /cp -R optimum-3d-editor\/src\/female-parts\/\./);
  assert.match(deploy, /dist\/optimum-3d-editor\/src\/female-parts/);
});

test("Female Parts STL uses the shared Parts viewer; Male STL keeps its original protected root", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /partRoot=workspaceLoad\?partsSTLRoot:loadSection==="female"\?femalePartsRoot:loadSection==="male"\?maleSTLRoot/);
  assert.match(main, /if\(partsTargetSelect\.value\.startsWith\("stl-"\)\)return partsSTLRoot/);
  assert.match(main, /femalePartsRoot\.visible=false/);
  assert.ok(main.includes('partsSTLRoot.visible=target!=="none"&&!assembly&&!maleBody&&!femaleBody&&target.startsWith("stl-")&&!partsBoneView;'));
  assert.match(main, /if\(partRoot===externalAnatomyRoot\)externalAnatomyAttached=false/);
  assert.match(main, /if\(partsTargetSelect\.value\.startsWith\("stl-"\)\)return partsSTLRoot/);
});
test("the STL conversion catalogue resolves male and female folders without mixing targets", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /\[\.\.\.maleSTLPartCatalog,\.\.\.femaleSTLPartCatalog\]\.find/);
  assert.match(main, /new URL\("\.\/"\+folder\+"\/"\+encodeURIComponent\(item\.file\)/);
  assert.match(main, /if\(partsTargetSelect\.value\.startsWith\("stl-"\)\)return partsSTLRoot/);
  assert.match(main, /target=mesh\?\.userData\?\.stlCatalogId\|\|null,matchesSelection=!!mesh&&target===requestedTarget/);
  assert.match(main, /loaded:matchesSelection,visible:matchesSelection&&!!mesh\.visible/);
});


test("real female STL assets decode into finite, non-empty triangle geometry", async () => {
  for (const fileName of [
    "We_Are_Beautiful_–_224629-VLAN-1_–_surface.stl",
    "We_Are_Beautiful_–_191644-VUNN-1_–_solid.stl"
  ]) {
    const file = await readFile(new URL("../optimum-3d-editor/src/female-parts/" + fileName, import.meta.url));
    const triangles = file.readUInt32LE(80);
    assert.equal(file.length, 84 + triangles * 50, fileName + " must be a complete binary STL");
    const geometry = parseSTLGeometry(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    assert.equal(geometry.userData.sourceFormat, "binary-stl");
    assert.equal(geometry.userData.triangleCount, triangles);
    assert.ok(geometry.boundingSphere.radius > 0);
    assert.ok(Number.isFinite(geometry.boundingSphere.radius));
    geometry.dispose();
  }
});

test("female STL target loading is race-safe, visible, and framed to the actual object bounds", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /let partsSTLLoadSequence=0,femaleAnatomyLoadSequence=0/);
  assert.match(main, /workspaceLoad\?\(sequence!==partsSTLLoadSequence\|\|activeSection!=="parts"\|\|partsTargetSelect\?\.value!==item\.id\):\(sequence!==femaleAnatomyLoadSequence\|\|activeSection!==loadSection\)/);
  assert.match(main, /mesh\.visible=true;\s*partRoot\.add\(mesh\);partRoot\.visible=true/);
  assert.match(main, /if\(target\.startsWith\("stl-"\)\|\|target==="external"\)framePartsObject\(selectedRoot\)/);
  assert.match(main, /function framePartsObject\(object\)/);
  assert.match(main, /const horizontalFov=2\*Math\.atan\(Math\.tan\(verticalFov\/2\)\*aspect\)/);
  assert.match(main, /camera\.near=Math\.max\(\.00001,distance\/10000\);camera\.far=Math\.max\(1000,distance\*100\)/);
  assert.match(main, /controls\.minDistance=Math\.max\(\.000001,distance\*\.01\)/);
  assert.match(main, /controls\.maxDistance=Math\.max\(6,distance\*100\)/);
  assert.match(main, /function verifyPartsViewerRender\(object,kind,target,name=""/);
  assert.match(main, /trianglesRendered:triangles,drawCalls:calls,inFrustum,centerOnScreen/);
  assert.match(main, /verifyPartsViewerRender\(stlMeshes\[0\],"stl",target/);
  assert.match(main, /Female STL loaded · /);
  assert.match(main, /window\.__optimumPartsViewerDebug=\{kind,target,name,meshCount,trianglesRendered:triangles/);
});

test("newly saved packed STL parts are discoverable and framed when restored", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /record\.geometry\?\.positions\?\.length\|\|record\.geometry\?\.packed\?\.positions\?\.length/);
  assert.match(main, /group\.visible=true;group\.traverse\(object=>\{if\(object\.isMesh\)\{object\.visible=true;object\.frustumCulled=false;object\.renderOrder=20;\}\}\);combinedPartGroups\.push\(group\)/);
  assert.match(main, /verifyPartsViewerRender\(group,"created-part",partsTargetSelect\.value,record\.name\)/);
  assert.match(main, /Could not decode saved part/);
  assert.match(main, /savedGeometry\.positions\.some\(value=>!Number\.isFinite\(value\)\)/);
  assert.match(main, /material\.polygonOffset=true;material\.polygonOffsetFactor=-1;material\.polygonOffsetUnits=-1/);
});

test("switching STL targets hides and clears the previous mesh until the selected file is attached", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /if\(otherRoot\)otherRoot\.visible=false;partRoot\.visible=false;\s*partRoot\.traverse\(object=>\{if\(object\.geometry\)object\.geometry\.dispose\(\)/);
  assert.match(main, /mesh\.userData\.stlCatalogId=item\.id/);
  assert.match(main, /mesh\.userData\?\.stlCatalogId===target/);
});

test("Female skin appearance changes cannot cancel an in-progress Parts & Apparel STL load", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /let partsSTLLoadSequence=0,femaleAnatomyLoadSequence=0/);
  assert.match(main, /const loadSection=activeSection,workspaceLoad=loadSection==="parts",sequence=workspaceLoad\?\+\+partsSTLLoadSequence:\+\+femaleAnatomyLoadSequence/);
  assert.match(main, /workspaceLoad\?\(sequence!==partsSTLLoadSequence\|\|activeSection!=="parts"\|\|partsTargetSelect\?\.value!==item\.id\):\(sequence!==femaleAnatomyLoadSequence\|\|activeSection!==loadSection\)/);
  assert.match(main, /if\(activeSection==="parts"\)return;\s*if\(value==="none"\)\{femaleAnatomyLoadSequence\+\+/);
});

test("Female STL visibility survives Parts empty-state synchronization without exposing the Male mount", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /femalePartsRoot\.visible=false/);
  assert.match(main, /partsSTLRoot\.visible=!empty&&!assembly&&!partsBoneView&&target\.startsWith\("stl-"\)/);
  assert.match(main, /Parts workspace uses its own scene-level root for both sexes/);
  assert.ok(main.includes('partsSTLRoot.visible=target!=="none"&&!assembly&&!maleBody&&!femaleBody&&target.startsWith("stl-")&&!partsBoneView;'));
  assert.match(main, /rootVisible:!!root\.visible,rootChildCount:root\.children\.length,partsBoneView/);
});


test("an explicit Female STL selection cannot be replaced by a remembered appearance preview", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /activeSection==="parts"&&!target\.startsWith\("stl-"\)&&partsPreviewSelection\.kind==="genitalia"/);
  assert.match(main, /selectedRoot\.visible=true;selectedMeshes\.forEach\(mesh=>\{mesh\.visible=true;mesh\.frustumCulled=false;\}\);framePartsObject\(selectedMeshes\[0\]\)/);
  assert.match(main, /femaleSTL\?"FEMALE STL PART · PARTS & APPAREL"/);
  assert.match(main, /femaleSTL\?"Female STL viewer ready"/);
});

test("appearance previews cannot hide or replace an explicitly selected Female STL in Parts & Apparel", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf("function updatePartsAppearancePreview(detail)");
  const end = main.indexOf("function ", start + 10);
  assert.ok(start >= 0 && end > start, "appearance preview handler must be present");
  const preview = main.slice(start, end);
  assert.ok(preview.includes('if(activeSection==="parts"&&(partsTargetSelect?.value||"none").startsWith("stl-")){applyPartsVisibility();return;}'));
  assert.equal(main.includes("stlTarget"), false, "visibility must not depend on an undeclared target variable");
  assert.ok(main.includes('partsSTLRoot.visible=target!=="none"&&!assembly&&!maleBody&&!femaleBody&&target.startsWith("stl-")&&!partsBoneView;'));
});

test("Male and Female STL Add Part selections stay in their current model tab and viewer", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /const maleSTLRoot=new THREE\.Group\(\);maleSTLRoot\.name="Male standalone STL parts"/);
  assert.match(main, /partRoot=workspaceLoad\?partsSTLRoot:loadSection==="female"\?femalePartsRoot:loadSection==="male"\?maleSTLRoot/);
  const start = main.indexOf("async function addViewerPart");
  const end = main.indexOf('const records=kind==="created"', start);
  assert.ok(start >= 0 && end > start, "STL Add Part handler must be independently inspectable");
  const stlHandler = main.slice(start, end);
  assert.match(stlHandler, /if\(activeSection==="male"\|\|activeSection==="female"\)/);
  assert.match(stlHandler, /if\(\(item\.sex\|\|"male"\)!==activeSection\)/);
  assert.match(stlHandler, /await selectFemaleAnatomy\(item\.id\)/);
  assert.match(stlHandler, /await loadSTLIntoPartsWorkspace\(item\)/);
  assert.match(stlHandler, /if\(target==="assembly"\)\{\s*viewerPartsSex=item\.sex\|\|"male"/);
  const modelTabRoute = stlHandler.indexOf('if(activeSection==="male"||activeSection==="female")');
  const partsTabSwitch = stlHandler.indexOf('if(activeSection!=="parts")$("#parts-tab")?.click()');
  assert.ok(modelTabRoute >= 0 && partsTabSwitch > modelTabRoute, "model-tab routing must return before the Parts & Apparel fallback");
  assert.match(main, /maleSTLRoot\.visible=section==="male"&&activeLayer==="skin"/);
  assert.match(main, /femalePartsRoot\.visible=section==="female"&&activeLayer==="skin"/);
  assert.match(main, /function getPlacementRoot\(\)\{return activeSection==="female"\?femalePartsRoot:activeSection==="male"&&maleSTLRoot\.children\.length\?maleSTLRoot/);
});
