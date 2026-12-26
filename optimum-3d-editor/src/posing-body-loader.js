// Loads the approved rigged male/female base-body GLBs as the editor's skin surface.
async function makeSkinTextures(THREE, kind, reducedGraphics = false) {
  // Mobile devices use a quarter of the texture pixels to reduce CPU work and GPU memory.\n  const size = reducedGraphics ? 256 : 512;
  const canvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  const roughnessCanvas = document.createElement("canvas");
  canvas.width = canvas.height = bumpCanvas.width = bumpCanvas.height = roughnessCanvas.width = roughnessCanvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const bumpCtx = bumpCanvas.getContext("2d", { willReadFrequently: true });
  const roughnessCtx = roughnessCanvas.getContext("2d", { willReadFrequently: true });
  const image = ctx.createImageData(size, size);
  const bump = bumpCtx.createImageData(size, size);
  const roughness = roughnessCtx.createImageData(size, size);
  let seed = kind === "female" ? 9173 : 731;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const broad = new Float32Array(size);
  for (let y = 0; y < size; y++) broad[y] = (random() - .5) * 2.4;
  for (let y = 0; y < size; y++) {
   for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const grain = (random() - .5) * 5.5;
    const pore = random() < .028 ? -8 : random() < .035 ? 4 : 0;
    const tone = 244 + broad[y] + grain;
    image.data[i] = Math.max(0, Math.min(255, tone + pore * .18));
    image.data[i + 1] = Math.max(0, Math.min(255, tone + pore * .16));
    image.data[i + 2] = Math.max(0, Math.min(255, tone + pore * .14));
    image.data[i + 3] = 255;
    const relief = 128 + (random() - .5) * 10 + pore * .55;
    bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = Math.max(0, Math.min(255, relief));
    bump.data[i + 3] = 255;
    const surfaceRoughness = 188 + (random() - .5) * 24 + pore * .22;
    roughness.data[i] = roughness.data[i + 1] = roughness.data[i + 2] = Math.max(0, Math.min(255, surfaceRoughness));
    roughness.data[i + 3] = 255;
   }
   if (y % 16 === 15) await new Promise(resolve => setTimeout(resolve, 0));
  }
  ctx.putImageData(image, 0, 0);
  bumpCtx.putImageData(bump, 0, 0);
  roughnessCtx.putImageData(roughness, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughnessCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, bumpMap, roughnessMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2.4, 2.4);
    texture.anisotropy = reducedGraphics ? 2 : 8;
  }
  return { map, bumpMap, roughnessMap };
}

function findBone(bones, names) {
  for (const name of names) if (bones.has(name)) return bones.get(name);
  return null;
}

export async function loadPosingBody({ THREE, loader, url, kind, reducedGraphics = false }) {
  const gltf = await loader.loadAsync(url);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const bones = new Map();
  scene.traverse(object => {
    if (object.isBone) bones.set(object.name, object);
  });
  if (bones.size < 100) throw new Error(kind + " body rig is incomplete (" + bones.size + " bones).");

  const { map: skinTexture, bumpMap: skinBumpMap, roughnessMap: skinRoughnessMap } = await makeSkinTextures(THREE, kind, reducedGraphics);
  const skinMaterial = new THREE.MeshStandardMaterial({
    color: kind === "female" ? 0xd9a18d : 0xc9917c,
    map: skinTexture,
    bumpMap: skinBumpMap,
    roughnessMap: skinRoughnessMap,
    bumpScale: 0.0022,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide
  });

  const nippleMaterial = new THREE.MeshStandardMaterial({
    color: 0xd19b95, map: skinTexture, bumpMap: skinBumpMap, roughnessMap: skinRoughnessMap, bumpScale: 0.0022,
    roughness: 0.72, metalness: 0, side: THREE.DoubleSide
  });
  const femaleVaginalDetailMaterial = new THREE.MeshStandardMaterial({
    color: 0x9b5e5b, map: skinTexture, bumpMap: skinBumpMap, roughnessMap: skinRoughnessMap, bumpScale: 0.0022,
    roughness: 0.78, metalness: 0, side: THREE.DoubleSide
  });
  const surfaceDetails = { nippleMeshes: 0, vaginalSlitMeshes: 0 };
  const visibleMeshes = [];
  scene.traverse(object => {
    if (!object.isSkinnedMesh) return;
    object.frustumCulled = false;
    object.castShadow = !reducedGraphics;
    object.receiveShadow = !reducedGraphics;
    object.userData.skinLayer = true;
    object.userData.posingBody = true;
    // The base object contains the full body and the separate high-poly
    // object supplies additional head detail. Both are required for a complete model.
    object.visible = true;
    object.material = skinMaterial;
    if (kind === "female" && /vulva|vagina|labia|vaginal[ _-]*slit/i.test(object.name || "")) {
        object.material = femaleVaginalDetailMaterial;
        object.userData.surfaceDetail = "vaginal-slit";
        surfaceDetails.vaginalSlitMeshes++;
      }
    object.geometry.computeBoundingBox();
    const bounds = object.geometry.boundingBox;
    const nippleBoundsMatch = kind === "female"
      ? bounds && bounds.min.y > 1.13 && bounds.max.y < 1.19 && bounds.min.z > 0.12 && bounds.max.z < 0.18
      : bounds && bounds.min.y > 1.29 && bounds.max.y < 1.33 && bounds.min.z > 0.13 && bounds.max.z < 0.16;
    if (!object.userData.surfaceDetail && nippleBoundsMatch) {
        object.material = nippleMaterial;
        object.userData.surfaceDetail = "nipple-pigment";
        surfaceDetails.nippleMeshes++;
      }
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
  const rigBoneList = [...new Set([...visibleMeshes.flatMap(mesh => mesh.skeleton?.bones || []), ...bones.values()])];
  const rigBones = new Map(rigBoneList.map(bone => [bone.name, bone]));
  for (const [name, bone] of rigBones) bones.set(name, bone);
  const normalizeBoneName = name => String(name).toLowerCase().replace(/[^a-z0-9]/g, "");
  const breastBones = kind === "female"
    ? ["L", "R"].map(side => findBone(rigBones, ["breast." + side, "breast" + side, "breast_" + side, "breast-" + side])
      || rigBoneList.find(bone => normalizeBoneName(bone.name).includes("breast" + side.toLowerCase())))
      .filter(Boolean)
    : [];
  if (kind === "female" && breastBones.length !== 2) {
    throw new Error("Female body rig must expose both breast bones; found " + breastBones.length + " (candidates: " + [...rigBones.keys()].filter(name => /breast/i.test(name)).join(", ") + ").");
  }
  const breastRest = breastBones.map((bone, index) => ({
    bone,
    side: index === 0 ? 1 : -1,
    position: bone.position.clone(),
    scale: bone.scale.clone()
  }));

  const required = ["shoulders", "elbows", "wrists", "hips", "knees", "ankles", "spine", "neck", "pelvis"];
  const missing = required.filter(key => !joints[key].length);
  if (missing.length) throw new Error(kind + " body rig is missing control bones: " + missing.join(", "));

  const all = [...new Set(Object.values(joints).flat())];
  for (const bone of all) {
    bone.userData.optimumNativeRig = true;
    bone.userData.optimumRestQuaternion = bone.quaternion.clone();
    bone.userData.optimumDelta = { x: 0, y: 0, z: 0 };
  }

  scene.userData.bodyScene = true;
  scene.userData.bodyKind = kind;
  scene.userData.bodyBoneCount = bones.size;
  scene.userData.bodyMeshCount = bodyNodes.length;
  scene.userData.bodyJoints = joints;
  scene.userData.bodyBounds = (() => {
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(scene);
    return { min: bounds.min.toArray(), max: bounds.max.toArray() };
  })();

  // The approved female GLB has a continuous pelvic skin surface rather than
  // a separately named vaginal-slit mesh. Add a very fine colourable surface
  // detail, positioned from the actual front-surface vertices and parented to
  // the pelvis/root bone so it follows articulation.
  if (kind === "female" && surfaceDetails.vaginalSlitMeshes === 0) {
    const pelvisBone = joints.pelvis[0];
    const bounds = scene.userData.bodyBounds;
    const centerY = bounds.min[1] + (bounds.max[1] - bounds.min[1]) * 0.54;
    scene.updateMatrixWorld(true);
    const sceneInverse = scene.matrixWorld.clone().invert();
    const surfaceSources = visibleMeshes.filter(mesh => mesh.isSkinnedMesh).map(mesh => {
      mesh.updateWorldMatrix(true, false);
      mesh.skeleton?.update();
      return { mesh, position: mesh.geometry.getAttribute("position"), toScene: sceneInverse.clone().multiply(mesh.matrixWorld) };
    });
    // Find all three points in one pass. Re-scanning every vertex three times
    // made first entry to the Female tab disproportionately expensive on phones.
    const targetYs = [centerY - 0.03, centerY, centerY + 0.03];
    const bestPoints = [null, null, null];
    const bestScores = [Infinity, Infinity, Infinity];
    const rawPoint = new THREE.Vector3();
    let scannedVertices = 0;
    for (const source of surfaceSources) {
      for (let index = 0; index < source.position.count; index++) {
        scannedVertices++;
        if (scannedVertices % 8192 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        const approximate = rawPoint.fromBufferAttribute(source.position, index).applyMatrix4(source.toScene);
        if (approximate.z <= 0 || Math.abs(approximate.x) > 0.035) continue;
        let candidate = false;
        for (let target = 0; target < targetYs.length; target++) {
          if (Math.abs(approximate.y - targetYs[target]) <= 0.022) { candidate = true; break; }
        }
        if (!candidate) continue;
        const point = source.mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(source.toScene);
        if (point.z <= 0 || Math.abs(point.x) > 0.035) continue;
        for (let target = 0; target < targetYs.length; target++) {
          const dx = Math.abs(point.x), dy = Math.abs(point.y - targetYs[target]);
          if (dy > 0.022) continue;
          const score = dx * 1.5 + dy * 3 - point.z * 0.001;
          if (score < bestScores[target]) {
            bestScores[target] = score;
            bestPoints[target] = point.clone();
          }
        }
      }
    }
    surfaceDetails.vaginalSlitScanVertices = scannedVertices;
    const [lowerPoint, centerPoint, upperPoint] = bestPoints;
    if (lowerPoint && centerPoint && upperPoint) {
      scene.updateMatrixWorld(true);
      pelvisBone.updateMatrixWorld(true);
      const slope = (upperPoint.z - lowerPoint.z) / Math.max(0.001, upperPoint.y - lowerPoint.y);
      const localPoints = [-0.012, -0.006, 0, 0.006, 0.012].map(offset => {
        const point = new THREE.Vector3(centerPoint.x, centerPoint.y + offset, centerPoint.z + slope * offset + 0.0008);
        return pelvisBone.worldToLocal(scene.localToWorld(point));
      });
      const curve = new THREE.CatmullRomCurve3(localPoints);
      const slitGeometry = new THREE.TubeGeometry(curve, 24, 0.00125, 6, false);
      const slitMesh = new THREE.Mesh(slitGeometry, femaleVaginalDetailMaterial);
      slitMesh.name = "Vaginal slit colour detail";
      slitMesh.userData.surfaceDetail = "vaginal-slit";
      slitMesh.userData.skinLayer = true;
      slitMesh.userData.posingBody = true;
      slitMesh.castShadow = false;
      slitMesh.receiveShadow = false;
      slitMesh.frustumCulled = false;
      pelvisBone.add(slitMesh);
      visibleMeshes.push(slitMesh);
      surfaceDetails.vaginalSlitMeshes = 1;
      surfaceDetails.vaginalSlitOverlay = true;
      scene.updateMatrixWorld(true);
    } else {
      surfaceDetails.vaginalSlitOverlay = false;
    }
  }


  return {
    scene,
    bones,
    joints,
    all,
    skinMaterial,
    skinTexture,
    skinBumpMap,
    surfaceDetails,
    surfaceMaterials: { skin: skinMaterial, nipple: nippleMaterial, vaginalSlit: femaleVaginalDetailMaterial },
    visibleMeshes,
    bodyNodes,
    boneCount: bones.size,
    bounds: scene.userData.bodyBounds,
    breastBones,
    setBreast(sizeValue = 1, lift = 0, separation = 1) {
      if (kind !== "female") return false;
      const size = THREE.MathUtils.clamp(Number(sizeValue) || 1, .65, 1.6);
      const rise = THREE.MathUtils.clamp(Number(lift) || 0, -.08, .08);
      const spread = THREE.MathUtils.clamp(Number(separation) || 1, .65, 1.5);
      for (const rest of breastRest) {
        rest.bone.scale.copy(rest.scale).multiplyScalar(size);
        rest.bone.position.copy(rest.position);
        rest.bone.position.x += rest.side * (spread - 1) * .035;
        rest.bone.position.y += rise;
      }
      scene.updateMatrixWorld(true);
      return true;
    },
    breastState() {
      return breastRest.map(rest => ({
        name: rest.bone.name,
        position: rest.bone.position.toArray(),
        scale: rest.bone.scale.toArray()
      }));
    }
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
