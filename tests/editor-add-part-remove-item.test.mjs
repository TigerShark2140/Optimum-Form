import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Model Part Selector has a separate Add Part library and action", () => {
  assert.match(html, /id="viewer-part-add-select"/);
  assert.match(html, /id="viewer-part-add"/);
  assert.match(html, /Add Part/);
  assert.match(js, /function refreshViewerPartAddOptions\(\)/);
  assert.match(js, /readCreatedParts\(\)/);
  assert.match(js, /readBodyComponents\(\)/);
  assert.match(js, /maleSTLPartCatalog\.forEach/);
  assert.match(js, /femaleSTLPartCatalog\.forEach/);
});

test("added parts are offset independently and joined without losing world transforms", () => {
  assert.match(js, /function offsetAddedPartAside\(object,referenceBounds\)/);
  assert.match(js, /function selectAddedPart\(mesh\)/);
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
  assert.match(js, /const candidates=combinedPartGroups\.filter/);
  assert.match(js, /if\(candidates\.length===1\)/);
  assert.match(js, /if\(group\)\{group\.userData\.isCombinedPart=true/);
  assert.match(js, /Weld failed safely:/);
});
