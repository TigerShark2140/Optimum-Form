import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(path.join(root, name), "utf8");

test("the anatomy atlas is reachable from Home and Rehabilitation Centre", async () => {
  const html = await read("index.html");
  const app = await read("src/app.js");
  assert.match(html, /data-go="anatomy-atlas"/);
  assert.match(html, /data-template="anatomy-atlas"/);
  assert.match(html, /src="\.\/anatomy-lab-v2\/index\.html"/);
  assert.match(app, /"anatomy-atlas"/);
  assert.match(app, /Anatomy Centre/);
  assert.match(app, /renderAnatomyCentre/);
});

test("the atlas opens with the body surface and reproductive layer enabled", async () => {
  const ui = await read("anatomy-lab/src/ui.js");
  assert.match(ui, /this\.sysOn\[s\] = s === 'integument' \|\| s === 'reproductive'/);
  assert.match(ui, /name === 'surface'.*s === 'integument' \|\| s === 'reproductive'/);
  assert.match(ui, /name === 'muscles'.*s === 'muscles'/);
  assert.match(ui, /name === 'skeleton'.*s === 'skeleton' \|\| s === 'ligaments'/);
  assert.match(ui, /name === 'organs'.*ORGAN_SYSTEMS\.includes\(s\)/);
});

test("the anatomy model source is pinned and its chunk inventory is validated", async () => {
  const script = await read("scripts/download-anatomy-assets.sh");
  const inventory = await read("anatomy-lab/ANATOMY-INVENTORY.md");
  assert.match(script, /ac98eee25c9aa04eaebefe737aa7ed72be5c5275/);
  assert.match(script, /manifest\.pieces\?\.length !== 2298/);
  assert.match(script, /manifest\.chunks\?\.length !== 15/);
  assert.match(inventory, /Scrotum \(schematic\/procedural\)/);
  assert.match(inventory, /Clitoris \(schematic\/procedural\)/);
  assert.match(inventory, /Skin of Vulva Region/);
});

test("the model's schematic anatomy limitations and data licence are documented", async () => {
  const page = await read("anatomy-lab/README.md");
  const attribution = await read("anatomy-lab/ATTRIBUTION.md");
  const license = await read("anatomy-lab/DATA-LICENSE.txt");
  assert.match(page, /schematic/);
  assert.match(page, /not a single unmodified female scan/);
  assert.match(attribution, /CC BY 4\.0/);
  assert.match(license, /Creative\s+Commons Attribution 4\.0/);
});

test("the embedded atlas is part of the offline shell and deploy artifact", async () => {
  const html = await read("index.html");
  const sw = await read("service-worker.js");
  const atlas = await read("anatomy-lab/src/engine/atlas.js");
  const script = await read("scripts/download-anatomy-assets.sh");
  const deploy = await read(".github/workflows/deploy-pages.yml");
  const validate = await read(".github/workflows/validate.yml");
  assert.match(sw, /optimum-form-shell-v253/);
  assert.match(html, /anatomy-atlas\.css\?v=5/);
  assert.match(sw, /anatomy-atlas\.css\?v=5/);
  assert.match(sw, /assets\/anatomy-atlas\/data\/02_ligaments\.bin/);
  assert.match(sw, /assets\/anatomy-atlas\/data\/manifest\.json/);
  assert.match(atlas, /ATLAS_UPSTREAM_BASE/);
  assert.match(atlas, /vendor\/meshoptimizer\/meshopt_decoder\.mjs/);
  assert.match(script, /meshoptimizer@1\.2\.0\/meshopt_decoder\.mjs/);
  assert.match(script, /Built from meshoptimizer 1\.2/);
  assert.match(atlas, /cache: 'no-store'/);
  assert.match(atlas, /expectedBytes !== null && bytes.byteLength !== expectedBytes/);
  assert.match(atlas, /16 \+ vLen \+ iLen !== buf.byteLength/);
  assert.match(atlas, /fetchAtlasAsset\(manifestUrl, 'manifest.json'\)/);
  assert.match(atlas, /fetchAtlasAsset\(chunkUrl, c\.name \+ '\.bin', c\.bytes\)/);
  assert.match(atlas, /cache\.put\(new Request\(localUrl\), verified\.clone\(\)\)/);
  assert.match(sw, /\.\/anatomy-lab\/index\.html/);
  assert.match(sw, /\.\/anatomy-lab-v2\/index\.html/);
  assert.match(deploy, /anatomy-lab-v2/);
  assert.match(sw, /\.\/anatomy-lab\/src\/engine\/atlas\.js/);
  assert.match(sw, /\.\/assets\/vendor\/meshoptimizer\/meshopt_decoder\.mjs/);
  assert.match(deploy, /cp -R assets src styles anatomy-lab anatomy-lab-v2 dist\//);
  assert.match(validate, /find src anatomy-lab\/src/);
  assert.match(validate, /assets\/anatomy-atlas\/data\/manifest\.json/);
});
