import test from "node:test";
import assert from "node:assert/strict";
import { classifySkinnedBodyFaces, regionForBone } from "../optimum-3d-editor/src/skinned-body-regions.js";
import { buildSkinnedBodyRegionGeometry } from "../optimum-3d-editor/src/skinned-body-region-geometry.js";
import { createSkinnedBodyOverlayVariant } from "../optimum-3d-editor/src/skinned-body-overlay.js";
import * as THREE from "three";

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

function makeThreeRegionFixture(indexed=true){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute([
  0,0,0, 1,0,0, 0,1,0,
  2,0,0, 3,0,0, 2,1,0,
  4,0,0, 5,0,0, 4,1,0
 ],3));
 const bones=["head","spine01","upperarm01L"];
 const indices=[];
 const weights=[];
 for(let face=0;face<3;face++)for(let vertex=0;vertex<3;vertex++){
  indices.push(face,0,0,0);weights.push(1,0,0,0);
 }
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(indices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(weights,4));
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(Array.from({length:9},(_,i)=>i/9),1));
 if(indexed)geometry.setIndex([0,1,2,3,4,5,6,7,8]);
 return{geometry,bones};
}

test("region geometry is an independent indexed view retaining skin and UV attributes",()=>{
 const {geometry,bones}=makeThreeRegionFixture();
 const sourceIndex=geometry.index.array.slice();
 const split=buildSkinnedBodyRegionGeometry(geometry,bones,"torso");
 assert.equal(split.faceCount,1);
 assert.equal(split.sourceFaceCount,3);
 assert.deepEqual(Array.from(split.geometry.index.array),[0,1,2]);
 assert.deepEqual(Array.from(geometry.index.array),Array.from(sourceIndex));
 assert.equal(split.geometry.getAttribute("skinIndex").count,3);
 assert.equal(split.geometry.getAttribute("skinWeight").count,3);
 assert.equal(split.geometry.getAttribute("uv").count,3);
 assert.notEqual(split.geometry,geometry);
 assert.equal(split.geometry.boundingBox.min.x,2);
 assert.equal(split.geometry.boundingBox.max.x,3);
});

test("non-indexed source geometry can be split without changing the source",()=>{
 const {geometry,bones}=makeThreeRegionFixture(false);
 const split=buildSkinnedBodyRegionGeometry(geometry,bones,"limbs");
 assert.deepEqual(Array.from(split.geometry.index.array),[0,1,2]);
 assert.equal(split.vertexCount,3);
 assert.equal(geometry.index,null);
 assert.equal(split.faceCount,1);
});

test("invalid regions and incomplete skinned geometry are rejected",()=>{
 const {geometry,bones}=makeThreeRegionFixture();
 assert.throws(()=>buildSkinnedBodyRegionGeometry(geometry,bones,"hands"),/Region must be/);
 const missing=new THREE.BufferGeometry();
 assert.throws(()=>buildSkinnedBodyRegionGeometry(missing,bones,"head"),/position, skinIndex/);
});

test("overlay variant preserves the original rig and independently toggles exact-fit head and torso regions",()=>{
 const {geometry,bones}=makeThreeRegionFixture();
 const root=new THREE.Group();
 const skeleton=new THREE.Skeleton(bones.map(name=>{const bone=new THREE.Bone();bone.name=name;return bone;}));
 const source=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
 source.name="approved-base-skin";root.add(source);source.bind(skeleton,new THREE.Matrix4());
 const originalGeometry=source.geometry,variant=createSkinnedBodyOverlayVariant({THREE,sourceMeshes:[source],kind:"male"});
 assert.deepEqual(variant.faceCounts,{head:1,torso:1,limbs:1});
 assert.equal(source.geometry,originalGeometry);
 assert.equal(source.visible,true);
 assert.equal(variant.regions.head[0].skeleton,skeleton);
 variant.setVisible(true);
 assert.equal(source.visible,false);
 assert.equal(source.userData.overlaySourceHidden,true);
 assert.equal(variant.visibleMeshes().length,3);
 variant.regions.head[0].visible=false;
 assert.equal(variant.visibleMeshes().length,3,"An edit-hidden source still has an active region copy.");
 variant.regions.head[0].visible=true;
 assert.equal(variant.regions.head[0].visible,true);
 assert.equal(variant.regions.torso[0].visible,true);
 assert.equal(variant.regions.limbs[0].visible,true);
 variant.setRegionVisible("head",false);
 assert.equal(variant.regions.head[0].visible,false);
 assert.equal(variant.regions.torso[0].visible,true);
 assert.equal(variant.regions.limbs[0].visible,true);
 variant.setRegionVisible("torso",false);
 assert.equal(variant.regions.torso[0].visible,false);
 assert.equal(variant.visibleMeshes().length,1,"Only the articulated limb region remains enabled.");
 variant.setVisible(false);
 assert.equal(source.visible,true);
 assert.equal(source.userData.overlaySourceHidden,undefined);
 assert.equal(variant.visibleMeshes().length,0);
 assert.equal(variant.regions.limbs[0].visible,false);
 source.userData.modelEditSourceHidden=true;
 variant.setVisible(true);
 variant.setVisible(false);
 assert.equal(source.visible,false,"An overlay source remains hidden while its independent edit copy exists.");
 assert.throws(()=>variant.setRegionVisible("limbs",false),/Only head and torso/);
});
