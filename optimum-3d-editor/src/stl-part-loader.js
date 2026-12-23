/**
 * Small dependency-free STL decoder for Optimum 3D Editor.
 * Supports binary STL and ASCII STL, returning a non-indexed BufferGeometry.
 * The original STL bytes remain unchanged in the repository.
 */
export function parseSTLGeometry(THREE, buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 15) {
    throw new Error("STL file is empty or unreadable.");
  }

  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const declaredTriangles = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  const isBinary = declaredTriangles > 0 &&
    84 + declaredTriangles * 50 === buffer.byteLength;

  let positions;
  if (isBinary) {
    positions = new Float32Array(declaredTriangles * 9);
    let cursor = 84;
    let output = 0;
    for (let triangle = 0; triangle < declaredTriangles; triangle++) {
      cursor += 12; // Stored facet normal; recompute normals from vertices.
      for (let vertex = 0; vertex < 3; vertex++) {
        positions[output++] = view.getFloat32(cursor, true);
        positions[output++] = view.getFloat32(cursor + 4, true);
        positions[output++] = view.getFloat32(cursor + 8, true);
        cursor += 12;
      }
      cursor += 2; // Attribute byte count.
    }
  } else {
    const text = new TextDecoder("utf-8").decode(bytes);
    const values = [];
    const vertexPattern = /\\bvertex\\s+([-+0-9.eE]+)\\s+([-+0-9.eE]+)\\s+([-+0-9.eE]+)/gi;
    let match;
    while ((match = vertexPattern.exec(text)) !== null) {
      values.push(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    if (!values.length || values.length % 9 !== 0 ||
        values.some(value => !Number.isFinite(value))) {
      throw new Error("STL is neither a valid binary file nor a readable ASCII STL.");
    }
    positions = Float32Array.from(values);
  }

  if (!positions.length || positions.length % 9 !== 0) {
    throw new Error("STL contains no complete triangles.");
  }
  for (const value of positions) {
    if (!Number.isFinite(value)) throw new Error("STL contains invalid vertex coordinates.");
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const bounds = geometry.boundingBox;
  const size = bounds.getSize(new THREE.Vector3());
  if (![size.x, size.y, size.z].every(Number.isFinite) ||
      Math.max(size.x, size.y, size.z) <= 0) {
    geometry.dispose();
    throw new Error("STL geometry has invalid dimensions.");
  }

  geometry.userData = {
    sourceFormat: isBinary ? "binary-stl" : "ascii-stl",
    triangleCount: positions.length / 9,
    dimensions: [size.x, size.y, size.z]
  };
  return geometry;
}

export async function loadSTLPart(THREE, url, label) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error("Could not load " + label + " (HTTP " + response.status + ").");
  const geometry = parseSTLGeometry(THREE, await response.arrayBuffer());
  const material = new THREE.MeshStandardMaterial({
    color: 0xc99b87,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = label;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.stlPart = true;
  mesh.userData.sourceFormat = geometry.userData.sourceFormat;
  mesh.userData.triangleCount = geometry.userData.triangleCount;

  // Scan exports are commonly in millimetres. Convert only when the extent
  // strongly indicates millimetre units; leave already-metric assets intact.
  const extent = Math.max(...geometry.userData.dimensions);
  if (extent > 10) mesh.scale.setScalar(0.001);
  geometry.computeBoundingBox();
  const scaledBounds = new THREE.Box3().setFromObject(mesh);
  const center = scaledBounds.getCenter(new THREE.Vector3());
  mesh.position.sub(center);
  mesh.updateMatrixWorld(true);
  return mesh;
}
