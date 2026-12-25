import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");
const main=readFileSync(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
const overlay=readFileSync(new URL("../optimum-3d-editor/src/skinned-body-overlay.js",import.meta.url),"utf8");

test("two additional overlay model choices preserve all existing male and female choices",()=>{
 const male=html.slice(html.indexOf('id="male-body-model"'),html.indexOf("</select>",html.indexOf('id="male-body-model"')));
 const female=html.slice(html.indexOf('id="female-body-model"'),html.indexOf("</select>",html.indexOf('id="female-body-model"')));
 for(const label of ["Male model 1","Male model 2","Male model 3","Male model 4","Male model 5","Male model 6","Male model 7 · Overlay"])assert.ok(male.includes(label),label);
 for(const label of ["Female 1","Female 2","Female 3","Female 4","Female 5","Female 6 · Overlay"])assert.ok(female.includes(label),label);
 assert.ok(main.includes('maleBodyModelId==="male-overlay-v1"'));
 assert.ok(main.includes('id==="base-female-v1"||id==="female-overlay-v1"||!!femaleStaticModels.get(id)?.articulated'));
});

test("overlay models expose independent head and torso toggles and retain the articulated base rig",()=>{
 for(const id of ["male-overlay-head","male-overlay-torso","female-overlay-head","female-overlay-torso"])assert.ok(html.includes('id="'+id+'" type="checkbox" checked'));
 assert.ok(html.includes("Arms, legs and joints stay on the articulated base rig."));
 assert.ok(main.includes("createSkinnedBodyOverlayVariant"));
 assert.ok(main.includes("ensureMaleOverlayVariant"));
 assert.ok(main.includes("ensureFemaleOverlayVariant"));
 assert.ok(main.includes("const sources=(malePosingBody.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton)"));
 assert.ok(main.includes("const sources=(femalePosingBody.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton)"));
 assert.ok(main.includes("function syncBaseEditableCopies(body,active)"));
 assert.ok(main.includes('syncBaseEditableCopies("male",skinVisible&&maleBodyModelId==="base-male-v1")'));
 assert.ok(main.includes('syncBaseEditableCopies("female",skinVisible&&femaleBodyModelId==="base-female-v1")'));
 assert.ok(main.includes('setRegionVisible("head"'));
 assert.ok(main.includes('setRegionVisible("torso"'));
 assert.ok(main.includes("malePosingBody.scene.visible=skinVisible&&baseOrOverlay"));
 assert.ok(main.includes("femalePosingBody.scene.visible=skinVisible&&baseOrOverlay"));
});

test("overlay meshes reuse the base skeleton and exact source material while keeping source geometry untouched",()=>{
 assert.ok(overlay.includes("buildSkinnedBodyRegionGeometry(source.geometry,boneNames,region)"));
 assert.ok(overlay.includes("new THREE.SkinnedMesh(split.geometry,source.material)"));
 assert.ok(overlay.includes("overlay.bind(source.skeleton,source.bindMatrix.clone())"));
 assert.ok(overlay.includes("source.mesh.visible=active?false:source.visible&&!source.mesh.userData?.modelEditSourceHidden"));
 assert.ok(overlay.includes("source.mesh.userData.overlaySourceHidden=true"));
 assert.ok(overlay.includes("visibleMeshes:()=>Object.entries(regions).flatMap"));
 assert.ok(main.includes("!object.userData?.overlaySourceHidden"));
 assert.ok(main.includes("object.isMesh&&object.visible&&object.geometry?.attributes?.position"));
 assert.ok(main.includes('maleBodyModelId==="male-overlay-v1"&&(object.userData.overlayRegion==="limbs"||object.visible)'));
});

test("Parts & Apparel can target the selected overlay model without exposing hidden source or region meshes",()=>{
 assert.ok(main.includes('maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene||null'));
 assert.ok(main.includes('femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody?.scene||null'));
 assert.ok(main.includes('maleOverlayVariant?.setVisible(maleBody&&maleBodyModelId==="male-overlay-v1")'));
 assert.ok(main.includes('femaleOverlayVariant?.setVisible(femaleBody&&femaleBodyModelId==="female-overlay-v1")'));
 assert.ok(main.includes("maleOverlayVariant?.visibleMeshes()"));
 assert.ok(main.includes("femaleOverlayVariant?.visibleMeshes()"));
 assert.ok(main.includes('if(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")return;'));
 assert.ok(main.includes('const overlay=femaleBodyModelId==="female-overlay-v1"?femaleOverlayVariant:null'));
 assert.ok(main.includes('const body=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody:femaleStaticModels.get(femaleBodyModelId)'));
 assert.ok(main.includes('maleAppearance.setClothingVisible(activeSection==="male"&&(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")&&activeLayer==="skin")'));
 assert.ok(main.includes('femaleAppearance.setClothingVisible(activeSection==="female"&&(femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")&&activeLayer==="skin")'));
 assert.ok(main.includes('selectedRoot=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody?.scene:femaleStaticModels.get(femaleBodyModelId)?.scene'));
 assert.ok(main.includes('selectedRoot=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene:maleStaticModels.get(maleBodyModelId)?.scene'));
 assert.ok(main.includes('maleBodyModelId==="male-overlay-v1"?(maleOverlayVariant?.visibleMeshes()||[]):'));
 assert.ok(main.includes('femaleBodyModelId==="female-overlay-v1"?(femaleOverlayVariant?.visibleMeshes()||[]):'));
});

test("Parts & Apparel offers the selected sex's complete model list including overlay variants",()=>{
 assert.ok(html.includes('id="parts-main-model-label"'));
 assert.ok(html.includes('id="parts-main-model" hidden'));
 assert.ok(main.includes("function syncPartsMainModelSelector()"));
 assert.ok(main.includes('bodyTarget=activeSection==="parts"&&(male||female)'));
 assert.ok(main.includes("for(const option of source?.options||[])"));
 assert.ok(main.includes('if(target==="male-body")await setMaleBodyModel(id)'));
 assert.ok(main.includes('else if(target==="female-body")await setFemaleBodyModel(id)'));
 assert.ok(main.includes('if(section==="parts"){syncPartsMainModelSelector();applyPartsVisibility();}'));
});
