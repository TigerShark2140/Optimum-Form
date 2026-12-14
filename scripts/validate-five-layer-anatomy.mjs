import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'dist/assets/anatomy';
function readGlb(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error(path.basename(file) + ' is not a GLB file.');
  if (bytes.readUInt32LE(4) !== 2) throw new Error(path.basename(file) + ' is not glTF 2.0.');
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error(path.basename(file) + ' has a truncated or mismatched GLB length.');
  let offset = 12;
  let document = null;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + length > bytes.length) throw new Error(path.basename(file) + ' contains an invalid GLB chunk length.');
    if (type === 0x4e4f534a) document = JSON.parse(bytes.subarray(start, start + length).toString('utf8').replace(/\u0000+$/g, '').trim());
    offset = start + length;
  }
  if (!document) throw new Error(path.basename(file) + ' has no JSON document chunk.');
  return { document, bytes };
}
function descendantMeshCount(document, nodeIndex, seen = new Set()) {
  if (seen.has(nodeIndex)) return 0;
  seen.add(nodeIndex);
  const node = document.nodes?.[nodeIndex];
  if (!node) return 0;
  return (node.mesh === undefined ? 0 : 1) + (node.children || []).reduce((sum, child) => sum + descendantMeshCount(document, child, seen), 0);
}
function requireFile(name) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) throw new Error('Missing anatomy asset: ' + file);
  const size = fs.statSync(file).size;
  if (size < 1024 * 1024 || size > 20 * 1024 * 1024) throw new Error(name + ' is outside the expected mobile asset size range: ' + size + ' bytes.');
  return file;
}

const skinFile = requireFile('anatomy-male.glb');
const skin = readGlb(skinFile);
const scene = skin.document.scenes?.[skin.document.scene || 0];
if (!scene) throw new Error('Male body model has no active scene.');
const skinIndex = (scene.nodes || []).find(index => String(skin.document.nodes?.[index]?.name || '').toLowerCase() === 'skin');
if (skinIndex === undefined) throw new Error('Male body model has no top-level skin layer.');
if (descendantMeshCount(skin.document, skinIndex) < 1) throw new Error('Male skin layer contains no meshes.');

const muscleFile = requireFile('ecorche-male.meshopt.glb');
const ecorche = readGlb(muscleFile).document;
const meshNodes = (ecorche.nodes || []).filter(node => node.mesh !== undefined);
const layers = new Set(meshNodes.map(node => String(node.extras?.layer || '').toLowerCase()));
if (!layers.has('skeleton')) throw new Error('Écorché asset is missing its skeleton meshes.');
if (![...layers].some(layer => layer.includes('muscle'))) throw new Error('Écorché asset is missing its muscle meshes.');
const muscleMeshes = meshNodes.filter(node => String(node.extras?.layer || '').toLowerCase().includes('muscle'));
const hasVertexColours = muscleMeshes.some(node => (ecorche.meshes?.[node.mesh]?.primitives || []).some(primitive => primitive.attributes?.COLOR_0 !== undefined));
if (!hasVertexColours) throw new Error('Écorché muscle meshes have no tendon-colour data for layer separation.');
if (!(ecorche.extensionsUsed || []).includes('EXT_meshopt_compression')) throw new Error('Expected meshoptimizer-compressed Écorché model was not found.');

console.log('Five-layer anatomy assets validated: male skin surface, muscle meshes, tendon-colour data, skeleton meshes, and mobile-sized GLBs.');
