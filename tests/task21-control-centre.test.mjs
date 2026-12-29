import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const colours = await readFile(new URL("../optimum-3d-editor/src/control-centre-colours.js", import.meta.url), "utf8");
const appearance = await readFile(new URL("../optimum-3d-editor/src/appearance-options.js", import.meta.url), "utf8");

test("shared Control Centre exposes weld and extract actions on every editor tab", () => {
  assert.match(html, /id="control-centre"/);
  assert.match(html, /id="control-weld-mesh"/);
  assert.match(html, /id="control-extract-surface"/);
  assert.match(main, /\$\("#control-weld-mesh"\)\?\.addEventListener/);
  assert.match(main, /\$\("#control-extract-surface"\)\?\.addEventListener/);
  assert.match(main, /if\(sourceSection!=="parts"\)\$\("#parts-tab"\)\?\.click\(\)/);
  assert.match(main, /partsToolSelect\.value="extract"/);
});

test("existing live colour inputs are centralized without merging model and parts settings", () => {
  assert.match(html, /id="control-centre-colours"/);
  assert.match(colours, /input\[data-appearance-detail-kind\]\[data-appearance-sex\]/);
  assert.match(colours, /input\[data-appearance-color\]/);
  assert.match(colours, /group\.dataset\.appearanceHost=host/);
  assert.match(colours, /group\.dataset\.appearancePanel=sex/);
  assert.match(colours, /group\.hidden=group\.dataset\.appearanceHost/);
  assert.match(colours, /item\.append\(control\)/);
  assert.match(colours, /label\.htmlFor=control\.id/);
  assert.match(colours, /control\.id="control-centre-colour-/);
  assert.match(html, /\.control-centre-colour-group\[hidden\]/);
});

test("anatomy colour controls remain available only in Parts & Apparel", () => {
  const start = html.indexOf('id="apparel-panel"');
  const end = html.indexOf("</aside>", start);
  const apparel = html.slice(start, end);
  for (const kind of ["nippleColor", "penisHeadColor", "vaginalSlitColor"]) assert.match(apparel, new RegExp('data-appearance-detail-kind="' + kind + '"'));
  assert.doesNotMatch(html, /data-widget-id="appearance-male-model"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-female-model"/);
  assert.match(apparel, /data-appearance-color="male"/);
  assert.match(apparel, /data-appearance-color="female"/);
});


test("genital accent labels and controls remain in Parts & Apparel only", () => {
  const start = html.indexOf('id="apparel-panel"');
  const end = html.indexOf("</aside>", start);
  const apparel = html.slice(start, end);
  assert.match(apparel, /Genital accents · when Legacy 1 is selected/);
  assert.match(apparel, /Genital accents/);
  assert.match(apparel, /data-appearance-detail-kind="penisHeadColor"/);
  assert.match(apparel, /data-appearance-detail-kind="vaginalSlitColor"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-male-model"/);
  assert.doesNotMatch(html, /data-widget-id="appearance-female-model"/);
});


test("Parts colour and appearance groups follow an explicitly selected male or female body target", async () => {
  assert.match(colours, /target==="female-body"\?"female":target==="male-body"\?"male"/);
  assert.match(appearance, /target==="female-body"\?"female":target==="male-body"\?"male"/);
});

test("nipple Colour Match buttons are generated for the Parts-only colour inputs",()=>{
 assert.match(html,/data-appearance-detail-kind="nippleColor" data-appearance-sex="male"/);
 assert.match(html,/data-appearance-detail-kind="nippleColor" data-appearance-sex="female"/);
 assert.match(colours,/matchButton\.textContent="Colour Match"/);
 assert.match(colours,/new window\.EyeDropper\(\)\.open\(\)/);
 assert.match(html,/data-appearance-color="male"/);
 assert.match(html,/data-appearance-color="female"/);










});
