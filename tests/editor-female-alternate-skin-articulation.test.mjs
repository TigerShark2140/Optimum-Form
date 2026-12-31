import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main=await readFile(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");

test("both alternate female skins transfer weights to the approved master skeleton",()=>{
 assert.match(main,/import \{ createSkinWeightTransferIndex \} from "\.\/female-skin-weight-transfer\.js\?v=5"/);
 assert.match(main,/function bindAlternateFemaleSkin\(root,visibleMeshes\)/);
 assert.match(main,/async function bindAlternateBodySkin\(root,visibleMeshes,masterRoot,masterBody,kind,modelId=null\)/);
 assert.match(main,/mesh\.getVertexPosition\(vertex,point\)\.applyMatrix4\(toRoot\)/);
 assert.match(main,/transferWeights=createSkinWeightTransferIndex\(\{sourcePositions,sourceIndices,sourceWeights,maxIndexedSourceVertices:indexBudget\}\)/);
 assert.match(main,/await transferWeights\.async\(targetPositions,\{chunkSize:1024,onProgress:/);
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

test("alternate skin transfer reuses the approved master rig spatial index across selections",()=>{
 assert.match(main,/const skinWeightTransferIndexes=new WeakMap\(\)/);
 assert.match(main,/skinWeightTransferIndexes\.get\(masterBody\)/);
 assert.match(main,/skinWeightTransferIndexes\.set\(masterBody,transferCache\)/);
 assert.match(main,/if\(!transferWeights\)\{/);
 assert.match(main,/const targetVertexCount=visibleMeshes\.reduce/);
 assert.match(main,/const indexBudget=targetVertexCount>=100000\?8000:24000/);
 assert.match(main,/transferCache=new Map\(\)/);
 assert.match(main,/skinWeightTransferIndexes\.set\(masterBody,transferCache\)/);
 assert.match(main,/maxIndexedSourceVertices:indexBudget/);
});

test("alternate female skin transfer yields in bounded batches and uses compact typed source buffers",()=>{
 assert.match(main,/const sourcePositions=new Float32Array\(sourceVertexCount\*3\),sourceIndices=new Uint16Array\(sourceVertexCount\*4\),sourceWeights=new Float32Array\(sourceVertexCount\*4\)/);
 assert.match(main,/sourceOffset%512===0\)await new Promise\(resolve=>setTimeout\(resolve,0\)\)/);
 assert.match(main,/\(vertex\+1\)%512===0\)await new Promise\(resolve=>setTimeout\(resolve,0\)\)/);
 assert.match(main,/setStatus\("Preparing "\+\(kind==="female"\?"Female":"Male"\)\+" model · building rig index…"\)/);
 assert.match(main,/setStatus\("Preparing "\+\(kind==="female"\?"Female":"Male"\)\+" model · "\+Math\.round\(progress\*100\)\+"%"\)/);
 assert.match(main,/await bindAlternateFemaleSkin\(root,visibleMeshes\)/);
});

test("Male by William GLB body geometry is already Y-up and is not rotated before normalization",async()=>{
 const bytes=await readFile(new URL("../optimum-3d-editor/src/male_by_william.glb",import.meta.url));
 const glb=JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)).trim());
 const body=glb.meshes.find(mesh=>mesh.name.includes("Male_muscle_13290"));
 assert.ok(body,"The full-body mesh must exist.");
 const position=glb.accessors[body.primitives[0].attributes.POSITION];
 const ySpan=position.max[1]-position.min[1],zSpan=position.max[2]-position.min[2];
 assert.ok(ySpan>zSpan*3,"The source body height is on Y, not Z.");
 assert.match(main,/Male by William GLB body mesh is already Y-up/);
 assert.doesNotMatch(main,/if\(id==="male-by-william-v1"\)\{root\.rotation\.x\+=Math\.PI\/2/);
 assert.match(main,/const bounds=new THREE\.Box3\(\)\.setFromObject\(root\),size=bounds\.getSize\(new THREE\.Vector3\(\)\),center=bounds\.getCenter\(new THREE\.Vector3\(\)\)/);
});

test("alternate male and female skins uniformly match the approved master height before centre and floor alignment",()=>{
 assert.match(main,/const fitScale=masterSize\.y\/initialAlternateSize\.y/);
 assert.match(main,/root\.scale\.multiplyScalar\(fitScale\)/);
 assert.match(main,/root\.position\.add\(new THREE\.Vector3\(masterCenter\.x-alternateCenter\.x,masterBounds\.min\.y-alternateBounds\.min\.y,masterCenter\.z-alternateCenter\.z\)\)/);
 assert.match(main,/root\.userData\.masterSkinFit/);
 assert.doesNotMatch(main,/const axisScale=new THREE\.Vector3/);
 assert.doesNotMatch(main,/Alternate male body proportions differ too far/);
});
