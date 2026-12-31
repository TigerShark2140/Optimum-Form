import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("saving a newly created part notifies the model component library", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /localStorage\.setItem\(partsCreatedKey,serialized\)/);
  assert.match(save, /window\.dispatchEvent\(new Event\("optimum-created-parts-updated"\)\)/);
});

test("Male model component library includes named saves and created parts for supported targets", () => {
  const start = main.indexOf("const refreshComponentLibrary=");
  const end = main.indexOf("const encodePaintBytes=", start);
  const refresh = main.slice(start, end);
  assert.match(refresh, /readPartsSaves\(\)/);
  assert.match(refresh, /readBodyComponents\(\)/);
  assert.match(refresh, /body\.forEach\(\(\{record,index\}\)=>\{const option=document\.createElement\("option"\);option\.value="body:"\+index/);
  assert.match(refresh, /readCreatedParts\(\)/);
  assert.match(refresh, /record\.name&&\(record\.geometry\?\.positions\?\.length\|\|record\.geometry\?\.packed\?\.positions\?\.length\)/);
  assert.match(refresh, /saved\.forEach\(\(\{record,index\}\)=>\{const o=document\.createElement\("option"\);o\.value="saved:"\+index/);
  assert.match(refresh, /o\.value="created:"\+index/);
});

test("attaching a created part rebuilds its saved geometry under the correct Male target", () => {
  const start = main.indexOf('$("#model-part-attach")?.addEventListener("click"');
  const end = main.indexOf("\n });", start);
  const handler = main.slice(start, end);
  assert.match(handler, /choice\.startsWith\("created:"\)/);
  assert.match(handler, /unpackWeldedGeometry\(record\.geometry\)/);
  assert.match(handler, /new THREE\.BufferGeometry\(\)/);
  assert.match(handler, /externalAnatomyRoot/);
  assert.match(handler, /createdComponentIndex/);
  assert.match(handler, /externalAnatomyAttached=true/);
  assert.match(handler, /syncLegacyPelvicSurfaceVisibility\(\)/);
});

test("created-part library refreshes immediately after a save event", () => {
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",refreshComponentLibrary\)/);
});
