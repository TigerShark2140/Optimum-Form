import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Anatomy Centre has five connected tabs and a single persistent shared viewer", async () => {
  const centre = await read("../src/modules/anatomy-centre.js");
  const app = await read("../src/app.js");
  const html = await read("../index.html");
  assert.equal((centre.match(/mountSharedAnatomyViewer\(/g) || []).length, 1);
  assert.ok(centre.indexOf('data-anatomy-tab="atlas"') < centre.indexOf('class="anatomy-centre-model"'));
  assert.match(centre, /aria-controls="anatomy-panel-atlas"/);
  assert.match(centre, /aria-labelledby="anatomy-tab-atlas"/);
  assert.match(centre, /ArrowRight/);
  assert.match(centre, /ArrowLeft/);
  assert.ok(centre.includes('event.key === "Home"'));
  assert.ok(centre.includes('event.key === "End"'));
  for (const tab of ["atlas", "recovery", "rehabilitation", "training", "more"]) {
    assert.match(centre, new RegExp('data-anatomy-tab="' + tab + '"'));
    assert.match(centre, new RegExp('data-anatomy-panel="' + tab + '"'));
  }
  assert.match(centre, /renderMuscleRecovery\(panelRoots\.recovery, \{ sharedViewer: true \}\)/);
  assert.match(centre, /renderRehabilitationCentre\(panelRoots\.rehabilitation, \{ sharedViewer: true \}\)/);
  assert.match(centre, /renderMuscleTrainingFinder\(panelRoots\.training, \{ sharedViewer: true \}\)/);
  assert.match(centre, /optimum-anatomy-selection/);
  assert.match(app, /name = "anatomy-centre"/);
  assert.match(html, /data-template="anatomy-centre"/);
});

test("legacy anatomy entry points open the corresponding Anatomy Centre tab", async () => {
  const app = await read("../src/app.js");
  assert.match(app, /\["anatomy-atlas", "muscle-recovery", "rehabilitation"\]/);
  assert.match(app, /name === "muscle-recovery" \? "recovery"/);
  assert.match(app, /name === "rehabilitation" \? "rehabilitation"/);
});

test("recovery, rehabilitation and training consume shared selections without mounting another viewer", async () => {
  const recovery = await read("../src/modules/muscle-recovery.js");
  const rehab = await read("../src/modules/rehabilitation-centre.js");
  const finder = await read("../src/modules/muscle-training-finder.js");
  assert.match(recovery, /options\.sharedViewer/);
  assert.match(recovery, /optimum-anatomy-selection/);
  assert.match(rehab, /renderMuscleTrainingFinder\(root\.querySelector\("#muscle-training-finder-root"\), options\)/);
  assert.match(rehab, /rehab-selected-anatomy/);
  assert.match(rehab, /selectedAnatomy/);
  assert.match(rehab, /optimum-anatomy-selection/);
  assert.match(finder, /options\.sharedViewer/);
  assert.match(finder, /optimum-anatomy-selection/);
});

test("Anatomy Centre keeps the model visible above its tab panels on small screens", async () => {
  const css = await read("../styles/anatomy-atlas.css");
  assert.match(css, /\.anatomy-centre-model/);
  assert.match(css, /\.anatomy-centre-model \.muscle-model-stage \{[\s\S]*?height:auto;[\s\S]*?min-height:0;[\s\S]*?overflow:visible;/, "shared viewer parent must expand to the iframe height instead of clipping it");
  assert.match(css, /\.anatomy-centre-panel\[hidden\]/);
  assert.match(css, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(css, /\.rehab-training-finder-section \{ display:none/);
});


test("shared anatomy viewer uses the 30% taller model display and original page-level controls", async () => {
  const viewer = await read("../src/modules/shared-anatomy-viewer.js");
  assert.match(viewer, /matches \? 1083 : 966/);
  assert.match(viewer, /frame\.style\.cssText = `display:block;width:100%;height:\$\{embeddedHeight\}px/);
  assert.match(viewer, /setLayer\(layer, enabled\)/);
  assert.match(viewer, /setPreset\(preset\)/);
  assert.match(viewer, /clickOriginal\("#allLayers"\)/);
  assert.match(viewer, /setAutoRotate\(enabled\)/);
  assert.match(viewer, /setOriginalRange\("explode", value\)/);
  const centre = await read("../src/modules/anatomy-centre.js");
  for (const control of ['class="layers panel anatomy-page-layers"', 'class="tools panel anatomy-page-tools"', 'data-layer="muscles"', 'data-preset="muscles"', 'data-view="front"', 'id="allLayers"', 'id="autoRotate"', 'id="resetView"', 'id="explode"']) {
    assert.ok(centre.includes(control), "Missing original page-level control: " + control);
  }
  assert.doesNotMatch(centre, /anatomy-control-widgets|anatomy-layer-widget|anatomy-view-widget/);
  assert.match(centre, /viewerApi\?\.setLayer/);
  assert.match(centre, /viewerApi\?\.setView/);
  assert.match(centre, /viewerApi\?\.setExplode/);
});
