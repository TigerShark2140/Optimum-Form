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
