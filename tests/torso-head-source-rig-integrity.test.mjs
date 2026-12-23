import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const malePath = new URL("../optimum-3d-editor/src/male-base-mesh-base_male.glb", import.meta.url);
const femalePath = new URL("../optimum-3d-editor/src/female-base-mesh-base_female.glb", import.meta.url);

const componentReaders = {
  5121: { bytes: 1, read: (view, offset) => view.getUint8(offset) },
  5123: { bytes: 2, read: (view, offset) => view.getUint16(offset, true) },
  5125: { bytes: 4, read: (view, offset) => view.getUint32(offset, true) },
  5126: { bytes: 4, read: (view, offset) => view.getFloat32(offset, true) }
};

function readRiggedBody(path, label) {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF", label + " must be a GLB file.");
  assert.equal(bytes.readUInt32LE(4), 2, label + " must use glTF 2.0.");
  assert.equal(bytes.readUInt32LE(8), bytes.length, label + " GLB length header must match the file.");
  const jsonLength = bytes.readUInt32LE(12);
  const jsonType = bytes.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, label + " must start with a JSON chunk.");
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).trim());
  const binaryHeader = 20 + jsonLength;
  assert.equal(bytes.readUInt32LE(binaryHeader + 4), 0x004e4942, label + " must include a binary buffer chunk.");
  const binaryLength = bytes.readUInt32LE(binaryHeader);
  const binary = new DataView(bytes.buffer, bytes.byteOffset + binaryHeader + 8, binaryLength);

  function accessorValues(index, expectedType, context) {
    const accessor = document.accessors[index];
    assert.ok(accessor, label + " " + context + " accessor must exist.");
    if (expectedType) assert.equal(accessor.type, expectedType, label + " " + context + " accessor type must be " + expectedType + ".");
    assert.equal(accessor.sparse, undefined, label + " " + context + " must not use unsupported sparse accessors.");
    const reader = componentReaders[accessor.componentType];
    assert.ok(reader, label + " " + context + " uses an unsupported component type.");
    const view = document.bufferViews[accessor.bufferView];
    assert.ok(view, label + " " + context + " buffer view must exist.");
    const itemSize = accessor.type === "SCALAR" ? 1 : accessor.type === "VEC2" ? 2 : accessor.type === "VEC3" ? 3 : accessor.type === "VEC4" ? 4 : accessor.type === "MAT4" ? 16 : 0;
    assert.ok(itemSize, label + " " + context + " accessor shape must be supported.");
    const stride = view.byteStride || reader.bytes * itemSize;
    const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const values = [];
    for (let item = 0; item < accessor.count; item++) {
      const row = [];
      for (let component = 0; component < itemSize; component++) {
        const offset = start + item * stride + component * reader.bytes;
        let value = reader.read(binary, offset);
        if (accessor.normalized && accessor.componentType !== 5126) {
          const max = accessor.componentType === 5121 ? 255 : accessor.componentType === 5123 ? 65535 : 4294967295;
          value /= max;
        }
        row.push(value);
      }
      values.push(row);
    }
    return { accessor, values };
  }

  assert.ok(Array.isArray(document.skins) && document.skins.length === 1, label + " must expose one shared body skin.");
  const skin = document.skins[0];
  const boneNames = skin.joints.map(index => document.nodes[index]?.name);
  assert.equal(boneNames.length, 163, label + " must retain all 163 approved rig joints.");
  assert.ok(boneNames.every(name => typeof name === "string" && name.length), label + " joint names must be complete.");
  assert.equal(new Set(boneNames).size, boneNames.length, label + " joint names must be unique.");
  const inverseBinds = accessorValues(skin.inverseBindMatrices, "MAT4", "inverse bind matrices");
  assert.equal(inverseBinds.values.length, boneNames.length, label + " must provide one inverse bind matrix per joint.");
  assert.ok(inverseBinds.values.every(matrix => matrix.every(Number.isFinite)), label + " inverse bind matrices must contain only finite values.");

  const skinnedNodes = document.nodes.filter(node => Number.isInteger(node.mesh) && Number.isInteger(node.skin));
  assert.equal(skinnedNodes.length, 2, label + " must retain the base and high-poly skinned body meshes.");
  assert.ok(skinnedNodes.every(node => node.skin === 0), label + " body meshes must share the approved skeleton.");
  let primitiveCount = 0;
  let weightedVertexCount = 0;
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
      const { values: joints } = accessorValues(attributes.JOINTS_0, "VEC4", node.name + " joint influences");
      const { values: weights } = accessorValues(attributes.WEIGHTS_0, "VEC4", node.name + " weight influences");
      assert.equal(joints.length, positions.count, label + " joint influences must match the vertex count.");
      assert.equal(weights.length, positions.count, label + " weight influences must match the vertex count.");
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const total = weights[vertex].reduce((sum, weight, slot) => {
          assert.ok(Number.isFinite(weight) && weight >= 0, label + " skin weights must be finite and non-negative.");
          if (weight > 1e-7) {
            assert.ok(Number.isInteger(joints[vertex][slot]), label + " active joint indices must be integers.");
            assert.ok(joints[vertex][slot] < boneNames.length, label + " active joint indices must point to a real rig bone.");
          }
          return sum + weight;
        }, 0);
        assert.ok(total > 0.98 && total < 1.02, label + " each skinned vertex must have normalized weights (vertex " + vertex + ").");
        weightedVertexCount++;
      }
    }
  }
  assert.ok(primitiveCount >= 2, label + " must expose the complete skinned surface.");
  assert.ok(weightedVertexCount > 0, label + " must contain weighted body vertices.");
  return { boneNames, primitiveCount, weightedVertexCount };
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
  assert.ok(male.weightedVertexCount > 1000 && female.weightedVertexCount > 1000, "Both source skins must retain substantial weighted surfaces.");
});
