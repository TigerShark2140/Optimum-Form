import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildBodyRigRetargetPlan } from "../optimum-3d-editor/src/body-rig-retarget.js";

function readJointNames(path) {
  const bytes = readFileSync(new URL(path, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  const jsonLength = bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).trim());
  assert.equal(document.skins?.length, 1);
  return document.skins[0].joints.map(index => document.nodes[index]?.name);
}

const male = readJointNames("../optimum-3d-editor/src/male-base-mesh-base_male.glb");
const female = readJointNames("../optimum-3d-editor/src/female-base-mesh-base_female.glb");

function resolveSharedRig(source, target) {
  const plan = buildBodyRigRetargetPlan(source, target, source.map((_, index) => index));
  const targetByName = new Map();
  const ambiguous = new Set();
  target.forEach((name, index) => {
    if (targetByName.has(name)) ambiguous.add(name);
    else targetByName.set(name, index);
  });
  const mapping = { ...plan.sourceToTarget };
  const unsupported = [];
  for (const item of plan.unsupported) {
    const exactIndex = targetByName.get(item.name);
    if (item.reason === "no approved semantic mapping" && Number.isInteger(exactIndex) && !ambiguous.has(item.name)) mapping[item.index] = exactIndex;
    else unsupported.push(item);
  }
  return { mapping, unsupported, ambiguous };
}

test("all 163 real male source joints map safely onto the female master rig", () => {
  assert.equal(male.length, 163);
  assert.equal(female.length, 163);
  assert.equal(new Set(male).size, male.length);
  assert.equal(new Set(female).size, female.length);
  const result = resolveSharedRig(male, female);
  assert.deepEqual(result.unsupported, []);
  assert.deepEqual(result.ambiguous, new Set());
  assert.equal(Object.keys(result.mapping).length, 163);
  for (let index = 0; index < male.length; index++) {
    assert.equal(male[index], female[index], "Shared rig joint name/order differs at index " + index);
    assert.equal(result.mapping[index], index, "Male joint did not map to its female counterpart: " + male[index]);
  }
});

test("all 163 real female source joints map safely onto the male master rig", () => {
  const result = resolveSharedRig(female, male);
  assert.deepEqual(result.unsupported, []);
  assert.deepEqual(result.ambiguous, new Set());
  assert.equal(Object.keys(result.mapping).length, 163);
  for (let index = 0; index < female.length; index++) {
    assert.equal(result.mapping[index], index, "Female joint did not map to its male counterpart: " + female[index]);
  }
});
