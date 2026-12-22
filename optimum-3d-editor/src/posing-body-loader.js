// Loads the approved rigged male/female base-body GLBs as the editor's skin surface.
function makeSkinTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const image = ctx.createImageData(canvas.width, canvas.height);
  let seed = 731;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = ((seed >>> 24) & 255) - 128;
    const value = 244 + Math.round(noise * 0.035);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function findBone(bones, names) {
  for (const name of names) if (bones.has(name)) return bones.get(name);
  return null;
}

export async function loadPosingBody({ THREE, loader, url, kind }) {
  const gltf = await loader.loadAsync(url);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const bones = new Map();
  scene.traverse(object => {
    if (object.isBone) bones.set(object.name, object);
  });
  if (bones.size < 100) throw new Error(kind + " body rig is incomplete (" + bones.size + " bones).");

  const skinTexture = makeSkinTexture(THREE);
  const skinMaterial = new THREE.MeshStandardMaterial({
    color: kind === "female" ? 0xd9a18d : 0xc9917c,
    map: skinTexture,
    bumpMap: skinTexture,
    bumpScale: 0.006,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide
  });

  const visibleMeshes = [];
  scene.traverse(object => {
    if (!object.isSkinnedMesh) return;
    object.frustumCulled = false;
    object.castShadow = true;
    object.receiveShadow = true;
    object.userData.skinLayer = true;
    object.userData.posingBody = true;
    // The base object contains the full body and the separate high-poly
    // object supplies additional head detail. Both are required for a complete model.
    object.visible = true;
    object.material = skinMaterial;
    visibleMeshes.push(object);
  });
  if (visibleMeshes.length < 1) {
    throw new Error(kind + " body GLB did not expose any skinned surface meshes.");
  }
  const sourceNodes = gltf.parser?.json?.nodes || [];
  const bodyNodes = sourceNodes.filter(node => node.mesh !== undefined && node.skin !== undefined);
  if (bodyNodes.length !== 2) {
    throw new Error(kind + " body GLB must contain exactly two skinned source nodes; found " + bodyNodes.length + ".");
  }

  const choose = (stem, side) => findBone(bones, [stem + "." + side, stem + side, stem + "_" + side]);
  const joints = {
    shoulders: ["L", "R"].map(side => choose("shoulder01", side)).filter(Boolean),
    elbows: ["L", "R"].map(side => choose("lowerarm01", side)).filter(Boolean),
    wrists: ["L", "R"].map(side => choose("lowerarm02", side)).filter(Boolean),
    hips: ["L", "R"].map(side => choose("upperleg01", side)).filter(Boolean),
    knees: ["L", "R"].map(side => choose("lowerleg01", side)).filter(Boolean),
    ankles: ["L", "R"].map(side => choose("foot", side)).filter(Boolean),
    spine: [findBone(bones, ["spine05"])].filter(Boolean),
    neck: [findBone(bones, ["neck01"])].filter(Boolean),
    pelvis: [findBone(bones, ["root"])].filter(Boolean)
  };
  const required = ["shoulders", "elbows", "wrists", "hips", "knees", "ankles", "spine", "neck", "pelvis"];
  const missing = required.filter(key => !joints[key].length);
  if (missing.length) throw new Error(kind + " body rig is missing control bones: " + missing.join(", "));

  const all = [...new Set(Object.values(joints).flat())];
  for (const bone of all) {
    bone.userData.optimumNativeRig = true;
    bone.userData.optimumRestQuaternion = bone.quaternion.clone();
    bone.userData.optimumDelta = { x: 0, y: 0, z: 0 };
  }

  scene.userData.posingBody = true;
  scene.userData.bodyKind = kind;
  scene.userData.bodyBoneCount = bones.size;
  scene.userData.bodyMeshCount = bodyNodes.length;
  scene.userData.bodyJoints = joints;
  scene.userData.bodyBounds = (() => {
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(scene);
    return { min: bounds.min.toArray(), max: bounds.max.toArray() };
  })();

  return {
    scene,
    bones,
    joints,
    all,
    skinMaterial,
    skinTexture,
    visibleMeshes,
    bodyNodes,
    boneCount: bones.size,
    bounds: scene.userData.bodyBounds
  };
}

export function setPosingBodyJoint(THREE, bone, axis, radians) {
  if (!bone?.userData?.optimumNativeRig) return false;
  const delta = bone.userData.optimumDelta;
  delta[axis] = radians;
  const rotation = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(delta.x, delta.y, delta.z, "XYZ")
  );
  bone.quaternion.copy(bone.userData.optimumRestQuaternion).multiply(rotation);
  bone.updateMatrixWorld(true);
  return true;
}

export function resetPosingBodyJoint(bone) {
  if (!bone?.userData?.optimumNativeRig) return false;
  bone.quaternion.copy(bone.userData.optimumRestQuaternion);
  bone.userData.optimumDelta = { x: 0, y: 0, z: 0 };
  bone.updateMatrixWorld(true);
  return true;
}
