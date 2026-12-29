import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("saved genitalia components are moved out of the Male sidebar and into Model Part Selector", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.doesNotMatch(html, /data-widget-id="parts-library"/);
  assert.match(html, /<section class="viewer-part-selector" id="viewer-part-selector"/);
  assert.match(html, /<label>Genitalia<select id="viewer-part-genitalia"/);
  assert.match(html, /<div hidden aria-hidden="true"><select id="model-part-library"/);
  assert.match(main, /function appendSavedGenitaliaOptions\(select,sex\)/);
  const helper = main.slice(main.indexOf("function appendSavedGenitaliaOptions"), main.indexOf("function refreshViewerPartSelectors"));
  for (const store of ["readBodyComponents()", "readCreatedParts()", "readPartsSaves()"]) assert.ok(helper.includes(store));
  assert.match(helper, /record\.category==="genitalia"\|\|target==="legacy-1"\|\|target==="external"/);
  assert.match(helper, /group\.label="Saved genitalia components"/);
  assert.ok(main.includes("if(kind===\"genitalia\"&&/^(body|created|saved):[0-9]+$/.test(select.value))"));
  assert.match(main, /\$\("#model-part-attach"\)\?\.click\(\)/);
});

test("choosing Legacy 1 from the model selector selects the whole pelvic attachment for dragging", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf('if(preset==="legacy-1"){');
  const end = main.indexOf("\n }", start);
  const handler = main.slice(start, end);
  assert.match(handler, /legacyAnatomyRoot\.visible=legacyReady/);
  assert.match(handler, /syncLegacyAttachmentParent\(\)/);
  assert.match(handler, /attachedPartMeshes\.male=attachedPartMeshes\.male\.filter\(item=>item!==legacyAnatomyRoot\)/);
  assert.match(handler, /attachedPartMeshes\.male\.push\(legacyAnatomyRoot\)/);
  assert.match(handler, /setAttachedPartSelection\(legacyAnatomyRoot\)/);
  assert.match(main, /sourceReady:legacyAnatomyRoot\.userData\?\.legacyId===1&&legacyAnatomyRoot\.userData\?\.skinnedMeshCount>0/);
  assert.match(main, /if\(externalAnatomySelect\.value==="legacy-1"&&activeSection==="male"&&activeLayer==="skin"\)selectExternalAnatomy\(\)/);
  assert.match(main, /if\(activeSection==="male"&&activeLayer==="skin"&&externalAnatomySelect\.value==="legacy-1"&&legacyAnatomyRoot\.children\.length\)selectExternalAnatomy\(\)/);
  assert.match(main, /const dragObject=legacyTarget\?legacyAnatomyRoot:hit\.object/);
  assert.match(main, /partsDragState\.mesh\.position\.copy\(local\)/);
});
