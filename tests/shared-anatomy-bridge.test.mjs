import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("layered anatomy reports the exact selected structure to its embedding app", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  assert.match(viewer, /type:'optimum-anatomy-selection'/);
  assert.match(viewer, /id:partId/);
  assert.match(viewer, /kind:part\?\.kind/);
  assert.match(viewer, /system:part\?\.system/);
  assert.match(viewer, /region:part\?\.region/);
  assert.match(viewer, /side:part\?\.side/);
  assert.match(viewer, /layer:mesh\.userData\.layer/);
  assert.match(viewer, /window\.location\.origin/);
});

test("layered anatomy announces readiness and is included in the refreshed offline shell", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  const worker = await read("../service-worker.js");
  assert.match(viewer, /type:'optimum-anatomy-ready'/);
  assert.match(worker, /optimum-form-shell-v206/);
  assert.match(worker, /\.\/anatomy-lab-v2\/src\/main\.js/);
});
