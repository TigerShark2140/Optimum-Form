import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Parts & Apparel lazily loads the selected alternate female skin before refreshing its target", () => {
  const start = main.indexOf("async function activatePartsTarget(target){");
  const end = main.indexOf('\npartsTargetSelect?.addEventListener("change",async()=>{', start);
  assert.ok(start >= 0 && end > start, "Parts & Apparel target activation must be async");
  const listener = main.slice(start, end);
 assert.ok(listener.includes('target==="female-body"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.has(femaleBodyModelId)'));
  assert.match(listener, /await loadStaticFemaleModel\(femaleBodyModelId\)/);
  assert.ok(listener.indexOf("await loadStaticFemaleModel") < listener.lastIndexOf("refreshPartsEditor()"), "the successful target refresh must happen after the selected skin is loaded; error paths may refresh earlier");
  assert.match(listener, /partsTargetSelect\.value="none"/);
  assert.match(listener, /Could not load the selected female skin/);
});

test("alternate female skins remain individually selectable and independent", () => {
  assert.match(main, /"free-base-female-v1":\{file:"free_base_body_female_nude\.glb"/);
  assert.match(main, /"realistic-female-v1":\{file:"realistic_female_body\.glb"/);
  assert.match(main, /femaleStaticModels\.set\(id,result\)/);
  assert.match(main, /femaleRoot\.add\(root\)/);
});


test("all twenty female STL files populate the Female Genitalia selector and can be placed on the Female skin tab", () => {
  const catalog = main.match(/const femaleSTLPartCatalog=\[([\s\S]*?)\n\];/);
  assert.ok(catalog, "female STL catalogue must exist");
  const entries = [...catalog[1].matchAll(/id:"(stl-female-[^"]+)",file:"([^"]+)",label:"([^"]+)",sex:"female",folder:"female-parts"/g)];
  assert.equal(entries.length, 20);
  assert.match(main, /femaleGenitaliaSelect\?\.append\(appearanceOption\)/);
  assert.match(main, /async function selectFemaleAnatomy\(/);
  assert.match(main, /femalePartsRoot\.visible=activeSection==="female"&&activeLayer==="skin"/);
  assert.match(main, /function getPlacementRoot\(\)\{return activeSection==="female"\?femalePartsRoot:activeSection==="male"&&maleSTLRoot\.children\.length\?maleSTLRoot:activeSection==="parts"&&\(partsTargetSelect\?\.value\|\|""\)\.startsWith\("stl-"\)\?partsSTLRoot:externalAnatomyRoot;\}/);
  assert.match(main, /const femaleMode=activeSection==="female"/);
});
