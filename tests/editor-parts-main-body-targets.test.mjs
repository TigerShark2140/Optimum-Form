import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("Parts & Apparel can target existing male and female body models without replacing them", () => {
  assert.ok(html.includes('option value="male-body">Male body · skin components'));
  assert.ok(html.includes('option value="female-body">Female body · skin components'));
  assert.ok(html.includes('option value="erase">Remove surface triangles'));
  assert.ok(html.includes('id="parts-assembly-tools"'));
  assert.ok(main.includes("function isMainBodyPartsTarget()"));
 assert.ok(main.includes('if(partsTargetSelect.value==="male-body")return maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene||null:maleStaticModels.get(maleBodyModelId)?.scene||null;'));
  assert.ok(main.includes('if(partsTargetSelect.value==="female-body")'));
});

test("main body targets in Parts & Apparel use protected editable copies", () => {
  assert.ok(main.includes('if(activeSection==="parts"){\n  const meshes=getPartsMeshes();\n  return isMainBodyPartsTarget()?meshes.map(makeIndependentEditableCopy):meshes;'));
  assert.ok(main.includes("source.userData.modelEditSourceHidden=true"));
  assert.ok(main.includes("source.visible=false"));
  assert.ok(main.includes("copy.geometry=source.geometry.clone()"));
  assert.ok(main.includes("copy.geometry.computeBoundingBox();copy.geometry.computeBoundingSphere();"));
});

test("Parts & Apparel visibility isolates the selected body and preserves its rig scene", () => {
 assert.ok(main.includes('if(malePosingBody?.scene)malePosingBody.scene.visible=maleBody&&(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")'));
 assert.ok(main.includes('if(femalePosingBody?.scene)femalePosingBody.scene.visible=femaleBody&&(femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")'));
 assert.ok(main.includes("for(const [id,model] of femaleStaticModels)model.scene.visible=skinVisible&&id===femaleBodyModelId"));
 assert.ok(main.includes('object.visible=(maleBody&&isPosingBody&&belongsToSelectedMaleSkin&&object.visible&&!object.userData?.modelEditSourceHidden&&!object.userData?.overlaySourceHidden'));
  assert.ok(main.includes("assemblyTools.hidden=bodyTarget"));
  assert.ok(main.includes("bodyEditState=isMainBodyPartsTarget()?"));
});

test("body target selection refreshes the isolated Parts editor without changing Male-tab anatomy selection", () => {
  assert.ok(main.includes('partsTargetSelect?.addEventListener("change",async()=>{'));
  assert.ok(main.includes('target==="male-body"||target==="female-body"'));
  assert.ok(main.includes("refreshPartsEditor();syncPartsEmptyState();"));
});


test("Male and Female skin tabs expose their loaded skin meshes to model editing", () => {
  assert.doesNotMatch(main, /if\(activeLayer==="skin"\)return \[\]/);
 assert.ok(main.includes("femaleOverlayVariant?.visibleMeshes()"));
  assert.match(main, /femaleStaticModels\.get\(femaleBodyModelId\)\?\.visibleMeshes/);
  assert.match(main, /return sources\.map\(makeIndependentEditableCopy\)/);
});


test("skin tone updates both base and selected alternate male/female body meshes", () => {
  assert.ok(main.includes('const model=sex==="female"'));
  assert.ok(main.includes('femaleBodyModelId==="female-overlay-v1"?femaleOverlayVariant'));
  assert.ok(main.includes('maleBodyModelId==="male-overlay-v1"?maleOverlayVariant'));
  assert.ok(main.includes('typeof model?.visibleMeshes==="function"?model.visibleMeshes():model?.visibleMeshes'));
  assert.ok(main.includes("body.surfaceMaterials?.skin?.color?.set(selection.skinTone)"));
  assert.ok(main.includes('for(const target of editable?[source,editable]:[source])'));
  assert.ok(main.includes("if(color&&mask&&mask.length===color.count)"));
  assert.ok(main.includes("if(!mask[i])"));
});


test("male skin build excludes the redundant neutral pelvic cap", async () => {
  const skin = await readFile(new URL("../optimum-3d-editor/src/male-skin-continuous.js", import.meta.url), "utf8");
  assert.ok(skin.includes('const excluded=new Set(["neutral-pelvis-base"]);'));
  assert.ok(skin.includes("!excluded.has(key)"));
  assert.ok(skin.includes("for(const key of excluded)"));
  assert.ok(skin.includes("delete source.sections[key]"));
  assert.doesNotMatch(skin, /const neutral=source\\.sections\\["neutral-pelvis-base"\\]/);
  assert.ok(main.includes("maleRoot.userData.neutralPelvicBase=null"));
});
