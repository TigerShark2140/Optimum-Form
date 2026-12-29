import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("blue-highlighted selection can be dragged in every editor workspace", () => {
  assert.match(main, /explicitlySelectedObject=null,explicitlySelectedSection=null,explicitObjectDrag=null/);
  assert.match(main, /if\(!selectItemMode&&!rotateObjectMode&&explicitlySelectedObject&&explicitlySelectedSection===activeSection&&!explicitObjectDrag\)/);
  assert.match(main, /partsPointerRay\(event\)\.intersectObject\(target,true\)\[0\]/);
  assert.match(main, /setPointerCapture\?\.\(event\.pointerId\)/);
  assert.match(main, /ray\.intersectPlane\(drag\.plane,new THREE\.Vector3\(\)\)/);
  assert.match(main, /drag\.parent\.worldToLocal\(world\)/);
  assert.match(main, /drag\.target\.position\.copy\(local\)/);\n  assert.match(main, /section:activeSection,controlsEnabled:controls\.enabled/);\n  assert.match(main, /explicitObjectDrag\.section!==activeSection/);\n  assert.match(main, /workspaceRoot=\(activeSection==="staging"\|\|activeSection==="parts"\)/);
  assert.match(main, /finishExplicitObjectDrag/);
  assert.match(main, /activeSection==="model-creator"\)candidates=Array\.from\(modelCreatorComponentMeshes\.values\(\)\)\.flat\(\)\.filter\(mesh=>mesh\?\.visible\)/);
  assert.match(main, /explicitlySelectedSection=target\?activeSection:null/);
  assert.match(main, /controls\.enabled=restoreControls/);
});

test("universal selected-object dragging is scoped to the tab where selection was made", () => {
  const start = main.indexOf("// A blue-highlighted item is directly draggable in every workspace.");
  const end = main.indexOf('if(!rotateObjectMode&&(activeSection==="male"||activeSection==="female")', start);
  assert.ok(start >= 0 && end > start, "Expected the universal drag handler before tab-specific part dragging");
  const handler = main.slice(start, end);
  assert.match(handler, /explicitlySelectedObject/);
  assert.match(handler, /explicitlySelectedSection===activeSection/);
  assert.match(handler, /target\.parent/);
});
