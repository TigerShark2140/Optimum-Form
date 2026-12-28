import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("editor startup loads only the male skeleton; skin and female assets are demand-loaded", () => {
  const maleStart = main.indexOf("async function loadMaleModel()");
  const skinStart = main.indexOf("async function loadMaleSkin()");
  const femaleStart = main.indexOf("async function loadFemaleModel()");
  assert.ok(maleStart >= 0 && skinStart > maleStart && femaleStart > skinStart);
  const maleLoader = main.slice(maleStart, skinStart);
  const skinLoader = main.slice(skinStart, femaleStart);
  assert.doesNotMatch(maleLoader, /malePosingBody=await loadPosingBody/);
  assert.match(skinLoader, /malePosingBody=await loadPosingBody/);
  assert.match(main, /void loadMaleModel\(\);/);
  assert.doesNotMatch(main, /loadBothModels\(\)/);
  assert.match(main, /if\(section==="female"&&!femaleReady&&!modelCreator\)void loadFemaleModel\(\)/);
  assert.match(main, /activeSection==="male"&&activeLayer==="skin"&&maleReady&&!maleSkinReady/);
});

test("alternate Male and Female skin rig transfers expose progress while building and applying weights", () => {
  assert.match(main, /Preparing \"\+\(kind===\"female\"\?\"Female\":\"Male\"\)\+\" model · building rig index…/);
  assert.match(main, /if\(activeSection===kind\)setStatus\(\"Preparing \"\+\(kind===\"female\"\?\"Female\":\"Male\"\)\+\" model · \"\+Math\.round\(progress\*100\)\+\"%\"\)/);
});

test("deferred model loaders are shared while a requested model is still loading", () => {
  assert.match(main, /if\(maleLoadPromise\)return maleLoadPromise/);
  assert.match(main, /if\(maleSkinLoadPromise\)return maleSkinLoadPromise/);
  assert.match(main, /if\(femaleLoadPromise\)return femaleLoadPromise/);
});

test("Parts & Apparel and Staging request the required skin before using a model", () => {
  assert.match(main, /target==="male-body"&&!maleSkinReady/);
  assert.match(main, /target==="female-body"&&!femaleReady/);
  assert.match(main, /if\(sex==="male"&&!maleSkinReady&&!await loadMaleSkin\(\)\)/);
});
