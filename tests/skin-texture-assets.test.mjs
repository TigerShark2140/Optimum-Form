import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetRoot = path.join(root, "optimum-3d-editor");
const manifestPath = path.join(assetRoot, "assets/skin-textures/skin-textures.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

test("skin texture manifest contains exactly twenty CC0 maps for each base model", () => {
  assert.equal(manifest.version, 1);
  assert.deepEqual(manifest.count, { male: 20, female: 20 });
  assert.deepEqual(manifest.default, { male: null, female: null });
  assert.equal(manifest.textures.length, 40);
  for (const sex of ["male", "female"]) {
    const rows = manifest.textures.filter(item => item.sex === sex);
    assert.equal(rows.length, 20);
    assert.equal(new Set(rows.map(item => item.id)).size, 20);
  }
});

test("every bundled map is local WebP with verified dimensions, provenance, and SHA-256", async () => {
  for (const item of manifest.textures) {
    assert.equal(item.license, "CC0", item.id);
    assert.equal(item.format, "webp", item.id);
    assert.deepEqual(item.dimensions, [2048, 2048], item.id);
    assert.ok(item.source_repository && item.source_commit && item.source_material_path, item.id);
    assert.match(item.source_texture_sha256, /^[a-f0-9]{64}$/i, item.id);
    assert.match(item.bundled_texture_sha256, /^[a-f0-9]{64}$/i, item.id);
    assert.ok(item.path.startsWith(`assets/skin-textures/${item.sex}/`), item.id);
    assert.ok(!/^https?:/i.test(item.path), item.id);
    const file = path.join(assetRoot, item.path);
    assert.ok((await stat(file)).size > 1000, item.id);
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF", item.id);
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP", item.id);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.bundled_texture_sha256, item.id);
  }
});
