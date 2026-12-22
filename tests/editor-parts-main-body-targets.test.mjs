import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Parts & Apparel can target existing male and female body models without replacing them", () => {
  assert.match(html, /option value="male-body">Male body · skin components/);
  assert.match(html, /option value="female-body">Female body · skin components/);
  assert.match(html, /option value="erase">Remove surface triangles/);
  assert.match(html, /id="parts-assembly-tools"/);
  assert.match(main, /function isMainBodyPartsTarget\(\)/);
  assert.match(main, /partsTargetSelect\.value==="male-body"\)return malePosingBody\?\.scene/);
  assert.match(main, /partsTargetSelect\.value==="female-body"/);
});

test("main body targets in Parts & Apparel use protected editable copies", () => {
  assert.match(main, /if\(activeSection==="parts"\)\{\s*const meshes=getPartsMeshes\(\);\s*return isMainBodyPartsTarget\(\)\?meshes\.map\(makeIndependentEditableCopy\):meshes;/);
  assert.match(main, /source\.userData\.modelEditSourceHidden=true/);
  assert.match(main, /source\.visible=false/);
  assert.match(main, /copy\.geometry=source\.geometry\.clone\(\)/);
});

test("Parts & Apparel visibility isolates the selected body and preserves its rig scene", () => {
  assert.match(main, /malePosingBody\?\.scene\)malePosingBody\.scene\.visible=maleBody/);
  assert.match(main, /femalePosingBody\?\.scene\)femalePosingBody\.scene\.visible=femaleBody&&femaleBodyModelId==="base-female-v1"/);
  assert.match(main, /for\(const \[id,model\] of femaleStaticModels\)model\.scene\.visible=femaleBody&&id===femaleBodyModelId/);
  assert.match(main, /object\.visible=\(maleBody&&isPosingBody&&!object\.userData\?\.modelEditSourceHidden\)\|\|\(isLegacy&&legacySelected/);
  assert.match(main, /assemblyTools\.hidden=bodyTarget/);
});

test("body target selection refreshes the isolated Parts editor without changing Male-tab anatomy selection", () => {
  assert.match(main, /partsTargetSelect\?\.addEventListener\("change",\(\)=>\{/);
  assert.match(main, /target==="male-body"\|\|target==="female-body"/);
  assert.match(main, /refreshPartsEditor\(\);syncPartsEmptyState\(\);/);
});
