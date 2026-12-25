import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

 test("Optimum Form service worker only removes its own obsolete caches", async () => {
  const worker = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");
  assert.match(worker, /keys\.filter\(\(key\) => key\.startsWith\("optimum-form-shell-"\) && key !== CACHE_NAME\)/);
  assert.doesNotMatch(worker, /keys\.filter\(\(key\) => key !== CACHE_NAME\)/);
 });

test("service worker waits for client claiming during activation", async () => {
 const worker = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");
 assert.match(worker, /event\.waitUntil\(Promise\.all\(\[[\s\S]*self\.clients\.claim\(\)[\s\S]*\]\)\)/);
});

test("3D Editor requests refresh from network but fall back to cached files offline", async () => {
 const worker = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");
 const start = worker.indexOf('if (requestUrl.pathname.includes("/optimum-3d-editor/"))');
 const end = worker.indexOf("\n  }", start);
 assert.ok(start >= 0 && end > start, "editor request handler must exist");
 const handler = worker.slice(start, end);
 assert.match(handler, /fetch\(event\.request\)/);
 assert.match(handler, /caches\.match\(event\.request\)/);
 assert.match(handler, /networkFetch\.catch\(/);
 assert.doesNotMatch(handler, /event\.respondWith\(fetch\(event\.request\)\)/);
});

test("service worker precaches the local 40-map skin manifest and every texture", async () => {
 const worker = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");
 assert.match(worker, /optimum-form-shell-v254/);
 assert.match(worker, /optimum-3d-editor\/assets\/skin-textures\/skin-textures\.json/);
 assert.match(worker, /optimum-3d-editor\/src\/skin-texture-library\.js/);
 assert.match(worker, /optimum-3d-editor\/src\/posing-body-loader\.js/);
 assert.match(worker, /skin-texture-library\\.js\\?v=1/);
 assert.match(worker, /posing-body-loader\\.js\\?v=23/);
 assert.match(worker, /optimum-3d-editor\/src\/main\.js\?v=519/);
 assert.match(worker, /optimum-3d-editor\/src\/appearance-renderer\.js\?v=29/);
 assert.match(worker, /optimum-3d-editor\/src\/female-skin-weight-transfer\.js\?v=4/);
 assert.match(worker, /optimum-3d-editor\/src\/control-centre-colours\.js\?v=2/);
 assert.match(worker, /const SKIN_TEXTURE_MANIFEST/);
 assert.match(worker, /manifest\.textures\s*\|\|\s*\[\]/);
 assert.match(worker, /map\(item\s*=>\s*"\.\/optimum-3d-editor\/"\s*\+\s*item\.path\)/);
 assert.match(worker, /await cache\.addAll\(skinTextureUrls\)/);
});
