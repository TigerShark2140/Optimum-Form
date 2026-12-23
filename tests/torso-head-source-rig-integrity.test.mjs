import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const malePath = new URL("../optimum-3d-editor/src/male-base-mesh-base_male.glb", import.meta.url);
const femalePath = new URL("../optimum-3d-editor/src/female-base-mesh-base_female.glb", import.meta.url);

function readRiggedBody(path, label) {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF", label + " must be a GLB file.");
  assert.equal(bytes.readUInt32LE(4), 2, label + " must use glTF 2.0.");
  assert.equal(bytes.readUInt32LE(8), bytes.length, label + " GLB length header must match the file.");
  const jsonLength = bytes.readUInt32LE(12);
  const jsonType = bytes.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, label + " must start with a JSON chunk.");
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).trim());
  assert.ok(Array.isArray(document.skins) && document.skins.length === 1, label + " must expose one shared body skin.");
  const skin = document.skins[0];
  const boneNames = skin.joints.map(index => document.nodes[index]?.name);
  assert.equal(boneNames.length, 163, label + " must retain all 163 approved rig joints.");
  assert.ok(boneNames.every(name => typeof name === "string" && name.length), label + " joint names must be complete.");
  assert.equal(new Set(boneNames).size, boneNames.length, label + " joint names must be unique.");

  const skinnedNodes = document.nodes.filter(node => Number.isInteger(node.mesh) && Number.isInteger(node.skin));
  assert.equal(skinnedNodes.length, 2, label + " must retain the base and high-poly skinned body meshes.");
  assert.ok(skinnedNodes.every(node => node.skin === 0), label + " body meshes must share the approved skeleton.");
  let primitiveCount = 0;
  for (const node of skinnedNodes) {
    const mesh = document.meshes[node.mesh];
    assert.ok(mesh?.primitives?.length, label + " " + node.name + " must contain mesh primitives.");
    for (const primitive of mesh.primitives) {
      primitiveCount++;
      const attributes = primitive.attributes || {};
      for (const key of ["POSITION", "JOINTS_0", "WEIGHTS_0"]) {
        assert.ok(Number.isInteger(attributes[key]), label + " " + node.name + " is missing " + key + ".");
      }
      const positions = document.accessors[attributes.POSITION];
      const joints = document.accessors[attributes.JOINTS_0];
      const weights = document.accessors[attributes.WEIGHTS_0];
      assert.equal(joints.type, "VEC4", label + " joint influences must have four slots.");
      assert.equal(weights.type, "VEC4", label + " weight influences must have four slots.");
      assert.equal(joints.count, positions.count, label + " joint influences must match the vertex count.");
      assert.equal(weights.count, positions.count, label + " weight influences must match the vertex count.");
    }
  }
  assert.ok(primitiveCount >= 2, label + " must expose the complete skinned surface.");
  return { boneNames, primitiveCount };
}

test("male and female torso/head source meshes share the complete approved rig", () => {
  const male = readRiggedBody(malePath, "Male base body");
  const female = readRiggedBody(femalePath, "Female base body");
  assert.deepEqual(female.boneNames, male.boneNames, "Male and female source rigs must have identical joint names and ordering for torso/head component transfer.");
  for (const name of [
    "root", "spine01", "spine02", "spine03", "spine04", "spine05",
    "neck01", "neck02", "neck03", "head", "jaw", "eye.L", "eye.R",
    "clavicle.L", "clavicle.R", "shoulder01.L", "shoulder01.R",
    "breast.L", "breast.R"
  ]) {
    assert.ok(male.boneNames.includes(name), "The shared source rig must include " + name + ".");
  }
  assert.ok(male.primitiveCount >= 7, "The male source must retain the segmented base and high-poly surface primitives.");
  assert.ok(female.primitiveCount >= 7, "The female source must retain the segmented base and high-poly surface primitives.");
});
