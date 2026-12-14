import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("six-layer anatomy preview exposes the requested order, view controls and external male anatomy", async () => {
  const html = await read("../anatomy-lab-v2/index.html");
  const js = await read("../anatomy-lab-v2/src/main.js");
  assert.ok(html.includes('type="importmap"') && html.includes('"three":"../assets/vendor/three/three.module.js"'));
  for (const layer of ["underwear", "skin", "fat", "muscles", "tendons", "skeleton"]) assert.ok(html.includes('data-layer="' + layer + '"'));
  for (const view of ["three", "front", "back", "side"]) assert.ok(html.includes('data-view="' + view + '"'));
  for (const control of ["autoRotate", "resetView", "explode", "allLayers", "toggleTools"]) assert.ok(html.includes('id="' + control + '"'));
  assert.ok(html.includes("1. Underwear") && html.includes("2. Naked skin") && html.includes("3. Fat") && html.includes("4. Muscle") && html.includes("5. Tendon") && html.includes("6. Skeletal"));
  assert.ok(html.includes("layer-always-visible"));
  assert.ok(js.includes("function readLayer"));
  assert.ok(js.includes("function makePartState"));
  assert.ok(js.includes("function makePartMaterial"));
  assert.ok(js.includes("texelFetch(partState"));
  assert.ok(js.includes("Athletic underwear · back"));
  assert.match(js, /outer silhouette itself forms the two curved leg openings/);
  assert.ok(js.includes("quadraticCurveTo(-innerHalf*.60,crotchY,0,crotchY)"));
  assert.ok(js.includes("quadraticCurveTo(innerHalf*.60,crotchY,innerHalf,hemY+bodyHeight*.01)"));
  assert.ok(js.includes("function buildFat"));
  assert.ok(js.includes("new THREE.ExtrudeGeometry"));
  assert.ok(js.includes("visibility={underwear:true,skin:false"));
  assert.ok(js.includes("f={underwear:1,skin:"));
  assert.ok(js.includes("async function buildConnectiveLayer"));
  assert.ok(js.includes("decodeOctNormal"));
  assert.ok(js.includes("referenceLayer.boxes"));
  assert.ok(js.includes("alignmentSamples.length<3"));
  assert.ok(js.includes("alignmentLandmarks"));
  assert.ok(js.includes("02_ligaments.bin"));
  assert.ok(js.includes("function englishStructureName"));
  assert.ok(js.includes("cjkCharacters"));
  assert.ok(js.includes("part?englishStructureName(part)"));
  assert.ok(js.includes("Anatomical structure"));
  assert.ok(js.includes("body-skin.glb"));
  assert.ok(js.includes("body-muscles.glb"));
  assert.ok(js.includes("body-skeleton.glb"));
  assert.ok(js.includes("FMA322817") || js.includes("externalGenitalVisible"));
});

test("five-layer anatomy clearly labels illustrative fat and credits BodyParts3D", async () => {
  const html = await read("../anatomy-lab-v2/index.html");
  const attribution = await read("../anatomy-lab-v2/ATTRIBUTION.md");
  const readme = await read("../anatomy-lab-v2/README.md");
  assert.ok(html.includes("illustrative"));
  assert.ok(html.includes("no internal organs or circulatory systems"));
  assert.ok(attribution.includes("BodyParts3D"));
  assert.ok(attribution.includes("CC BY 4.0"));
  assert.ok(!attribution.includes("CC BY-SA 4.0"));
  assert.ok(readme.includes("6 mm"));
  assert.ok(readme.includes("43 named structures"));
  assert.ok(readme.includes("complete tendon-only inventory"));
  assert.ok(attribution.includes("Human Atlas 3D"));
  assert.ok(attribution.includes("24 of these structures as procedural"));
  assert.ok(readme.includes("female HER model is out of scope"));
});

test("coordinated BodyParts3D assets are pinned, catalogued and structurally checked", async () => {
  const download = await read("../scripts/download-anatomy-assets.sh");
  const builder = await read("../scripts/build-anatomy-catalog.mjs");
  const validator = await read("../scripts/validate-five-layer-anatomy.mjs");
  const validate = await read("../.github/workflows/validate.yml");
  const deploy = await read("../.github/workflows/deploy-pages.yml");
  assert.ok(download.includes("27581152ce55ea8eec81400953961650d62e21b3"));
  assert.ok(download.includes("body-$layer.glb"));
  assert.ok(download.includes("02_ligaments"));
  assert.ok(download.includes("assets/male/$layer.glb"));
  assert.ok(download.includes("build-anatomy-catalog.mjs"));
  assert.ok(builder.includes("CatalogData"));
  assert.ok(validator.includes("FMA322817"));
  assert.ok(validator.includes("FMA22984~neutral"));
  assert.ok(validator.includes("FMA46442"));
  assert.ok(validate.includes("validate-five-layer-anatomy.mjs"));
  assert.ok(deploy.includes("validate-five-layer-anatomy.mjs"));
});
