import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const editorRoot = new URL("../optimum-3d-editor/", import.meta.url);
const moduleSource = readFileSync(new URL("src/external-anatomy.js", editorRoot), "utf8");
const editorHtml = readFileSync(new URL("index.html", editorRoot), "utf8");
const editorMain = readFileSync(new URL("src/main.js", editorRoot), "utf8");
const maleSkinSource = readFileSync(new URL("src/male-skin.js", editorRoot), "utf8");
const continuousMaleSkinSource = readFileSync(new URL("src/male-skin-continuous.js", editorRoot), "utf8");

test("retired resting and erect anatomy presets are removed while the hidden compatibility selector keeps only neutral and Legacy 1", () => {
  const start = editorHtml.indexOf('id="external-anatomy-preset"');
  const selector = editorHtml.slice(start, editorHtml.indexOf("</select>", start));
  assert.match(selector, /value="none" selected/);
  assert.match(selector, /hidden aria-hidden="true"/);
  assert.deepEqual([...selector.matchAll(/value="([^"]+)"/g)].map(match=>match[1]), ["none","legacy-1"]);
  assert.doesNotMatch(selector, /rest-|erect-/);
  assert.match(selector, /value="legacy-1"/);
  assert.match(editorHtml, /<select id="parts-target"><option value="none" selected><\/option>|<select id="parts-target"><option value="none" selected>/);
  assert.match(editorHtml, /<option value="external">External anatomy/);
  assert.match(editorHtml, /<option value="legacy-1">Legacy 1/);
  for (const preset of ["rest-small","rest-medium","rest-large","erect-small","erect-medium","erect-large"]) assert.ok(moduleSource.includes(`"${preset}"`));
});

test("each preset is a single replaceable assembly with both testes and a shared pelvic socket", () => {
  assert.match(moduleSource, /assembly\.name="Male external anatomy/);
  assert.match(moduleSource, /contains:\["shaft","glans","corona","scrotal-envelope","paired-testes"\]/);
  assert.match(moduleSource, /attachmentSocket:\{name:"male-pelvic-external-anatomy"/);
  assert.match(moduleSource, /interchangeable:true/);
});

test("Model Parts replaces the retired optional anatomy widget and keeps Legacy 1 attachable", () => {
  assert.doesNotMatch(editorHtml, /data-widget-id="parts-library"/);
  assert.match(editorHtml, /<div hidden aria-hidden="true"><select id="model-part-library"/);
  assert.match(editorHtml, /<label>Genitalia<select id="viewer-part-genitalia"/);
  assert.match(editorHtml, /id="model-part-library"/);
  assert.doesNotMatch(editorHtml, /data-widget-id="external-anatomy"/);
  assert.doesNotMatch(editorHtml, /data-widget-id="interchangeable-assembly"/);
  assert.doesNotMatch(editorHtml, /id="external-anatomy-remove"/);
  assert.doesNotMatch(editorHtml, /id="external-anatomy-restore"/);
  assert.match(editorMain, /buildExternalAnatomy\(THREE,externalAnatomyRoot,preset\)/);
  assert.match(editorMain, /if\(preset!=="none"&&preset!=="legacy-1"\)/);
  assert.match(editorMain, /externalAnatomyRoot\.visible=parts/);
  assert.match(editorMain, /rigPanel\.hidden=parts/);
  assert.match(editorMain, /\$\("#external-anatomy-remove"\)\?\.addEventListener/);
  assert.match(editorMain, /\$\("#external-anatomy-restore"\)\?\.addEventListener/);
});


test("external anatomy uses detailed skin surfaces and a separately coloured glans", () => {
  assert.match(moduleSource, /makeSkinMaps/);
  assert.match(moduleSource, /const noise=/);
  assert.match(moduleSource, /const radiusAt=/);
  assert.match(moduleSource, /const base=\.78\+\.14\*smooth\(0,\.34,t\)/);
  assert.match(moduleSource, /const terminal=1-smooth\(\.80,1,t\)/);
  assert.match(moduleSource, /return Math\.max\(\.0001,\(base\+corona\)\*terminal\)/);
  assert.match(moduleSource, /assemblyVersion:5,presetId/);
  assert.match(moduleSource, /axialSegments=96/);
  assert.match(moduleSource, /const surfaceFolds=1\+\.0032/);
  assert.match(moduleSource, /Subtle scrotal median raphe/);
  assert.match(moduleSource, /bumpScale:\.00034/);
  assert.doesNotMatch(moduleSource, /Math\.sin\(x\*\.021/);
  assert.match(moduleSource, /buildShaftGeometry/);
  assert.match(moduleSource, /const glansLength=radius\*3\.15/);
  assert.match(moduleSource, /radialSegments=112,axialSegments=96/);
  assert.match(moduleSource, /const pairedFullness=1\+\.40\*lobeLeft\+\.42\*lobeRight/);
  assert.match(moduleSource, /const medianCleft=1-\.42/);
  assert.doesNotMatch(moduleSource, /new THREE\.TorusGeometry\(radius\*1\.08/);
  assert.match(moduleSource, /buildGlansGeometry/);
  assert.match(moduleSource, /makePairedTestesGeometry/);
  assert.match(moduleSource, /Paired testes · contained within scrotal envelope/);
  assert.match(moduleSource, /External urethral meatus/);
  assert.match(moduleSource, /const pairedFullness=1\+\.40/);
  assert.match(moduleSource, /const medianCleft=1-\.42/);
  assert.match(moduleSource, /Glans · distinct natural coloration/);
  assert.match(moduleSource, /glans:makeSkinMaps\(THREE,0xc98278/);
  assert.match(moduleSource, /convertLinearToSRGB/);
  assert.match(moduleSource, /scrotal:makeSkinMaps/);
  assert.match(moduleSource, /scrotalColor:/);
  assert.doesNotMatch(moduleSource, /Root transition/);
  assert.match(moduleSource, /bumpMap:skinMaps\.bump/);
  assert.match(moduleSource, /const size=1024/);
  assert.match(moduleSource, /roughness:make\(roughCanvas,THREE\.NoColorSpace\)/);
  assert.match(moduleSource, /bump:make\(bumpCanvas,THREE\.NoColorSpace\)/);
  assert.match(moduleSource, /roughnessMap:glansMaps\.roughness/);
  assert.match(moduleSource, /bumpMap:scrotalMaps\.bump/);
  assert.match(moduleSource, /clearcoatRoughness:\.82/);
  assert.match(moduleSource, /indices\.push\(a,a\+1,b,b,a\+1,b\+1\)/);
});

test("all editor control groups are collapsible and rearrangeable, with no poses in Apparel", () => {
  assert.equal((editorHtml.match(/<details class="group group-widget"/g) || []).length, 13);
  assert.equal((editorHtml.match(/data-widget-id=/g) || []).length, 13);
  assert.match(editorHtml, /\.panel\[hidden\]\{display:none!important\}/);
  assert.match(editorHtml, /widget-drag-handle/);
  assert.match(editorHtml, /pointermove/);
  assert.match(editorHtml, /localStorage\.setItem\(storagePrefix/);
  const apparelStart = editorHtml.indexOf('id="apparel-panel"');
  const apparelEnd = editorHtml.indexOf("</aside>", apparelStart);
  assert.ok(apparelStart >= 0 && apparelEnd > apparelStart);
  assert.doesNotMatch(editorHtml.slice(apparelStart, apparelEnd), /data-pose=/);
});

test("apparel placement supports direct 3D dragging, axis transforms and saved per-preset state", () => {
  for (const id of ["apparel-transform-mode", "apparel-position-x", "apparel-position-y", "apparel-position-z", "apparel-rotation-x", "apparel-rotation-y", "apparel-rotation-z", "apparel-scale", "apparel-placement-save", "apparel-placement-reset", "apparel-placement-status"]) {
    assert.ok(editorHtml.includes(`id="${id}"`), `missing placement control: ${id}`);
  }
  assert.match(editorMain, /intersectObject\(externalAnatomyRoot,true\)/);
  assert.match(editorMain, /optimum-3d-editor-apparel-placement-v1:/);
  assert.match(editorMain, /localStorage\.setItem\(placementKey/);
  assert.match(editorMain, /applySavedPlacement\(\)/);
  assert.match(editorMain, /canvas\.addEventListener\("pointerdown",beginApparelDrag,true\)/);
  assert.match(editorMain, /externalAnatomyRoot\.rotation\[axis\]/);
  assert.match(editorMain, /externalAnatomyRoot\.scale\.setScalar/);
});


test("Original Naked Skin silhouettes are no longer selectable in Parts & Apparel", () => {
  for (let i=1;i<=6;i++) assert.ok(!editorHtml.includes(`value="original-${i}"`));
  assert.match(moduleSource, /buildOriginalAppearanceAnatomy/);
  assert.match(moduleSource, /Original base/);
  assert.match(moduleSource, /Original shaft/);
  assert.match(moduleSource, /Original glans/);
  assert.match(moduleSource, /presetId\.startsWith\("original-"\)/);
});


test("Legacy 1 reuses the original skinned source regions as independently editable pelvis anatomy", () => {
  assert.ok(editorHtml.includes('value="legacy-1"'));
  assert.match(editorHtml, /Legacy 1 · Average Size/);
  assert.match(editorMain, /import \{ buildMaleSkin \} from/);
  assert.match(editorMain, /legacySectionKeys=\["legacy-1-shaft","legacy-1-glans"\]/);
  assert.match(editorMain, /legacyAnatomyRoot\.attach\(section\)/);
  assert.match(editorMain, /legacySkinnedMeshes\.every\(mesh=>mesh\.skeleton===skinSkeleton\)/);
  assert.match(editorMain, /integratedSkinLayer:false,interchangeable:true,neutralBaseFallback:false/);
  assert.match(editorMain, /if\(preset==="none"\)/);
  assert.match(editorMain, /externalAnatomyAttached=legacyAnatomyRoot\.children\.length>0/);
  assert.match(editorMain, /syncLegacyPelvicSurfaceVisibility\(\)/);
  assert.match(maleSkinSource, /FMA322817/);
  assert.match(maleSkinSource, /FMA54319/);
  assert.match(maleSkinSource, /legacy-1-glans/);
  assert.match(maleSkinSource, /legacy-1-shaft/);
  assert.match(maleSkinSource, /glansMaterial/);
  assert.match(continuousMaleSkinSource, /const excluded=new Set\(\["neutral-pelvis-base"\]\)/);
  assert.match(continuousMaleSkinSource, /delete source\.sections\[key\]/);
});
