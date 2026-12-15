import fs from "node:fs";
import path from "node:path";

function inspect(file) {
  const data = fs.readFileSync(file);
  if (data.toString("ascii", 0, 4) !== "glTF") throw new Error(file + " is not a GLB file");
  const version = data.readUInt32LE(4), totalLength = data.readUInt32LE(8);
  if (version !== 2 || totalLength !== data.length) throw new Error(file + " has an unsupported or incomplete GLB header");
  let offset = 12, json = null;
  while (offset < data.length) {
    const length = data.readUInt32LE(offset), type = data.readUInt32LE(offset + 4);
    offset += 8;
    if (type === 0x4e4f534a) {
      json = JSON.parse(data.toString("utf8", offset, offset + length).replace(/\\0+$/g, ""));
      break;
    }
    offset += length;
  }
  if (!json) throw new Error(file + " has no JSON chunk");
  const parents = new Map();
  (json.nodes || []).forEach((node, parent) => (node.children || []).forEach(child => parents.set(child, parent)));
  const nodes = (json.nodes || []).map((node, index) => ({
    index, name: node.name || "(unnamed)", parent: parents.has(index) ? (json.nodes[parents.get(index)].name || parents.get(index)) : null,
    mesh: node.mesh ?? null, translation: node.translation || [0,0,0], scale: node.scale || [1,1,1], matrix: node.matrix || null, extrasKeys: Object.keys(node.extras || {}), humanBodyLayer: node.extras?.humanBody?.layer || null, humanBodyMetadata: node.extras?.humanBody || null
  }));
  const meshes = (json.meshes || []).map((mesh, index) => {
    const positions = (mesh.primitives || []).map(p => json.accessors?.[p.attributes?.POSITION]).filter(Boolean);
    const min = [0,1,2].map(axis => positions.length ? Math.min(...positions.map(a => a.min?.[axis] ?? 0)) : null);
    const max = [0,1,2].map(axis => positions.length ? Math.max(...positions.map(a => a.max?.[axis] ?? 0)) : null);
    return { index, name: mesh.name || "(unnamed)", primitives: mesh.primitives?.length || 0,
      vertexCount: positions.reduce((n,a)=>n+(a.count||0),0),
      morphTargets: mesh.primitives?.reduce((n,p)=>n+(p.targets?.length||0),0)||0, attributes: [...new Set((mesh.primitives || []).flatMap(p => Object.keys(p.attributes || {})))], extrasKeys: Object.keys(mesh.extras || {}), min, max };
  });
  const roots = (json.scenes?.[json.scene || 0]?.nodes || []).map(i => nodes[i]);
  console.log(JSON.stringify({file:path.basename(file),bytes:data.length,assetExtrasKeys:Object.keys(json.asset?.extras||{}),assetHumanBodyMetadata:json.asset?.extras?.humanBody||null,sceneCount:json.scenes?.length||0,nodeCount:nodes.length,meshCount:meshes.length,skinCount:json.skins?.length||0,roots,nodes,meshes},null,2));
}
for (const file of process.argv.slice(2)) inspect(file);
if (process.argv.length < 3) throw new Error("Pass one or more GLB file paths.");
