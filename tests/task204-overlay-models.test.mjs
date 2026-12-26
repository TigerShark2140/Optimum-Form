import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");
const main=readFileSync(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");

test("retired Male 2, 5 and 7 and Female 4, 5 and 6 presets are absent",()=>{
 for(const id of ["free-rigged-male-v1","male-body-v1","male-overlay-v1"])assert.ok(!html.includes('value="'+id+'"'),id);
 for(const id of ["female-anatomy-highpoly-v1","sexy-girl-v1","female-overlay-v1"])assert.ok(!html.includes('value="'+id+'"'),id);
 assert.ok(!html.includes('id="male-overlay-controls"'));
 assert.ok(!html.includes('id="female-overlay-controls"'));
 for(const file of ["free_rigged_male_basemesh.glb","male_body.glb","female_anatomy__women_highpoly.glb","sexy_girl_made_for_animation_gaming_maya_etc_..glb"])assert.ok(!main.includes(file),file);
 assert.ok(!main.includes('"free-rigged-male-v1":'));
 assert.ok(!main.includes('"male-body-v1":'));
 assert.ok(!main.includes('"female-anatomy-highpoly-v1":'));
 assert.ok(!main.includes('"sexy-girl-v1":'));
});

test("removed overlay presets cannot be selected programmatically",()=>{
 assert.ok(main.includes('if(id==="male-overlay-v1"||id==="free-rigged-male-v1"||id==="male-body-v1")return false;'));
 assert.ok(main.includes('if(id==="female-overlay-v1"||id==="female-anatomy-highpoly-v1"||id==="sexy-girl-v1")return false;'));
});

test("saved profiles and scenes using retired model IDs are cleaned on this device",()=>{
 assert.ok(main.includes("const retiredMaleModels=new Set([\"free-rigged-male-v1\",\"male-body-v1\",\"male-overlay-v1\"])"));
 assert.ok(main.includes("const retiredFemaleModels=new Set([\"female-anatomy-highpoly-v1\",\"sexy-girl-v1\",\"female-overlay-v1\"])"));
 assert.ok(main.includes("savedProfiles.filter(profile=>!retiredModel(profile?.section,profile?.bodyModelId))"));
 assert.ok(main.includes("items:(scene.items||[]).filter(item=>!retiredModel(item?.sex,item?.modelId))"));
});
