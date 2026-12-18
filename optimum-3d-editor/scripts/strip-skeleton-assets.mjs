import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { prune } from "@gltf-transform/functions";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const sourceDir = process.argv[2];
const outputDir = process.argv[3];
if (!sourceDir || !outputDir) throw new Error("Usage: strip-skeleton-assets.mjs <source-anatomy-dir> <editor-output-dir>");
fs.mkdirSync(outputDir, { recursive: true });

async function extract(kind) {
  const filename = `anatomy-${kind}.glb`;
  const input = path.join(sourceDir, filename);
  const output = path.join(outputDir, filename);
  if (!fs.existsSync(input) || fs.statSync(input).size < 1000) throw new Error("Missing source anatomy model: " + input);

  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const document = await io.read(input);
  const root = document.getRoot();
  const skeleton = root.listNodes().find(node => node.getName() === "skeleton");
  if (!skeleton) throw new Error(kind + " source does not contain the expected skeleton node.");

  // Retain the skeleton subtree and only the ancestor chain needed to keep it attached to its scene.
  const keep = new Set();
  const visit = node => {
    if (keep.has(node)) return;
    keep.add(node);
    for (const child of node.listChildren()) visit(child);
  };
  visit(skeleton);
  let ancestor = skeleton.getParentNode();
  while (ancestor) {
    keep.add(ancestor);
    ancestor = typeof ancestor.getParentNode === "function" ? ancestor.getParentNode() : null;
  }

  for (const node of root.listNodes()) {
    if (keep.has(node)) continue;
    const parent = node.getParentNode();
    if (parent) parent.removeChild(node);
    else for (const scene of root.listScenes()) if (scene.listChildren().includes(node)) scene.removeChild(node);
  }
  prune(document);

  const remaining = root.listNodes();
  if (!remaining.includes(skeleton)) throw new Error(kind + " skeleton root was removed during extraction.");
  if (remaining.some(node => !keep.has(node))) throw new Error(kind + " extracted model still contains nodes outside the skeleton hierarchy.");
  const meshCount = root.listMeshes().length;
  if (meshCount < 20) throw new Error(kind + " extracted skeleton has too few meshes: " + meshCount);
  await io.write(output, document);
  if (fs.statSync(output).size < 1000) throw new Error(kind + " skeleton-only GLB was not written.");
  console.log(`Extracted ${kind} skeleton-only GLB: ${meshCount} meshes, ${remaining.length} nodes, ${fs.statSync(output).size} bytes.`);
}

await extract("male");
await extract("female");
