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
  assert.match(viewer, /selectAnatomyAt\(event\.clientX,event\.clientY\)/);
  assert.match(viewer, /selectAnatomyAt\(touch\.clientX,touch\.clientY\)/);
});

test("layered anatomy announces readiness and is included in the refreshed offline shell", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  const worker = await read("../service-worker.js");
  assert.match(viewer, /type:'optimum-anatomy-ready'/);
  assert.match(worker, /optimum-form-shell-v253/);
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
  assert.match(shared, /3D anatomy ready · Selected:/);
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

test("anatomy load errors remain readable on narrow screens and reach the parent app", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  const styles = await read("../anatomy-lab-v2/src/styles.css");
  assert.match(viewer, /type:'optimum-anatomy-error',error:detail/);
  assert.match(shared, /optimum-anatomy-error/);
  assert.match(shared, /The 3D anatomy could not load:/);
  assert.match(shared, /const handleLoad = \(\) =>/);
  assert.match(shared, /viewerStatus\.startsWith\("Ready"\)/);
  assert.match(shared, /if \(!messageListening\)/);
  assert.match(shared, /loadButton\.removeEventListener\("click", handleLoad\)/);
  assert.match(styles, /overflow-wrap:anywhere/);
  assert.match(styles, /word-break:break-word/);
});

test("offline shell caches all anatomy viewer runtime and generated model assets", async () => {
  const worker = await read("../service-worker.js");
  for (const asset of [
    "./assets/vendor/three/three.core.js",
    "./assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
    "./assets/vendor/three/examples/jsm/controls/OrbitControls.js",
    "./assets/vendor/meshoptimizer/meshopt_decoder.mjs",
    "./assets/anatomy/body-skin.glb",
    "./assets/anatomy/body-muscles.glb",
    "./assets/anatomy/body-skeleton.glb"
  ]) assert.ok(worker.includes(asset), "Missing offline anatomy asset: " + asset);
});


test("individual anatomy picking targets the explicitly selected layer", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  assert.match(viewer, /let selectionTarget=null/);
  assert.match(viewer, /if\(input.checked&&layer!=='underwear'\)selectionTarget=layer/);
  assert.match(viewer, /let target=selectionTarget/);
  assert.match(viewer, /layers\[target\]\.traverse/);
  assert.doesNotMatch(viewer, /frontLayer=priority\.find/);
});

test("embedded anatomy viewer uses the taller canvas-only model screen", async () => {
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  const styles = await read("../anatomy-lab-v2/src/styles.css");
  assert.match(shared, /embeddedHeight[\s\S]*562 : 502/);
  assert.match(styles, /html\.embedded-viewer #scene[\s\S]*flex:1 1 auto/);
});


test("embedded anatomy viewer hides its internal controls and app navigation", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  const styles = await read("../anatomy-lab-v2/src/styles.css");
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  assert.match(viewer, /classList\.toggle\('embedded-viewer'/);
  assert.ok(shared.includes("anatomy-lab-v2/index.html?embed=1"));
  assert.match(styles, /html\.embedded-viewer \.brand,[\s\S]*html\.embedded-viewer \.footer/);
  assert.match(viewer, /lastPickAt=-Infinity;[\s\S]*?const layer=message\.layer/);
  assert.match(styles, /html\.embedded-viewer \.layers,html\.embedded-viewer \.tools \{ display:none!important/);
  assert.match(shared, /embeddedHeight[\s\S]*562 : 502/);
});

test("anatomy picking handles iOS pointer capture and reports selected structures", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  assert.match(viewer, /window\.addEventListener\('pointerup',[\s\S]*?\},true\)/);
  assert.match(viewer, /window\.addEventListener\('pointercancel'/);
  assert.match(viewer, /window\.addEventListener\('pointerdown',[\s\S]*?\},true\)/);
  assert.doesNotMatch(viewer.match(/window\.addEventListener\('pointerdown',[\s\S]*?\},true\)/)?.[0]||'', /selectAnatomyAt/);
  assert.match(viewer, /window\.addEventListener\('touchstart',[\s\S]*?\},true\)/);
  assert.doesNotMatch(viewer.match(/window\.addEventListener\('touchstart',[\s\S]*?\},true\)/)?.[0]||'', /selectAnatomyAt/);
  assert.match(viewer, /window\.addEventListener\('touchend'/);
  assert.match(viewer, /window\.addEventListener\('touchcancel'/);
  assert.match(viewer, /selectAnatomyAt\(touch\.clientX,touch\.clientY\)/);
  assert.match(viewer, /selectAnatomyAt\(event\.clientX,event\.clientY\)/);
  assert.doesNotMatch(viewer, /if\(!target\)\{visibility\.muscles=true/);
  assert.match(viewer, /reportPick\(\{target,hitCount:hits\.length,selected:\{id:partId,name/);
  assert.match(viewer, /highlightSelectedPart\(mesh,partId\)/);
  assert.match(viewer, /type:'optimum-anatomy-pick-debug'/);
  assert.match(viewer, /data\[at\]=38;data\[at\+1\]=145;data\[at\+2\]=255/);
  assert.match(viewer, /skeletonLayer=buildLayer/);
  assert.match(viewer, /clearSelectionHighlight/);
  assert.match(viewer, /meshCount:visible.length/);
  assert.match(viewer, /function reportPick\(detail\)/);
  assert.match(viewer, /optimum-anatomy-selection/);
  assert.match(viewer, /target===\x27skeleton\x27&&kind!==\x27bone\x27/);
});

test("the original anatomy layer and view controls are used directly on the app page", async () => {
  const centre = await read("../src/modules/anatomy-centre.js");
  const shared = await read("../src/modules/shared-anatomy-viewer.js");
  const styles = await read("../anatomy-lab-v2/src/styles.css");
  for (const control of ['data-layer="underwear"', 'data-layer="muscles"', 'data-layer="skeleton"', 'data-preset="muscles"', 'data-view="front"', 'id="allLayers"', 'id="autoRotate"', 'id="resetView"', 'id="explode"']) {
    assert.ok(centre.includes(control), "Missing original anatomy control: " + control);
  }
  for (const method of ["setLayer(layer, enabled)", "setPreset(preset)", "showAllLayers()", "setView(view)", "setAutoRotate(enabled)", "setExplode(value)", "resetView()"]) {
    assert.ok(shared.includes(method), "Shared viewer does not invoke original control: " + method);
  }
  assert.match(styles, /html\.embedded-viewer \.layers,html\.embedded-viewer \.tools \{ display:none!important/);
  assert.match(centre, /viewerApi\?\.setLayer/);
  assert.match(centre, /viewerApi\?\.setPreset/);
  assert.match(centre, /viewerApi\?\.setView/);
});


test("default underwear uses a concealed skin surface, a groin continuity bridge, and blue boxer-briefs", async () => {
  const viewer = await read("../anatomy-lab-v2/src/main.js");
  const centre = await read("../src/modules/anatomy-centre.js");
  assert.match(viewer, /underwearLayer=buildLayer\(skinGltf\.scene,'skin','underwear','underwear',layers\.underwear,\{briefs:briefsUniforms\}\)/);
  assert.match(viewer, /mode==='underwear'[\s\S]*FMA54319/);
  assert.match(viewer, /vBriefWorld/);
  assert.match(viewer, /diffuseColor\.rgb = vec3\(0\.035, 0\.24, 0\.72\)/);
  assert.match(viewer, /briefsUniforms\.set\(center\.x,bodyWidth\*\.48,briefHem,briefTop\)/);
  assert.doesNotMatch(viewer, /const makeGarment=/);
  assert.doesNotMatch(viewer, /new THREE\.ShapeGeometry\(makeLegShape/);
  assert.match(viewer, /underwearExternalGenitalHidden:!underwearLayer\.state\.sensitive\.externalGenitalSkin/);
  assert.match(viewer, /buildGroinSkinBridge\(underwearLayer,briefsUniforms\)/);
  assert.match(viewer, /underwearSkinBridge: Boolean\(groinSkinBridge\)/);
  assert.match(viewer, /FMA322817/);
  assert.match(viewer, /float briefBottom = mix\(briefs\.z, briefs\.z - \(briefs\.w - briefs\.z\) \* 0\.95/);
  assert.match(viewer, /if\(layer==='skin'&&message\.enabled\)visibility\.underwear=false/);
  assert.match(centre, /blue boxer-briefs/);
  assert.match(centre, /otherLayer\.checked = false/);
});
