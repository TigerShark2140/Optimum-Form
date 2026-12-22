import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Male and Female tabs expose independent model editing and erasing widgets", () => {
  for (const id of ["model-editing-widget", "model-erasing-widget", "model-edit-component", "model-edit-tool", "model-eraser-mode", "model-eraser-activate", "model-eraser-undo", "model-eraser-redo", "model-eraser-reset"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(main, /function getCurrentEditableMeshes\(\)/);
  assert.match(main, /activeSection==="female"\?femalePosingBody:activeSection==="male"\?malePosingBody:null/);
  assert.match(main, /const modelMode=\(activeSection==="male"\|\|activeSection==="female"\)&&activeLayer==="skin"/);
  assert.match(main, /function erasePartsAt\(event\)/);
  assert.match(main, /modelEditTool="erase"/);
  assert.match(main, /model-eraser-activate/);
});

test("female body selector keeps the articulated base and labels static models explicitly", () => {
  assert.match(html, /Base female body · Articulated/);
  assert.match(html, /Free Base Body Female · Non-articulated/);
  assert.match(html, /Realistic Female Body · Non-articulated/);
  assert.match(main, /free_base_body_female_nude\.glb/);
  assert.match(main, /realistic_female_body\.glb/);
  assert.match(main, /articulated:false/);
  assert.match(main, /function syncFemaleBodyVisibility\(\)/);
  assert.match(main, /function syncFemaleRigControls\(\)/);
  assert.match(main, /pubic\|underwear\|panty\|panties\|bra\|lingerie\|clothing\|garment\|shorts\|hair/);
  assert.match(main, /FEMALE SKIN · NON-ARTICULATED MODEL/);
});

test("non-articulated female models are excluded from pose controls", () => {
  assert.match(main, /const disabled=activeSection==="female"&&femaleBodyModelId!=="base-female-v1"/);
  assert.match(main, /control\.disabled=disabled/);
  assert.match(main, /void setFemaleBodyModel\(femaleBodyModelSelect\.value\)/);
});
