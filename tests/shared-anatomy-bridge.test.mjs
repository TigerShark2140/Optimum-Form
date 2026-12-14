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
  assert.match(worker, /optimum-form-shell-v218/);
  assert.match(worker, /\.\/anatomy-lab-v2\/src\/main\.js/);
});

test("Recovery Map and Muscle Training Finder mount the shared atlas instead of the legacy viewer", async () => {
  const recovery = await read("../src/modules/muscle-recovery.js");
  const finder = await read("../src/modules/muscle-training-finder.js");
  const rehab = await read("../src/modules/rehabilitation-centre.js");
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  assert.match(recovery, /mountSharedAnatomyViewer\(root/);
  assert.match(finder, /mountSharedAnatomyViewer\(root/);
  assert.match(rehab, /renderMuscleTrainingFinder/);
  assert.match(shared, /anatomy-lab-v2\/index\.html/);
  assert.match(shared, /optimum-anatomy-selection/);
});

test("Recovery status colours flow into the one shared anatomy muscle layer", async () => {
  const recovery = await read("../src/modules/muscle-recovery.js");
  const centre = await read("../src/modules/anatomy-centre.js");
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  assert.match(recovery, /regions:regions\.map\(region=>\(\{id:region\.id,status:region\.status,color:region\.color\}\)\)/);
  assert.match(recovery, /if\(options\.sharedViewer\)emitHighlights\(\)/);
  assert.match(centre, /optimum-muscle-highlights-change/);
  assert.match(centre, /optimum-anatomy-recovery-highlights/);
  assert.match(shared, /send\(message\)/);
  assert.match(viewer, /recoveryRegionForPart/);
  assert.match(viewer, /applyRecoveryHighlights\(Boolean\(message\.enabled\),message\.regions\|\|\[\]\)/);
  assert.match(shared, /optimum-anatomy-reset-view/);
  assert.match(viewer, /optimum-anatomy-reset-view/);
  assert.doesNotMatch(viewer, /frame\.contentWindow\.location\.reload\(\)/);
});
