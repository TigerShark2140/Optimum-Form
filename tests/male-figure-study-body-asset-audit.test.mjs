import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const assetPath = new URL("../optimum-3d-editor/src/male_figure_study__base_mesh.glb", import.meta.url);

function readGlbJson(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const length = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  return JSON.parse(bytes.toString("utf8", 20, 20 + length).trim());
}

test("Male Figure Study is a full-body mesh asset, not an eye-only accessory", async () => {
  const bytes = await readFile(assetPath);
  const glb = readGlbJson(bytes);
  const body = glb.meshes.find(mesh => mesh.name === "body_lambert2_0");
  assert.ok(body, "The asset must contain its principal body mesh.");
  const primitive = body.primitives?.[0];
  assert.ok(primitive, "The body mesh must contain a renderable primitive.");
  const position = glb.accessors[primitive.attributes.POSITION];
  assert.ok(position.count > 15000, "The principal body mesh must contain substantial full-body geometry.");
  assert.ok(position.min[1] < 1 && position.max[1] > 190, "The principal mesh must span nearly the complete body height.");
  assert.ok(position.max[0] - position.min[0] > 170, "The principal mesh must retain full-body width rather than a face-only extent.");
  assert.equal(glb.skins?.length || 0, 0, "The source is unrigged and must use approved male-rig skin-weight binding.");
});

test("Male Figure Study remains registered as an alternate male skin with shared-rig binding", async () => {
  const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
  assert.match(main, /"male-figure-study-v1":\{file:"male_figure_study__base_mesh\.glb",label:"Male Figure Study"\}/);
  assert.match(main, /function bindAlternateMaleSkin\(root,visibleMeshes,modelId\)/);
  assert.match(main, /rigTransfer=await bindAlternateMaleSkin\(root,visibleMeshes,id\)/);
});


test("high-density alternate male models use a lighter cached rig index without reducing target geometry", async () => {
  const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
  assert.match(main, /const targetVertexCount=visibleMeshes\.reduce/);
  assert.match(main, /const indexBudget=targetVertexCount>=100000\?8000:24000/);
  assert.match(main, /transferCache=new Map\(\)/);
  assert.match(main, /maxIndexedSourceVertices:indexBudget/);
  assert.match(main, /transferWeights\.async\(targetPositions,\{chunkSize:1024/);
  assert.match(main, /const targetVertexCount=visibleMeshes\.reduce/);
});


test("compatible native Male weights are remapped to the approved rig before spatial transfer", async () => {
  const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
  assert.match(main, /function retargetNativeMaleSkinToApprovedRig\(meshes,approvedSkeleton\)/);
  assert.match(main, /remapNativeSkinIndices\(\{sourceIndices:index\.array,sourceWeights:weight\.array/);
  assert.match(main, /item\.mesh\.bind\(approvedSkeleton,item\.mesh\.matrixWorld\.clone\(\)\)/);
  assert.match(main, /const nativeRetarget=!nativeRig&&approvedMaleSkeleton\?retargetNativeMaleSkinToApprovedRig/);
  assert.match(main, /sourceRig:"approved-male-native-retarget"/);
  assert.match(main, /transferMode:"native-skin-weights-remapped"/);
});
