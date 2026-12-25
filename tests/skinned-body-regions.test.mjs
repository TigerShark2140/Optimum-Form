import test from "node:test";
import assert from "node:assert/strict";
import { classifySkinnedBodyFaces, regionForBone } from "../optimum-3d-editor/src/skinned-body-regions.js";

test("bone names map to head, torso, and articulated limb regions",()=>{
 assert.equal(regionForBone("head"),"head");
 assert.equal(regionForBone("neck02"),"head");
 assert.equal(regionForBone("spine04"),"torso");
 assert.equal(regionForBone("clavicleL"),"torso");
 assert.equal(regionForBone("upperarm01L"),"limbs");
 assert.equal(regionForBone("upperleg02R"),"limbs");
});

test("every source triangle is assigned exactly once from its skin weights",()=>{
 const boneNames=["head","spine01","upperarm01L"];
 const skinIndices=new Uint16Array([
  0,0,0,0, 0,0,0,0, 0,0,0,0,
  1,1,1,1, 1,1,1,1, 1,1,1,1,
  2,2,2,2, 2,2,2,2, 2,2,2,2
 ]);
 const skinWeights=new Float32Array(Array.from({length:9},()=>[1,0,0,0]).flat());
 const result=classifySkinnedBodyFaces({boneNames,skinIndices,skinWeights,vertexCount:9});
 assert.deepEqual(result.faceGroups,{head:[0],torso:[1],limbs:[2]});
 assert.deepEqual(result.faceCounts,{head:1,torso:1,limbs:1});
 assert.equal(result.totalFaces,3);
 assert.equal(result.boundaryFaceCount,0);
 const assigned=[...result.faceGroups.head,...result.faceGroups.torso,...result.faceGroups.limbs].sort((a,b)=>a-b);
 assert.deepEqual(assigned,[0,1,2]);
});

test("mixed shoulder and neck triangles are flagged as region boundaries",()=>{
 const boneNames=["head","neck01","clavicleL","upperarm01L"];
 const skinIndices=new Uint16Array([
  0,1,2,3, 0,1,2,3, 0,1,2,3
 ]);
 const skinWeights=new Float32Array([
  .55,.25,.15,.05, .1,.25,.55,.1, .05,.05,.1,.8
 ]);
 const result=classifySkinnedBodyFaces({boneNames,skinIndices,skinWeights,vertexCount:3});
 assert.equal(result.totalFaces,1);
 assert.equal(result.boundaryFaceCount,1);
 assert.equal(result.faceCounts.head+result.faceCounts.torso+result.faceCounts.limbs,1);
});

test("invalid skin indices and incomplete triangles are rejected",()=>{
 assert.throws(()=>classifySkinnedBodyFaces({boneNames:["head"],skinIndices:new Uint16Array(8),skinWeights:new Float32Array(8),vertexCount:3}),/four skin indices/);
 assert.throws(()=>classifySkinnedBodyFaces({boneNames:["head"],skinIndices:new Uint16Array(12),skinWeights:new Float32Array(12),vertexCount:3,triangleIndices:[0,1]}),/complete triangles/);
 assert.throws(()=>classifySkinnedBodyFaces({boneNames:["head"],skinIndices:new Uint16Array([1,0,0,0,0,0,0,0,0,0,0,0]),skinWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),vertexCount:3}),/outside the source skeleton/);
});
