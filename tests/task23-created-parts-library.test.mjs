import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("saving a newly created part notifies the model component library", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /localStorage\.setItem\(partsCreatedKey,serialized\)/);
  assert.match(save, /window\.dispatchEvent\(new Event\("optimum-created-parts-updated"\)\)/);
});

test("Male model component library includes named saves and created parts for supported targets", () => {
  const start = main.indexOf("const refreshComponentLibrary=");
  const end = main.indexOf("const encodePaintBytes=", start);
  const refresh = main.slice(start, end);
  assert.match(refresh, /readPartsSaves\(\)/);
  assert.match(refresh, /readBodyComponents\(\)/);
  assert.match(refresh, /body\.forEach\(\(\{record,index\}\)=>\{const option=document\.createElement\("option"\);option\.value="body:"\+index/);
  assert.match(refresh, /readCreatedParts\(\)/);
  assert.match(refresh, /record\.name&&record\.geometry\?\.positions\?\.length/);
  assert.match(refresh, /saved\.forEach\(\(\{record,index\}\)=>\{const o=document\.createElement\("option"\);o\.value="saved:"\+index/);
  assert.match(refresh, /o\.value="created:"\+index/);
});

test("attaching a created part rebuilds its saved geometry under the correct Male target", () => {
  const start = main.indexOf('$("#model-part-attach")?.addEventListener("click"');
  const end = main.indexOf("\n });", start);
  const handler = main.slice(start, end);
  assert.match(handler, /choice\.startsWith\("created:"\)/);
  assert.match(handler, /record\.geometry\.positions/);
  assert.match(handler, /new THREE\.BufferGeometry\(\)/);
  assert.match(handler, /record\.target==="legacy-1"\?legacyAnatomyRoot:externalAnatomyRoot/);
  assert.match(handler, /createdComponentIndex/);
  assert.match(handler, /externalAnatomyAttached=true/);
  assert.match(handler, /syncLegacyPelvicSurfaceVisibility\(\)/);
});

test("created-part library refreshes immediately after a save event", () => {
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",refreshComponentLibrary\)/);
});
test("Legacy 1 is hit-tested before the base skin and dragged as one pelvis-attached component", () => {
  assert.match(main, /const editableMeshes=getCurrentEditableMeshes\(\),legacyMeshes=activeSection==="male"&&legacyAnatomyRoot\.visible\?getPartsMeshes\(legacyAnatomyRoot\):\[\]/);
  assert.match(main, /intersectObjects\(\[\.\.\.legacyMeshes,\.\.\.editableMeshes\],false\)/);
  assert.match(main, /const dragObject=legacyTarget\?legacyAnatomyRoot:hit\.object/);
  assert.match(main, /partsDragState\.mesh\.position\.copy\(local\);if\(!partsDragState\.legacyTarget\)syncPartTransformControls\(\)/);
  assert.ok(main.includes('selectMoveButton?.addEventListener("click",()=>setSelectItemMode(!selectItemMode))'));
  assert.match(main, /if\(!object\.isMesh\|\|object\.userData\.explicitSelectionMaterials\)return/);
  assert.doesNotMatch(main, /if\(!object\.isMesh\|\|object\.userData\.explicitSelectionMaterials\|\|object\.userData\.attachedPartOriginalMaterials\)return/);
 assert.match(main, /activeSection==="male"&&legacyAnatomyRoot\.visible\?\[legacyAnatomyRoot\]:\[\]/);
 assert.match(main, /legacyTarget=activeSection==="male"&&legacyAnatomyRoot\.visible\?resolveAttachedPartTarget\(hit\.object,\[legacyAnatomyRoot\]\)/);
 assert.match(main, /if\(legacyTarget\)\{setAttachedPartSelection\(legacyTarget\);applyExplicitSelectionHighlight\(legacyTarget\);setSelectItemMode\(false\)/);
});

test("Model Parts selector preserves original storage indexes for body components, created parts and saved edits", () => {
  const start = main.indexOf("const refreshComponentLibrary=");
  const end = main.indexOf("const encodePaintBytes=", start);
  const refresh = main.slice(start, end);
  for (const source of ["readBodyComponents", "readCreatedParts", "readPartsSaves"]) {
    assert.match(refresh, new RegExp(source + "\\(\\)\\.map\\(\\(record,index\\)=>\\(\\{record,index\\}\\)\\)"));
  }
  assert.match(refresh, /body\.forEach\(\(\{record,index\}\)=>\{/);
  assert.match(refresh, /option\.value="body:"\+index/);
  assert.match(refresh, /created\.forEach\(\(\{record,index\}\)=>\{/);
  assert.match(refresh, /saved\.forEach\(\(\{record,index\}\)=>\{/);
  assert.match(refresh, /o\.value="saved:"\+index/);
});

test("Legacy 1 selection has a projected-bounds fallback when mobile skinned-mesh raycasts miss", () => {
  assert.match(main, /if\(activeSection==="male"&&legacyAnatomyRoot\.visible\)\{/);
  assert.match(main, /if\(event\.clientX>=left&&event\.clientX<=right&&event\.clientY>=top&&event\.clientY<=bottom\|\|Math\.hypot\(event\.clientX-centerX,event\.clientY-centerY\)<=48\)hit=\{object:legacyAnatomyRoot\}/);
  assert.match(main, /function handlePartsPointerDown\(event\)\{\s*if\(selectItemMode\)return;/);
  assert.match(main, /function beginMaleAppearanceDrag\(event\)\{\s*if\(selectItemMode\|\|rotateObjectMode/);
  assert.match(main, /mesh\.localToWorld\(new THREE\.Vector3\(x,y,z\)\)\.project\(camera\)/);
  assert.match(main, /Legacy 1 overlaps the base pelvic skin\. Always give its projected footprint priority/);
  const legacySelectionStart = main.indexOf('if(activeSection==="male"&&legacyAnatomyRoot.visible){');
  const legacySelectionEnd = main.indexOf("\n  if(hit){", legacySelectionStart);
  const legacySelection = main.slice(legacySelectionStart, legacySelectionEnd);
  assert.doesNotMatch(legacySelection, /if\(!hit\)/);
  assert.match(legacySelection, /Always give its projected/);
  assert.match(main, /const localBounds=mesh\.geometry\.boundingBox;[\s\S]*?if\(event\.clientX>=left&&event\.clientX<=right&&event\.clientY>=top&&event\.clientY<=bottom\|\|Math\.hypot\(event\.clientX-centerX,event\.clientY-centerY\)<=48\)hit=\{object:legacyAnatomyRoot\}/);
  assert.match(main, /if\(!hit&&legacyRoot\)\{[\s\S]*?mesh\.localToWorld\(local\.getCenter\(new THREE\.Vector3\(\)\)\)/);
  assert.match(main, /projectedBounds&&event\.clientX>=projectedBounds\.left-14[\s\S]*?dragPoint=ray\.ray\.intersectPlane\(plane,new THREE\.Vector3\(\)\);if\(dragPoint\)hitTarget=legacyRoot/);
});
