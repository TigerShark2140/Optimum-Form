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
 assert.match(main,/maleBodyModelId==="male-overlay-v1"/);
 assert.match(main,/id==="base-female-v1"\|\|id==="female-overlay-v1"\|\|!!femaleStaticModels/);
});

test("overlay models expose independent head and torso toggles and retain the articulated base rig",()=>{
 for(const id of ["male-overlay-head","male-overlay-torso","female-overlay-head","female-overlay-torso"])assert.match(html,new RegExp('id="'+id+'" type="checkbox" checked'));
 assert.match(html,/Arms, legs and joints stay on the articulated base rig/);
 assert.match(main,/createSkinnedBodyOverlayVariant/);
 assert.match(main,/ensureMaleOverlayVariant/);
 assert.match(main,/ensureFemaleOverlayVariant/);
 assert.match(main,/setRegionVisible\("head"/);
 assert.match(main,/setRegionVisible\("torso"/);
 assert.match(main,/malePosingBody\.scene\.visible=skinVisible&&baseOrOverlay/);
 assert.match(main,/femalePosingBody\.scene\.visible=skinVisible&&baseOrOverlay/);
 assert.match(main,/id==="base-female-v1"\|\|id==="female-overlay-v1"\|\|!!femaleStaticModels/);
});

test("overlay meshes reuse the base skeleton and exact source material while keeping source geometry untouched",()=>{
 assert.match(overlay,/buildSkinnedBodyRegionGeometry\(source\.geometry,boneNames,region\)/);
 assert.match(overlay,/new THREE\.SkinnedMesh\(split\.geometry,source\.material\)/);
 assert.match(overlay,/overlay\.bind\(source\.skeleton,source\.bindMatrix\.clone\(\)\)/);
 assert.match(overlay,/source\.mesh\.visible=active\?false:source\.visible/);
 assert.match(main,/!object\.userData\?\.overlaySourceHidden/);
 assert.match(main,/maleBodyModelId==="male-overlay-v1"&&\(object\.userData\.overlayRegion==="limbs"\|\|object\.visible\)/);
 assert.match(overlay,/visibleMeshes:\(\)=>Object\.entries\(regions\)\.flatMap/);
});

test("Parts & Apparel can target the selected overlay model without exposing hidden source or region meshes",()=>{
 assert.match(main,/maleBodyModelId==="base-male-v1"\|\|maleBodyModelId==="male-overlay-v1"\?malePosingBody\?\.scene/);
 assert.match(main,/id==="base-female-v1"\|\|id==="female-overlay-v1"\|\|!!femaleStaticModels/);
 assert.match(main,/!object\.userData\?\.overlaySourceHidden/);
 assert.match(main,/maleBodyModelId==="male-overlay-v1"&&\(object\.userData\.overlayRegion==="limbs"\|\|object\.visible\)/);
 assert.match(main,/maleOverlayVariant\?\.setVisible\(maleBody&&maleBodyModelId==="male-overlay-v1"\)/);
 assert.match(main,/id==="base-female-v1"\|\|id==="female-overlay-v1"\|\|!!femaleStaticModels/);
 assert.match(main,/maleOverlayVariant\?\.visibleMeshes\(\)/);
 assert.match(main,/femaleOverlayVariant\?\.visibleMeshes\(\)/);
});

test("Parts & Apparel offers the selected sex's complete model list including overlay variants",()=>{
 assert.match(html,/id="parts-main-model-label"/);
 assert.match(html,/id="parts-main-model" hidden/);
 assert.match(main,/function syncPartsMainModelSelector\(\)/);
 assert.match(main,/bodyTarget=activeSection==="parts"&&\(male\|\|female\)/);
 assert.match(main,/for\(const option of source\?\.options\|\|\[\]\)/);
 assert.match(main,/if\(target==="male-body"\)await setMaleBodyModel\(id\)/);
 assert.match(main,/else if\(target==="female-body"\)await setFemaleBodyModel\(id\)/);
 assert.match(main,/if\(section==="parts"\)\{syncPartsMainModelSelector\(\);applyPartsVisibility\(\);\}/);
});
