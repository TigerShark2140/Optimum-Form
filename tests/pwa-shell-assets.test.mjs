import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("the installed page stylesheet is included at the exact URL in the offline app shell", async () => {
  const [html, worker] = await Promise.all([
    read("../index.html"),
    read("../service-worker.js")
  ]);
  const stylesheet = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  const shellMatch = worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(stylesheet, "The app must declare its stylesheet URL");
  assert.ok(shellMatch, "The service worker must declare an offline app shell");
  const shell = new Set(JSON.parse("[" + shellMatch[1] + "]"));
  assert.ok(shell.has("./index.html"), "The app entry page must be precached");
  assert.ok(shell.has(stylesheet), "The exact stylesheet URL used by the page must be precached");
  for (const asset of [
    "./assets/anatomy/anatomy-male.glb",
    "./assets/vendor/three/three.module.js",
    "./assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
    "./assets/vendor/three/examples/jsm/controls/OrbitControls.js",
    "./assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
    "./assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js"
  ]) assert.ok(shell.has(asset), `The 3D viewer asset must be precached: ${asset}`);
});
