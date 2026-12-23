import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Parts & Apparel lazily loads the selected alternate female skin before refreshing its target", () => {
  const start = main.indexOf('partsTargetSelect?.addEventListener("change",async()=>{');
  const end = main.indexOf("\nconst extractSurfaceButton", start);
  assert.ok(start >= 0 && end > start, "Parts & Apparel target listener must be async");
  const listener = main.slice(start, end);
  assert.match(listener, /target==="female-body"&&femaleBodyModelId!=="base-female-v1"&&!femaleStaticModels\.has\(femaleBodyModelId\)/);
  assert.match(listener, /await loadStaticFemaleModel\(femaleBodyModelId\)/);
  assert.ok(listener.indexOf("await loadStaticFemaleModel") < listener.indexOf("refreshPartsEditor()"), "refresh must wait until the selected skin is loaded");
  assert.match(listener, /partsTargetSelect\.value="none"/);
  assert.match(listener, /Could not load the selected female skin/);
});

test("alternate female skins remain individually selectable and independent", () => {
  assert.match(main, /"free-base-female-v1":\{file:"free_base_body_female_nude\.glb"/);
  assert.match(main, /"realistic-female-v1":\{file:"realistic_female_body\.glb"/);
  assert.match(main, /femaleStaticModels\.set\(id,result\)/);
  assert.match(main, /femaleRoot\.add\(root\)/);
});


test("all tabs allow close inspection and keep rotate-view control fixed in the viewport footer", () => {
  assert.match(main, /controls\.minDistance=\.035/);
  assert.match(main, /controls\.minDistance=\.035/);
  assert.match(main, /\$\("#viewport-bottom-controls"\)\?\.append\(eraserRotateToggle\)/);
  assert.match(main, /\$\("#viewport-zoom-in"\)\?\.addEventListener/);
  assert.match(main, /\$\("#viewport-zoom-out"\)\?\.addEventListener/);
  assert.match(html, /id="viewport-bottom-controls"/);
  assert.match(html, /\.viewport-bottom-controls\{position:absolute;left:50%;bottom:10px/);
});
