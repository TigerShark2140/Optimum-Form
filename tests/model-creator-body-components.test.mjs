import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {MODEL_CREATOR_BODY_COMPONENTS,classifyBodyBoneComponent,classifySkinnedBodyComponents,buildSkinnedBodyComponentGeometry} from "../optimum-3d-editor/src/model-creator-body-components.js";

test("bone names resolve to all nine requested body components",()=>{
 const names=["head","spine_thoracic","pelvis","humerus_l","humerus_r","femur_l","femur_r","foot_l","foot_r"];
 assert.deepEqual(names.map(classifyBodyBoneComponent),MODEL_CREATOR_BODY_COMPONENTS);
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftArm"),"left-arm");
 assert.equal(classifyBodyBoneComponent("mixamorig:RightForeArm"),"right-arm");
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftUpLeg"),"left-leg");
 assert.equal(classifyBodyBoneComponent("mixamorig:RightToeBase"),"right-foot");
 assert.equal(classifyBodyBoneComponent("spine_cervical"),"head-neck");
 assert.equal(classifyBodyBoneComponent("spine_lumbar"),"lower-torso");
});

function fixture(){
 const boneNames=["head","spine_thoracic","pelvis","humerus_l","humerus_r","femur_l","femur_r","foot_l","foot_r"];
 const geometry=new THREE.BufferGeometry(),positions=[],skinIndices=[],skinWeights=[],uv=[];
 boneNames.forEach((_,face)=>{
  positions.push(face,0,0,face+1,0,0,face,1,0);
  for(let vertex=0;vertex<3;vertex++){skinIndices.push(face,0,0,0);skinWeights.push(1,0,0,0);uv.push(vertex/2,face/8);}
  geometry.addGroup(face*3,3,face%2);
 });
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(Array.from({length:27},(_,i)=>i));
 return{geometry,boneNames};
}

test("every triangle is assigned once to its strongest anatomical component",()=>{
 const {geometry,boneNames}=fixture();
 const result=classifySkinnedBodyComponents({boneNames,skinIndices:geometry.getAttribute("skinIndex").array,skinWeights:geometry.getAttribute("skinWeight").array,vertexCount:27,triangleIndices:geometry.index.array});
 assert.equal(result.totalFaces,9);
 assert.deepEqual(result.faceCounts,Object.fromEntries(MODEL_CREATOR_BODY_COMPONENTS.map(name=>[name,1])));
 const all=Object.values(result.faceGroups).flat().sort((a,b)=>a-b);
 assert.deepEqual(all,[0,1,2,3,4,5,6,7,8]);
 assert.equal(result.mappedWeightRatio,1);
});

test("each component geometry is independent and preserves skinning, UVs and material groups",()=>{
 const {geometry,boneNames}=fixture(),original=geometry.index.array.slice();
 const split=buildSkinnedBodyComponentGeometry(geometry,boneNames,"left-arm");
 assert.equal(split.faceCount,1);
 assert.equal(split.vertexCount,3);
 assert.equal(split.geometry.getAttribute("skinIndex").count,3);
 assert.equal(split.geometry.getAttribute("skinWeight").count,3);
 assert.equal(split.geometry.getAttribute("uv").count,3);
 assert.equal(split.geometry.groups[0].materialIndex,1);
 assert.deepEqual(Array.from(geometry.index.array),Array.from(original));
 assert.equal(split.geometry.boundingBox.min.x,3);
 assert.equal(split.geometry.boundingBox.max.x,4);
 assert.equal(split.geometry.userData.modelCreatorComponent,"left-arm");
});

test("unsupported rig mappings and invalid regions fail safely",()=>{
 const {geometry,boneNames}=fixture();
 assert.throws(()=>buildSkinnedBodyComponentGeometry(geometry,boneNames,"arms"),/Unknown Model Creator body component/);
 const unknown=Array(27).fill("unmapped_bone");
 assert.throws(()=>classifySkinnedBodyComponents({boneNames:unknown,skinIndices:geometry.getAttribute("skinIndex").array,skinWeights:geometry.getAttribute("skinWeight").array,vertexCount:27}),/not expose enough recognized/);
 assert.throws(()=>classifySkinnedBodyComponents({boneNames,skinIndices:new Uint16Array(8),skinWeights:new Float32Array(8),vertexCount:27}),/four skin indices/);
});
