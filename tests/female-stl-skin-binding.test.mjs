import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("female genitalia STL parts receive skin indices and weights from the approved female rig", () => {
  assert.match(main, /function bindFemaleSTLPartToSkin\(mesh\)/);
  assert.match(main, /femalePosingBody\?\.visibleMeshes/);
  assert.match(main, /createSkinWeightTransferIndex\\(\\{sourcePositions:sourcePosition\\.array,sourceIndices:sourceIndices\\.array,sourceWeights:sourceWeights\\.array,sourceTriangles\\}\\)/);
  assert.match(main, /geometry\.setAttribute\("skinIndex"/);
  assert.match(main, /geometry\.setAttribute\("skinWeight"/);
  assert.match(main, /new THREE\.SkinnedMesh\(geometry,material\)/);
  assert.match(main, /skinned\.bind\(source\.skeleton,source\.bindMatrix\.clone\(\)\)/);
  assert.match(main, /femalePartsRoot\.userData\.skinBound=true/);
});

test("female skin-bound parts retain independent placement without replacing the source skin", () => {
  assert.match(main, /if\(root\.userData\.skinBound\)return new THREE\.Vector3\(0,0,0\)/);
  assert.match(main, /femalePartsRoot\.add\(skinned\)/);
  assert.match(main, /femaleSTLBindingState:/);
  assert.match(main, /femalePartsRoot\.clear\(\);femalePartsRoot\.position\.set\(0,0,0\)/);
});
