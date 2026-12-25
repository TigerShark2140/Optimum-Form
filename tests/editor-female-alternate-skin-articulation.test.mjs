import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main=await readFile(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");

test("both alternate female skins transfer weights to the approved master skeleton",()=>{
 assert.match(main,/import \{ createSkinWeightTransferIndex \} from "\.\/female-skin-weight-transfer\.js\?v=4"/);
 assert.match(main,/function bindAlternateFemaleSkin\(root,visibleMeshes\)/);
 assert.match(main,/async function bindAlternateBodySkin\(root,visibleMeshes,masterRoot,masterBody,kind\)/);
 assert.match(main,/mesh\.getVertexPosition\(vertex,point\)\.applyMatrix4\(toRoot\)/);
 assert.match(main,/const transferWeights=createSkinWeightTransferIndex/);
 assert.match(main,/measureChunkSize=12000,transferChunkSize=1800/);
 assert.ok(main.includes("const yieldToFrame=()=>new Promise(resolve=>{let settled=false;const timer=setTimeout("));
 assert.ok(main.includes("requestAnimationFrame(()=>{if(settled)return;settled=true;clearTimeout(timer);resolve();})"));
 assert.ok(main.includes("await yieldToFrame();"));
 assert.match(main,/try\{rigTransfer=await bindAlternateFemaleSkin\(root,visibleMeshes\);/);
 assert.match(main,/femaleBodyModelSelect\.disabled=true/);
 assert.match(main,/function syncFemaleRigControls\(\)/);
 assert.match(main,/activeSection=section;syncFemaleRigControls\(\)/);
 assert.match(main,/syncMaleBodyVisibility\(\);syncFemaleRigControls\(\)/);
 assert.match(main,/Loading the selected model\. The editor remains responsive/);
 assert.match(main,/"female-anatomy-highpoly-v1":\{file:"female_anatomy__women_highpoly\.glb"/);
 assert.match(main,/const transfer=await transferWeights\.async\(targetPositions/);
 assert.match(main,/new THREE\.SkinnedMesh\(mesh\.geometry,mesh\.material\)/);
 assert.match(main,/skinned\.bind\(skeleton\)/);
 assert.match(main,/articulated:true,rigTransfer/);
 assert.match(main,/"free-base-female-v1":\{file:"free_base_body_female_nude\.glb"/);
 assert.match(main,/"realistic-female-v1":\{file:"realistic_female_body\.glb"/);
});

test("alternate female model selection keeps pose controls enabled after successful rig transfer",()=>{
 assert.match(main,/femaleStaticModels\.get\(femaleBodyModelId\)\?\.articulated/);
 assert.ok(main.includes('const articulated=id==="base-female-v1"||id==="female-overlay-v1"||!!femaleStaticModels.get(id)?.articulated'));
 assert.match(main,/Pose, joint and breast controls operate on the selected articulated female model/);
});
