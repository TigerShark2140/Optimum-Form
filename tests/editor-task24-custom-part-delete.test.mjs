import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("Parts & Apparel includes a dedicated multi-select custom-part deletion widget", () => {
  assert.match(html, /id="parts-delete-widget"/);
  assert.match(html, /id="parts-delete-list"/);
  assert.match(html, /Select custom parts to delete/);
  assert.match(html, /id="parts-delete-selected"/);
  assert.match(html, /Built-in parts and default models are protected/);
});

test("delete library lists created parts, saved body components, and named edits", () => {
  assert.match(main, /readCreatedParts\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"created:"\+index/);
  assert.match(main, /readBodyComponents\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"body:"\+index/);
  assert.match(main, /readPartsSaves\(\)\.forEach\(\(item,index\)=>items\.push\(\{value:"edit:"\+index/);
});

test("bulk deletion requires confirmation and protects loaded scene objects", () => {
  assert.match(main, /window\.confirm\(summary/);
  assert.match(main, /querySelectorAll\("input:checked"\)/);
  assert.match(main, /records\.splice\(index,1\)/);
  assert.match(main, /sort\(\(a,b\)=>b-a\)/);
  assert.match(main, /localStorage\.setItem\(store\.key,JSON\.stringify\(records\)\)/);
  assert.match(main, /Models and parts already loaded in a scene will not be changed/);
  assert.match(main, /previousValues/);
});

test("deleting saved body components also cleans up their IndexedDB payloads", () => {
  assert.match(main, /kind==="body"&&record\.payloadKey/);
  assert.match(main, /for\(const payloadKey of payloadKeys\)/);
  assert.match(main, /deleteBodyComponentPayload\(payloadKey\)/);
});

test("deletion refreshes saved selectors and Staging choices", () => {
  assert.match(main, /populateCreatedParts\(\);populateBodyComponents\(\);populatePartsSaves\(\);refreshViewerPartSelectors\(\)/);
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",stageRefreshParts\)/);
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",stageRefreshChoices\)/);
  assert.match(main, /window\.addEventListener\("optimum-created-parts-updated",refreshCustomDeleteList\)/);
});
