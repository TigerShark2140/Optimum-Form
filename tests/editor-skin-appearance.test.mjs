import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Task 8 skin-tone palette is available for Male and Female in model and Parts workspaces", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  const main = await read("../optimum-3d-editor/src/main.js");
  const loader = await read("../optimum-3d-editor/src/posing-body-loader.js");
  for (const [widget, sex] of [
    ["appearance-male-model", "male"], ["appearance-female-model", "female"],
    ["appearance-male-parts", "male"], ["appearance-female-parts", "female"]
  ]) {
    const start = html.indexOf('data-widget-id="' + widget + '"');
    assert.notEqual(start, -1, "Missing appearance widget " + widget);
    const end = html.indexOf("</details>", start);
    const block = html.slice(start, end);
    assert.match(block, new RegExp('data-appearance-kind="skinTone" data-appearance-sex="' + sex + '"'));
    assert.equal((block.match(/<option value="#[0-9a-f]{6}">/gi) || []).length >= 8, true);
  }
  assert.match(options, /skinTone:"#c9917c"/);
  assert.match(options, /skinTone:"#d9a18d"/);
  assert.match(options, /optimum-appearance-change/);
  assert.match(main, /body\.surfaceMaterials\?\.skin\?\.color\?\.set\(selection\.skinTone\)/);
  assert.match(main, /modelEditCopies\.get\(source\)/);
  assert.match(main, /"skinTone","nippleColor","vaginalSlitColor","penisHeadColor"/);
  assert.match(loader, /surfaceMaterials: \{ skin: skinMaterial, nipple: nippleMaterial, vaginalSlit: femaleVaginalDetailMaterial \}/);
});

test("Task 8 shadow switch persists and toggles renderer shadow maps", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(html, /id="editor-shadows-toggle"/);
  assert.match(main, /renderer\.shadowMap\.enabled=active/);
  assert.match(main, /key\.castShadow=active/);
  assert.match(main, /optimum-3d-editor-shadows-v1/);
});

test("Task 8 Parts workspace exposes a brush that paints editable body surfaces with the selected tone", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(html, /<option value="paint">Paint skin with selected tone<\/option>/);
  assert.match(html, /id="parts-paint-brush"/);
  assert.match(main, /function ensurePaintableMesh\(mesh,baseTone\)/);
  assert.match(main, /new THREE\.Uint8BufferAttribute\(colors,3,true\)/);
  assert.match(main, /color\.array instanceof Uint8Array&&color\.itemSize===3&&color\.normalized/);
  assert.match(main, /const integerScale=/);
  assert.match(main, /const signedInteger=source\\.array instanceof Int8Array\\|\\|source\\.array instanceof Int16Array\\|\\|source\\.array instanceof Int32Array/);
  assert.match(main, /material\.vertexColors=true/);
  assert.match(main, /material\.color\?\.set\("#ffffff"\)/);
  assert.match(main, /function paintPartsAt\(event\)/);
  assert.match(main, /paintStrokeActive/);
  assert.match(main, /paintPartsAt\(event\)/);
  assert.match(main, /paintMask/);
});

test("Task 8 keeps nipple, vaginal detail and penis-head colours as independent settings", async () => {
  const html = await read("../optimum-3d-editor/index.html");
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  const main = await read("../optimum-3d-editor/src/main.js");
  const loader = await read("../optimum-3d-editor/src/posing-body-loader.js");
  for (const kind of ["nippleColor", "vaginalSlitColor"]) {
    assert.match(html, new RegExp('data-appearance-detail-kind="' + kind + '" data-appearance-sex="female"'));
    assert.match(options, new RegExp(kind + ':"#[0-9a-f]{6}"'));
  }
  assert.match(html, /data-appearance-detail-kind="nippleColor" data-appearance-sex="male"/);
  assert.match(html, /data-appearance-detail-kind="penisHeadColor" data-appearance-sex="male"/);
  assert.match(options, /nippleColor:"#c88d82"/);
  assert.match(options, /penisHeadColor:"#d98f87"/);
  assert.match(options, /detailControls\.forEach/);
  assert.match(options, /version:3/);
  assert.match(main, /surfaceMaterials\?\.nipple/);
  assert.match(main, /surfaceMaterials\?\.vaginalSlit/);
  assert.match(main, /surfaceDetail!=="penis-head"/);
  assert.match(loader, /vulva|vagina|labia|vaginal/);
  assert.match(loader, /surfaceDetails\.vaginalSlitMeshes\+\+/);
});

test("Task 8 painted skin colours and anatomical detail colours persist with named model profiles", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /const encodePaintBytes=/);
  assert.match(main, /const decodePaintBytes=/);
  assert.match(main, /bodyMeshPaint:/);
  assert.match(main, /profile\.bodyMeshPaint\|\|\[\]/);
  assert.match(main, /new THREE\.Uint8BufferAttribute\(colors,3,true\)/);
  assert.match(main, /"nippleColor","vaginalSlitColor","penisHeadColor"/);
});

test("Task 8 female vaginal colour detail is a pelvis-attached skin overlay", async () => {
  const loader = await read("../optimum-3d-editor/src/posing-body-loader.js");
  assert.match(loader, /const pelvisBone = joints\.pelvis\[0\]/);
  assert.match(loader, /new THREE\.TubeGeometry\(curve, 24, 0\.00125, 6, false\)/);
  assert.match(loader, /pelvisBone\.add\(slitMesh\)/);
  assert.match(loader, /visibleMeshes\.push\(slitMesh\)/);
  assert.match(loader, /surfaceDetails\.vaginalSlitOverlay = true/);
});

test("Task 8 Parts appearance controls follow the selected Male or Female body target", async () => {
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  assert.match(options, /const partsSex=target==="female-body"\?"female":target==="male-body"\?"male":\(document\.querySelector\("#viewer-parts-sex"\)\?\.value\|\|"male"\)/);
  assert.match(options, /node\.dataset\.appearancePanel!==partsSex/);
  assert.match(options, /querySelector\("#parts-target"\)\?\.addEventListener\("change",updateHosts\)/);
  assert.match(options, /querySelector\("#viewer-parts-sex"\)\?\.addEventListener\("change",updateHosts\)/);
});

test("Task 8 skin painting retains indexed geometry for compact save/restore", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf("function ensurePaintableMesh");
  const end = main.indexOf("let paintStrokeActive", start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(main.slice(start, end), /toNonIndexed/);
  assert.match(main, /const index=geometry\.getIndex\(\),faceCount=index\?index\.count\/3:position\.count\/3/);
});


test("optional male and female clothing is hidden on the skeleton layer", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const clothingVisibility = main.split("\n").filter(line => /setClothingVisible/.test(line));
  assert.ok(clothingVisibility.length >= 6, "Expected clothing visibility to be synchronized during load and layer changes");
  assert.doesNotMatch(main, /roots\.clothing\.visible\s*=/, "The editor must not bypass the clothing visibility controller");
  assert.ok(clothingVisibility.some(line => /activeLayer==="skin"/.test(line)), "Clothing should only render with the skin layer");
});


test("empty clothing groups stay hidden until a garment is selected and the skin layer is active", async () => {
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(renderer, /let appearanceVisible=false/);
  assert.match(renderer, /clothingRoot\.visible=appearanceVisible&&clothingLayerVisible&&state\.clothing\.length>0/);
  assert.match(renderer, /syncClothingVisibility\(\)/);
  assert.match(renderer, /appearanceVisible=!!visible/);
});


test("model layer changes use the clothing visibility controller instead of forcing empty groups visible", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(renderer, /setClothingVisible\(visible\)/);
  assert.match(renderer, /appearanceVisible&&clothingLayerVisible&&state\.clothing\.length>0/);
  assert.doesNotMatch(main, /roots\.clothing\.visible\s*=/);
  assert.match(main, /maleAppearance\.setClothingVisible\(/);
  assert.match(main, /femaleAppearance\.setClothingVisible\(/);
});


test("female apparel is cut from the native articulated skin mesh rather than oversized primitive sleeves", async () => {
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(renderer, /const nativeBodyMeshes=\[\]/);
  assert.match(renderer, /object\.isSkinnedMesh&&object\.userData\?\.posingBody/);
  assert.match(renderer, /const bodyMeshes=nativeBodyMeshes\.length\?nativeBodyMeshes:configuredBodyMeshes/);
  assert.match(renderer, /const garmentSkeleton=bodyMeshes\[0\]\?\.skeleton\|\|skeleton/);
  assert.match(renderer, /appendSkinnedClothingRegion\(THREE,root,mesh,garmentSkeleton/);
  assert.match(renderer, /Math\.max\(\.\.\.perp\)\*\.85/);
  assert.match(renderer, /upperleg\\d\*\\\.\[lr\]/);
  assert.match(main, /appearance-renderer\.js\?v=29/);
});


test("male and female clothing are cut from the exact visible articulated posing body when available", async () => {
  const renderer = await read("../optimum-3d-editor/src/appearance-renderer.js");
  assert.match(renderer, /const nativeBodyMeshes=\[\]/);
  assert.match(renderer, /const bodyMeshes=nativeBodyMeshes\.length\?nativeBodyMeshes:configuredBodyMeshes/);
  assert.match(renderer, /const garmentSkeleton=bodyMeshes\[0\]\?\.skeleton\|\|skeleton/);
  assert.match(renderer, /appendSkinnedClothingRegion\(THREE,root,mesh,garmentSkeleton/);
  assert.ok(renderer.includes("shirtTop=torsoBounds.max.y+.025"));
  assert.ok(renderer.includes("size.x*1.12"));
  assert.ok(renderer.includes("size.z*1.24"));
});


test("Select / Drag component activates move mode for the Male and Female skin editor", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const html = await read("../optimum-3d-editor/index.html");
  assert.match(html, /id="model-edit-select"[^>]*>Select \/ Drag component</);
  assert.match(main, /\$\("#model-edit-select"\)\?\.addEventListener\("click",\(\)=>\{modelEditTool="move";const tool=\$\("#model-edit-tool"\);if\(tool\)tool\.value="move";canvas\.style\.cursor="grab"/);
  assert.match(main, /if\(tool==="move"\)\{[\s\S]*?partsDragState=\{mesh:hit\.object/);
  assert.match(main, /partsDragState\.mesh\.position\.copy\(local\)/);
  assert.match(main, /function beginMaleAppearanceDrag\(event\)\{\s*if\(activeSection!==\"male\"\|\|modelEditTool!==\"move\"\)return;\s*const appearanceRoots=maleAppearance\?\.roots\|\|\{\}/);
  assert.match(main, /const roots=\[appearanceRoots\.hair,appearanceRoots\.eyes,appearanceRoots\.clothing,externalAnatomyRoot,legacyAnatomyRoot\]\.filter\(root=>root\?\.visible\)/);
  assert.match(main, /roots\.includes\(selected\)/);
});


test("Male genital accent is applied only to the explicitly tagged Legacy 1 glans", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  const start = main.indexOf("if(selection?.penisHeadColor&&sex===\"male\")");
  const end = main.indexOf("if(selection?.skinTone&&sex===\"male\")", start);
  assert.ok(start >= 0 && end > start, "Expected the Male genital accent colour handler");
  const handler = main.slice(start, end);
  assert.match(handler, /legacyAnatomyRoot\.traverse\(object=>\{/);
  assert.match(handler, /object\.userData\?\.surfaceDetail!==\"penis-head\"/);
  assert.doesNotMatch(handler, /externalAnatomyRoot|!\s*\/\^Glans/i);
  const skin = await read("../optimum-3d-editor/src/male-skin.js");
  assert.match(skin, /const sensitive=new Set\(\["FMA322817","FMA18247"\]\)/);
  assert.match(skin, /if\(partId==="FMA18247"\)sectionKey="legacy-1-glans";\s*else if\(partId==="FMA322817"\)sectionKey="legacy-1-shaft"/);
  assert.match(skin, /mesh\.userData\.surfaceDetail=sectionKey==="legacy-1-glans"\?"penis-head":null/);
  assert.match(skin, /const pubicHairParts=new Set\(\["FMA54319"\]\)/);
  assert.equal((skin.match(/pubicHairParts\\.has\\(partId\\)/g)||[]).length, 3, "pubic hair must be excluded from both skin passes and fallback alignment");
  assert.match(skin, /const scalpHairParts=new Set\(\["FMA54241"\]\)/);
  assert.match(skin, /pubicHairParts\.has\(partId\)/);
  assert.match(skin, /const legacyPartIds=new Set\(\["FMA322817","FMA18247"\]\)/);
  assert.match(skin, /namedGlans=batch\.sourcePartId==="FMA18247"/);
  assert.match(main, /object\.userData\.surfaceDetail=\"penis-head\"/);
});
