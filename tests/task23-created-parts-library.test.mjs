import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("saving a newly created part notifies the model component library", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /localStorage\\.setItem\\(partsCreatedKey,serialized\\)/);
  assert.match(save, /window\\.dispatchEvent\\(new Event\\("optimum-created-parts-updated"\\)\\)/);
});

test("Male model component library includes named saves and created parts for supported targets", () => {
  const start = main.indexOf("const refreshComponentLibrary=");
  const end = main.indexOf("const encodePaintBytes=", start);
  const refresh = main.slice(start, end);
  assert.match(refresh, /readPartsSaves\\(\\)/);
  assert.match(refresh, /readCreatedParts\\(\\)/);
  assert.match(refresh, /record\\.name&&record\\.geometry\\?\\.positions\\?\\.length&&record\\.target/);
  assert.match(refresh, /o\\.value="saved:"\\+i/);
  assert.match(refresh, /o\\.value="created:"\\+index/);
});

test("attaching a created part rebuilds its saved geometry under the correct Male target", () => {
  const start = main.indexOf('$("#model-part-attach")?.addEventListener("click"');
  const end = main.indexOf("\\n });", start);
  const handler = main.slice(start, end);
  assert.match(handler, /choice\\.startsWith\\("created:"\\)/);
  assert.match(handler, /record\\.geometry\\.positions/);
  assert.match(handler, /new THREE\\.BufferGeometry\\(\\)/);
  assert.match(handler, /record\\.target==="legacy-1"\\?legacyAnatomyRoot:externalAnatomyRoot/);
  assert.match(handler, /createdComponentIndex/);
  assert.match(handler, /externalAnatomyAttached=true/);
  assert.match(handler, /syncLegacyPelvicSurfaceVisibility\\(\\)/);
});

test("created-part library refreshes immediately after a save event", () => {
  assert.match(main, /window\\.addEventListener\\("optimum-created-parts-updated",refreshComponentLibrary\\)/);
});
test("Legacy 1 is hit-tested before the base skin and dragged as one pelvis-attached component", () => {
  assert.match(main, /const editableMeshes=getCurrentEditableMeshes\\(\\),legacyMeshes=activeSection==="male"&&legacyAnatomyRoot\\.visible\\?getPartsMeshes\\(legacyAnatomyRoot\\):\\[\\]/);
  assert.match(main, /intersectObjects\\(\\[\\.\\.\\.legacyMeshes,\\.\\.\\.editableMeshes\\],false\\)/);
  assert.match(main, /const dragObject=legacyTarget\\?legacyAnatomyRoot:hit\\.object/);
  assert.match(main, /partsDragState\\.mesh\\.position\\.copy\\(local\\);if\\(!partsDragState\\.legacyTarget\\)syncPartTransformControls\\(\\)/);
  assert.match(main, /selectMoveButton\\?\\.addEventListener\\("click",\\(\\)=>setControlCentreTool\\(/);
});
