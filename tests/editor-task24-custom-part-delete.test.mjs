import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Parts & Apparel includes a dedicated custom-part deletion widget", () => {
  assert.match(html, /id="parts-delete-widget"/);
  assert.match(html, /id="parts-delete-list"/);\n  assert.match(html, /Select custom parts to delete/);
  assert.match(html, /id="parts-delete-selected"/);
  assert.match(html, /Built-in parts and default models are protected/);
});

test("delete library lists created parts, saved body components, and named edits", () => {
  assert.match(main, /readCreatedParts\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"created:"\+index/);
  assert.match(main, /readBodyComponents\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"body:"\+index/);
  assert.match(main, /readPartsSaves\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"edit:"\+index/);
});

test("deletion requires confirmation and only removes the selected custom-library record", () => {
  assert.match(main, /window\.confirm\("Delete/);
  assert.match(main, /records\.splice\(index,1\)/);
  assert.match(main, /localStorage\.setItem\(store\.key,JSON\.stringify\(records\)\)/);
  assert.match(main, /Models and parts already loaded in a scene will not be changed/);\n  assert.match(main, /localStorage\\.setItem\\(store\\.key,JSON\\.stringify\\(records\\)\\)/);
});

test("deleting a saved body component also cleans up its IndexedDB payload", () => {
  assert.match(main, /kind==="body"&&record\.payloadKey/);
  assert.match(main, /deleteBodyComponentPayload\(record\.payloadKey\)/);
});

test("deletion refreshes the saved-part selectors and Staging choices", () => {
  assert.match(main, /populateCreatedParts\(\);populateBodyComponents\(\);populatePartsSaves\(\);refreshViewerPartSelectors\(\)/);\n  assert.doesNotMatch(main, /refreshComponentLibrary\(\)/);\n  assert.doesNotMatch(main, /stageRefreshChoices\(\);\\s*\\n\\s*if\\(customDeleteStatus/);\n  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",stageRefreshParts\)/);\n  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",stageRefreshChoices\)/);
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",refreshCustomDeleteList\)/);
});
