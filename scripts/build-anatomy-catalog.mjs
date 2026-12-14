import fs from 'node:fs';
import path from 'node:path';

const sourceDir = process.argv[2];
const outputFile = process.argv[3];
if (!sourceDir || !outputFile) throw new Error('Usage: node build-anatomy-catalog.mjs <source-dir> <output-file>');

const parts = new Map();
for (const layer of ['skin', 'muscles', 'skeleton']) {
  const file = path.join(sourceDir, layer + '.ts');
  const source = fs.readFileSync(file, 'utf8');
  const declaration = source.indexOf('const data: CatalogData =');
  const start = source.indexOf('{', declaration);
  const end = source.lastIndexOf('};');
  if (declaration < 0 || start < 0 || end < start) throw new Error('Could not parse catalog source: ' + file);
  const data = JSON.parse(source.slice(start, end + 1));
  if (!Array.isArray(data.parts)) throw new Error('Catalog has no parts array: ' + file);
  for (const part of data.parts) {
    parts.set(part.id, {
      id: part.id,
      name: part.name,
      system: part.system,
      kind: part.kind,
      side: part.side || 'midline',
      region: part.region || '',
      sensitive: Boolean(part.sensitive),
      description: part.description || ''
    });
  }
}
fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, JSON.stringify({ version: 1, parts: [...parts.values()] }));
console.log('Built anatomy catalog with ' + parts.size + ' named structures.');
