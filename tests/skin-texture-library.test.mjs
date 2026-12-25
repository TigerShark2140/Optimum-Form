import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createSkinTextureLibrary } from "../optimum-3d-editor/src/skin-texture-library.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetRoot = path.join(root, "optimum-3d-editor");
const manifest = JSON.parse(await readFile(path.join(assetRoot, "assets/skin-textures/skin-textures.json"), "utf8"));

test("the offline skin library contains exactly twenty verified CC0 maps per body type", () => {
  assert.deepEqual(manifest.count, { male: 20, female: 20 });
  assert.equal(manifest.textures.length, 40);
  assert.deepEqual(manifest.default, { male: null, female: null });
  for (const sex of ["male", "female"]) {
    const rows = manifest.textures.filter(item => item.sex === sex);
    assert.equal(rows.length, 20);
    assert.equal(new Set(rows.map(item => item.id)).size, 20);
  }
});

test("every skin map is bundled locally, WebP encoded, and checksum verified", async () => {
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
    const info = await stat(file);
    assert.ok(info.size > 1000, item.id);
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF", item.id);
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP", item.id);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.bundled_texture_sha256, item.id);
  }
});

test("posing bodies can switch to a local skin map and restore the procedural default", async () => {
  const loader = await readFile(path.join(assetRoot, "src/posing-body-loader.js"), "utf8");
  assert.match(loader, /setSkinTexture\(texture = null\)/);
  assert.match(loader, /texture\.colorSpace = THREE\.SRGBColorSpace/);
  assert.match(loader, /texture\.wrapS = texture\.wrapT = THREE\.ClampToEdgeWrapping/);
  assert.match(loader, /skinMaterial\.map = texture/);
  assert.match(loader, /skinMaterial\.color\.setHex\(0xffffff\)/);
  assert.match(loader, /skinMaterial\.map = skinTexture/);
  assert.match(loader, /skinMaterial\.color\.setHex\(defaultSkinTint\)/);
});


test("skin texture library lists and applies local maps while restoring the procedural default", async () => {
  const loaded = [];
  const loader = {
    async loadAsync(url) {
      loaded.push(url);
      return { url, disposed: false, dispose() { this.disposed = true; } };
    }
  };
  const library = createSkinTextureLibrary({
    loader,
    fetcher: async () => ({ ok: true, json: async () => manifest })
  });
  const options = await library.list("female");
  assert.equal(options.length, 20);
  const body = { texture: "default", setSkinTexture(value) { this.texture = value || "default"; } };
  const selected = options[0];
  assert.equal(await library.apply(body, "female", selected.id), true);
  assert.equal(library.current("female"), selected.id);
  assert.match(body.texture.url, /female-/);
  assert.equal(loaded.length, 1);
  await library.apply(body, "female", null);
  assert.equal(body.texture, "default");
  assert.equal(library.current("female"), null);
  await library.apply(body, "female", selected.id);
  assert.equal(loaded.length, 1, "a previously loaded local texture should be reused from cache");
  library.dispose();
});

test("skin texture library ignores stale selections when a user changes texture quickly", async () => {
  const options = manifest.textures.filter(item => item.sex === "male").slice(0, 2);
  const resolvers = new Map();
  const loader = {
    loadAsync(url) {
      return new Promise(resolve => resolvers.set(url, resolve));
    }
  };
  const library = createSkinTextureLibrary({
    loader,
    fetcher: async () => ({ ok: true, json: async () => manifest })
  });
  const body = { texture: null, setSkinTexture(value) { this.texture = value; } };
  const firstUrl = new URL("../" + options[0].path, new URL("../optimum-3d-editor/src/skin-texture-library.js", import.meta.url)).href;
  const secondUrl = new URL("../" + options[1].path, new URL("../optimum-3d-editor/src/skin-texture-library.js", import.meta.url)).href;
  const first = library.apply(body, "male", options[0].id);
  const second = library.apply(body, "male", options[1].id);
  await new Promise(resolve => setImmediate(resolve));
  resolvers.get(secondUrl)({ id: options[1].id, dispose() {} });
  assert.equal(await second, true);
  resolvers.get(firstUrl)({ id: options[0].id, dispose() {} });
  assert.equal(await first, false);
  assert.equal(body.texture.id, options[1].id);
  assert.equal(library.current("male"), options[1].id);
  library.dispose();
});
