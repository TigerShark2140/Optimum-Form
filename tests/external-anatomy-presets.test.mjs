import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const editorRoot = new URL("../optimum-3d-editor/", import.meta.url);
const moduleSource = readFileSync(new URL("src/external-anatomy.js", editorRoot), "utf8");
const editorHtml = readFileSync(new URL("index.html", editorRoot), "utf8");
const editorMain = readFileSync(new URL("src/main.js", editorRoot), "utf8");

test("external anatomy offers six interchangeable resting and erect size presets", () => {
  const ids = [...moduleSource.matchAll(/^  "(rest|erect)-(small|medium|large)":/gm)].map(match => match[0]);
  assert.equal(ids.length, 6);
  for (const state of ["rest", "erect"]) {
    for (const size of ["small", "medium", "large"]) {
      assert.ok(moduleSource.includes(`"${state}-${size}"`));
      assert.ok(editorHtml.includes(`value="${state}-${size}"`));
    }
  }
});

test("each preset is a single replaceable assembly with both testes and a shared pelvic socket", () => {
  assert.match(moduleSource, /assembly\.name="Penis and paired testes/);
  assert.match(moduleSource, /contains:\["shaft","glans","scrotal-envelope","left-testis","right-testis"\]/);
  assert.match(moduleSource, /attachmentSocket:\{name:"male-pelvic-external-anatomy"/);
  assert.match(moduleSource, /interchangeable:true/);
});

test("Parts & Apparel provides selection, removal and restoration controls", () => {
  assert.match(editorHtml, /id="external-anatomy-preset"/);
  assert.match(editorHtml, /id="external-anatomy-remove"/);
  assert.match(editorHtml, /id="external-anatomy-restore"/);
  assert.match(editorMain, /buildExternalAnatomy\(THREE,externalAnatomyRoot,preset\)/);
  assert.match(editorMain, /externalAnatomyRoot\.visible=parts/);
});
