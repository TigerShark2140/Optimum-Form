import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("five-layer anatomy preview exposes all five independent layer switches and view controls", async () => {
  const html = await read("../anatomy-lab-v2/index.html");
  const js = await read("../anatomy-lab-v2/src/main.js");
  assert.ok(html.includes('type="importmap"') && html.includes('"three":"../assets/vendor/three/three.module.js"'), "Three.js import map is required for the vendored loader and controls.");
  for (const layer of ["skin", "fat", "muscles", "tendons", "skeleton"]) {
    assert.ok(html.includes('data-layer="' + layer + '"'), "Missing layer switch: " + layer);
  }
  for (const view of ["three", "front", "back", "side"]) assert.ok(html.includes('data-view="' + view + '"'));
  for (const control of ["autoRotate", "resetView", "explode", "allLayers"]) assert.ok(html.includes('id="' + control + '"'));
  assert.ok(js.includes("OrbitControls"));
  assert.ok(js.includes("splitTendons"));
  assert.ok(js.includes("function explode"));
  assert.ok(js.includes("function indexedView"), "Tendon splitting should share geometry attributes to limit mobile memory use");
  assert.ok(js.includes("const transformed=new Set()"), "Shared geometry positions should only be aligned once");
  assert.ok(js.includes("new URL('../../assets/anatomy/ecorche-male.meshopt.glb'"));
  assert.ok(js.includes("new URL('../../assets/anatomy/anatomy-male.glb'"));
});

test("five-layer anatomy identifies illustrative fat and documents source licences", async () => {
  const html = await read("../anatomy-lab-v2/index.html");
  const attribution = await read("../anatomy-lab-v2/ATTRIBUTION.md");
  const readme = await read("../anatomy-lab-v2/README.md");
  assert.ok(html.includes("illustrative shell"));
  assert.ok(html.includes("No organs or circulatory systems"));
  assert.ok(attribution.includes("CC BY 4.0"));
  assert.ok(attribution.includes("CC BY-SA 4.0"));
  assert.ok(readme.includes("6 mm"));
  assert.ok(readme.includes("female HER model is out of scope"));
});

test("five-layer anatomy assets are downloaded from a pinned source and structurally checked", async () => {
  const download = await read("../scripts/download-anatomy-assets.sh");
  const validator = await read("../scripts/validate-five-layer-anatomy.mjs");
  const validate = await read("../.github/workflows/validate.yml");
  const deploy = await read("../.github/workflows/deploy-pages.yml");
  assert.ok(download.includes("320805e06aee51e2e6f6b22533eb2a59d43f2d4d"));
  assert.ok(download.includes("ecorche-male.meshopt.glb"));
  assert.ok(validator.includes("EXT_meshopt_compression"));
  assert.ok(validator.includes("COLOR_0"));
  assert.ok(validate.includes("validate-five-layer-anatomy.mjs"));
  assert.ok(deploy.includes("validate-five-layer-anatomy.mjs"));
});
