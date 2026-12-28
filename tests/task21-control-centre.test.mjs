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
  assert.match(main, /if\(activeSection!=="parts"\)\$\("#parts-tab"\)\?\.click\(\)/);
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

test("removed model appearance widgets do not leave orphaned anatomy colour controls", () => {
  for (const kind of ["nippleColor", "penisHeadColor", "vaginalSlitColor"]) {
    assert.doesNotMatch(html, new RegExp('data-appearance-detail-kind="' + kind + '"'));
  }
  assert.match(html, /data-appearance-color="male"/);
  assert.match(html, /data-appearance-color="female"/);
});


test("Genital Accents label covers both male and female accent colour controls", () => {
  assert.doesNotMatch(html, /Genital accents/);
  assert.match(html, /<label class="note">Genital accents<\/label><input type="color" value="#9b5e5b" data-appearance-detail-kind="vaginalSlitColor" data-appearance-sex="female">/);
  assert.doesNotMatch(html, /data-appearance-detail-kind="penisHeadColor"/);
  assert.doesNotMatch(html, /data-appearance-detail-kind="vaginalSlitColor"/);
});


test("Parts colour and appearance groups follow an explicitly selected male or female body target", async () => {
  assert.match(colours, /target==="female-body"\?"female":target==="male-body"\?"male"/);
  assert.match(appearance, /target==="female-body"\?"female":target==="male-body"\?"male"/);
});

test("removed model-tab nipple controls do not leave orphaned Colour Match buttons",()=>{
 assert.doesNotMatch(html,/data-appearance-detail-kind="nippleColor"/);
 assert.doesNotMatch(html,/Colour Match/);
 assert.match(html,/data-appearance-color="male"/);
 assert.match(html,/data-appearance-color="female"/);










});
