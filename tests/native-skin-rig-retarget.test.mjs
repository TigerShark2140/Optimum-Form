import test from "node:test";
import assert from "node:assert/strict";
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
