import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("assembly duplicates are independent and retain their own editable geometry", () => {
  const duplicate = main.slice(main.indexOf("function duplicateSelectedPart()"), main.indexOf("function connectSelectedParts()"));
  assert.match(duplicate, /source\.geometry\.clone\(\)/);
  assert.match(duplicate, /source\.material\.map\(m=>m\.clone\(\)\)/);
  assert.match(duplicate, /isIndependentDuplicate:true/);
  assert.match(duplicate, /root\.add\(clone\)/);
});

test("assembly weld is required before a named part can be saved", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /if\(!group\.userData\.meshUnionComplete\)/);
  assert.match(save, /if\(!name\)/);
  assert.match(save, /isWeldedPart/);
  assert.match(save, /partsCreatedKey/);
  assert.match(save, /localStorage\.setItem\(partsCreatedKey,serialized\)/);
  assert.match(save, /3500000/);
});

test("saved welded parts preserve category, target and triangle geometry", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /category,sex,target,geometry:\{positions:Array\.from\(position\.array\)\}/);
  assert.match(save, /p\.target===partsTargetSelect\.value/);
  assert.match(save, /triangleCount:position\.count\/3/);
  assert.match(save, /sourceCount:group\.userData\.weldedSourceCount/);
});

test("saved welded parts preserve transforms and can be aligned across Male and Female body targets", () => {
  const load = main.slice(main.indexOf("function loadCreatedPart()"), main.indexOf("function selectPartsMesh("));
  assert.match(load, /sameTarget=record\.target===target/);
  assert.match(load, /crossBodyTarget=\["male-body","female-body"\]\.includes\(record\.target\)&&\["male-body","female-body"\]\.includes\(target\)/);
  assert.match(load, /if\(!sameTarget&&!crossBodyTarget\)/);
  assert.match(load, /sourceBoundsValid=record\.sourceBounds&&Array\.isArray\(record\.sourceBounds\.min\)&&Array\.isArray\(record\.sourceBounds\.max\)/);
  assert.match(load, /if\(crossBodyTarget&&!sameTarget&&\(!sourceBoundsValid\|\|record\.version<5\)\)/);
  assert.match(load, /if\(crossBodyTarget&&!sameTarget&&targetBounds\.isEmpty\(\)\)/);
  assert.match(load, /new THREE\.Float32BufferAttribute\(record\.geometry\.positions,3\)/);
  assert.match(load, /isWeldedPart:true,isIndependentDuplicate:true/);
  assert.match(load, /group\.userData\.meshUnionComplete=true/);
  assert.match(load, /combinedPartGroups\.push\(group\)/);
});

test("same-named saved parts remain independent across male and female targets", () => {
  const save = main.slice(main.indexOf("function saveCombinedPart()"), main.indexOf("function loadCreatedPart()"));
  assert.match(save, /p\.name\.toLowerCase\(\)===name\.toLowerCase\(\)[\s\S]*?\(p\.category\|\|"body-parts"\)===category[\s\S]*?p\.target===partsTargetSelect\.value/);
});
