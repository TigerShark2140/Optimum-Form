import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Legacy 1 is retired from editor selectors and model notes", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  assert.doesNotMatch(html, /value="legacy-1"|Legacy 1/i);
  assert.match(html, /id="parts-target"/);
  assert.match(html, /value="male-body"/);
  assert.match(html, /value="female-body"/);
  assert.match(html, /value="external"/);
});

test("standard male skin excludes the retired Legacy 1 source regions", async () => {
  const skin = await read("../optimum-3d-editor/src/male-skin.js");
  assert.match(skin, /const sensitive=new Set\(\["FMA322817","FMA18247"\]\)/);
  assert.equal((skin.match(/if\(sensitive\.has\(partId\)\)/g)||[]).length,2);
  assert.doesNotMatch(skin, /buildLegacyAverage|legacyGlansSplit|legacy-1-shaft|legacy-1-glans/i);
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /legacyAverageSource=\{loaded:false,retired:true\}/);
  assert.doesNotMatch(main, /const legacySectionKeys=\["legacy-1-shaft","legacy-1-glans"\]/);
});

test("saved genitalia components remain available through Model Part Selector", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /function appendSavedGenitaliaOptions\(select,sex\)/);
  assert.match(main, /readCreatedParts\(\)/);
  assert.match(main, /readPartsSaves\(\)/);
  assert.match(main, /function resolveCategoryAnchorBone\(root,category,preferredBoneName=/);
  assert.match(main, /genitalia:\["pelvis","root","hips","hip"\]/);
});
