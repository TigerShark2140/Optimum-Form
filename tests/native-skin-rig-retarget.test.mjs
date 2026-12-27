import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildNativeSkinBoneIndexMap, remapNativeSkinIndices } from "../optimum-3d-editor/src/native-skin-rig-retarget.js";

test("maps exporter-suffixed native bones to their approved rig equivalents", () => {
  const plan = buildNativeSkinBoneIndexMap(
    ["root_02", "spine05_03", "breast.L_07", "finger1-1.L_017"],
    ["root", "spine05", "breast.L", "finger1-1.L"],
    [0, 1, 2, 3]
  );
  assert.equal(plan.compatible, true);
  assert.deepEqual(plan.sourceToTarget, { 0: 0, 1: 1, 2: 2, 3: 3 });
});

test("rejects native rigs with missing or ambiguous approved bones", () => {
  const missing = buildNativeSkinBoneIndexMap(["root_02", "tail_04"], ["root"], [0, 1]);
  assert.equal(missing.compatible, false);
  assert.equal(missing.unsupported[0].reason, "target rig has no matching bone");
  const ambiguous = buildNativeSkinBoneIndexMap(["root_02"], ["root", "root_03"], [0]);
  assert.equal(ambiguous.compatible, false);
  assert.equal(ambiguous.unsupported[0].reason, "target rig has duplicate normalized bone names");
});

test("remaps only weighted indices and preserves zero-weight slots as root", () => {
  const result = remapNativeSkinIndices({
    sourceIndices: new Uint16Array([0, 1, 2, 3, 3, 2, 1, 0]),
    sourceWeights: new Float32Array([1, 0, 0, 0, 0.25, 0.75, 0, 0]),
    sourceBoneNames: ["root_02", "spine05_03", "breast.L_07", "finger1-1.L_017"],
    targetBoneNames: ["root", "spine05", "breast.L", "finger1-1.L"],
    vertexCount: 2
  });
  assert.equal(result.compatible, true);
  assert.deepEqual([...result.skinIndex], [0, 0, 0, 0, 3, 2, 0, 0]);
  assert.equal(result.mappedBoneCount, 3);
});

function parseGlb(buffer) {
  assert.equal(buffer.toString("ascii", 0, 4), "glTF");
  let offset = 12, json = null, binary = null;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset), type = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (type === 0x4e4f534a) json = JSON.parse(buffer.toString("utf8", offset, offset + length).trim());
    else if (type === 0x004e4942) binary = { offset, length };
    offset += length;
  }
  if (!json || !binary) throw new Error("GLB must contain JSON and binary chunks.");
  return { json, binary };
}

test("Male by William native body weights map completely onto the approved master rig", async () => {
  const source = parseGlb(await readFile(new URL("../optimum-3d-editor/src/male_by_william.glb", import.meta.url)));
  const master = parseGlb(await readFile(new URL("../optimum-3d-editor/src/male-base-mesh-base_male.glb", import.meta.url)));
  const sourceNames = source.json.skins[0].joints.map(index => source.json.nodes[index]?.name || "");
  const targetNames = master.json.skins[0].joints.map(index => master.json.nodes[index]?.name || "");
  const body = source.json.meshes.find(mesh => mesh.name.includes("Male_muscle_13290"));
  assert.ok(body, "Male by William full-body skin mesh must exist.");
  const primitive = body.primitives[0], accessors = source.json.accessors, views = source.json.bufferViews;
  const jointAccessor = accessors[primitive.attributes.JOINTS_0], weightAccessor = accessors[primitive.attributes.WEIGHTS_0];
  const jointView = views[jointAccessor.bufferView], weightView = views[weightAccessor.bufferView];
  const jointBase = source.binary.offset + (jointView.byteOffset || 0) + (jointAccessor.byteOffset || 0);
  const weightBase = source.binary.offset + (weightView.byteOffset || 0) + (weightAccessor.byteOffset || 0);
  const jointStride = jointView.byteStride || 8, weightStride = weightView.byteStride || 16;
  const bytes = await readFile(new URL("../optimum-3d-editor/src/male_by_william.glb", import.meta.url));
  const used = new Set(); let minWeightSum = Infinity, maxWeightSum = -Infinity;
  for (let vertex = 0; vertex < jointAccessor.count; vertex++) {
    let sum = 0;
    for (let slot = 0; slot < 4; slot++) {
      const weight = bytes.readFloatLE(weightBase + vertex * weightStride + slot * 4);
      sum += weight;
      if (weight > 0.0001) used.add(bytes.readUInt16LE(jointBase + vertex * jointStride + slot * 2));
    }
    minWeightSum = Math.min(minWeightSum, sum); maxWeightSum = Math.max(maxWeightSum, sum);
  }
  const plan = buildNativeSkinBoneIndexMap(sourceNames, targetNames, [...used]);
  assert.equal(plan.compatible, true, JSON.stringify(plan.unsupported));
  assert.equal(plan.usedBoneIndices.length, 124);
  assert.equal(plan.mappedBoneCount, 124);
  assert.ok(minWeightSum > 0.999 && maxWeightSum < 1.001, "Native weights must remain normalized.");
});
