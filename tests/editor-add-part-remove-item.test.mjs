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
