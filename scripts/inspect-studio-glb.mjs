import fs from "node:fs";
import path from "node:path";

function inspect(file) {
  const data = fs.readFileSync(file);
  if (data.toString("ascii", 0, 4) !== "glTF") throw new Error(file + " is not a GLB file");
  const version = data.readUInt32LE(4);
  const totalLength = data.readUInt32LE(8);
  if (version !== 2 || totalLength !== data.length) throw new Error(file + " has an unsupported or incomplete GLB header");
  let offset = 12, json = null;
  while (offset < data.length) {
    const length = data.readUInt32LE(offset);
    const type = data.readUInt32LE(offset + 4);
    offset += 8;
    if (type === 0x4e4f534a) {
      json = JSON.parse(data.toString("utf8", offset, offset + length).replace(/\\0+$/g, ""));
      break;
    }
    offset += length;
  }
  if (!json) throw new Error(file + " has no JSON chunk");
  const nodes = (json.nodes || []).map((node, index) => ({ index, name: node.name || "(unnamed)", mesh: node.mesh ?? null, children: node.children?.length || 0 }));
  const meshes = (json.meshes || []).map((mesh, index) => ({ index, name: mesh.name || "(unnamed)", primitives: mesh.primitives?.length || 0, morphTargets: mesh.primitives?.reduce((n, p) => n + (p.targets?.length || 0), 0) || 0 }));
  const skins = (json.skins || []).map((skin, index) => ({ index, name: skin.name || "(unnamed)", joints: skin.joints?.length || 0 }));
  console.log(JSON.stringify({ file: path.basename(file), bytes: data.length, sceneCount: json.scenes?.length || 0, nodeCount: nodes.length, meshCount: meshes.length, skinCount: skins.length, nodes, meshes, skins }, null, 2));
}
for (const file of process.argv.slice(2)) inspect(file);
if (process.argv.length < 3) throw new Error("Pass one or more GLB file paths.");
