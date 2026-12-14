import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'dist/assets/anatomy';
function readGlb(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error(path.basename(file) + ' is not a GLB file.');
  if (bytes.readUInt32LE(4) !== 2) throw new Error(path.basename(file) + ' is not glTF 2.0.');
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error(path.basename(file) + ' has a truncated or mismatched GLB length.');
  let offset = 12, document = null;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4), start = offset + 8;
    if (start + length > bytes.length) throw new Error(path.basename(file) + ' contains an invalid GLB chunk length.');
    if (type === 0x4e4f534a) document = JSON.parse(bytes.subarray(start, start + length).toString('utf8').trim());
    offset = start + length;
  }
  if (!document) throw new Error(path.basename(file) + ' has no JSON document chunk.');
  return { document, bytes };
}
function loadLayer(name) {
  const file = path.join(root, 'body-' + name + '.glb');
  if (!fs.existsSync(file)) throw new Error('Missing anatomy layer: ' + file);
  const size = fs.statSync(file).size;
  if (size < 512 * 1024 || size > 20 * 1024 * 1024) throw new Error(name + ' layer is outside the expected mobile size range: ' + size + ' bytes.');
  const { document } = readGlb(file);
  const nodes = (document.nodes || []).filter(node => node.extras?.humanBody);
  if (nodes.length !== 1) throw new Error(name + ' layer must contain exactly one humanBody part table; found ' + nodes.length + '.');
  const extras = nodes[0].extras.humanBody;
  if (extras.formatVersion !== 1 || extras.layer !== name) throw new Error(name + ' layer has an unsupported humanBody metadata block.');
  if (!Array.isArray(extras.parts) || !Array.isArray(extras.boxes) || extras.parts.length !== extras.boxes.length) throw new Error(name + ' layer part table and bounds do not match.');
  const hasPartAttribute = (document.meshes || []).some(mesh => (mesh.primitives || []).some(primitive => primitive.attributes?._PART !== undefined));
  if (!hasPartAttribute) throw new Error(name + ' layer has no per-vertex _part mapping.');
  return { file, size, document, parts: extras.parts };
}

const skin = loadLayer('skin');
const muscles = loadLayer('muscles');
const skeleton = loadLayer('skeleton');
for (const id of ['FMA322817', 'FMA22984~neutral', 'FMA54319']) {
  if (!skin.parts.includes(id)) throw new Error('Skin layer is missing required external-anatomy part: ' + id);
}
const tendonIds = ['FMA46442', 'FMA54159', 'FMA258847', 'FMA258850', 'FMA264844'];
for (const id of tendonIds) if (!muscles.parts.includes(id)) throw new Error('Muscle layer is missing tendon part: ' + id);
if (muscles.parts.length < 300) throw new Error('Muscle layer part inventory is unexpectedly small.');
if (skeleton.parts.length < 150) throw new Error('Skeleton layer part inventory is unexpectedly small.');

const catalogFile = path.join(root, 'catalog.json');
const catalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
if (catalog.version !== 1 || !Array.isArray(catalog.parts)) throw new Error('Anatomy part catalog has an unsupported format.');
const byId = new Map(catalog.parts.map(part => [part.id, part]));
if (byId.get('FMA322817')?.sensitive !== true) throw new Error('Catalog does not mark male external genital skin as sensitive anatomy.');
if (byId.get('FMA258847')?.kind !== 'tendon') throw new Error('Catalog does not identify tendons independently.');
if (!skeleton.parts.some(id => byId.has(id))) throw new Error('Catalog is missing the skeleton part mapping.');

console.log('Validated coordinated male anatomy layers: ' + skin.parts.length + ' skin entries, ' + muscles.parts.length + ' muscle/tendon entries, ' + skeleton.parts.length + ' skeleton entries; external anatomy and five tendon parts are present.');
