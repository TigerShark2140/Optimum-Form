import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { weldAssemblyMeshes } from "../optimum-3d-editor/src/boolean-union.js";

test("offline Boolean weld merges overlapping solids into one closed mesh",async()=>{
 const group=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 b.position.set(.5,.25,.15);group.add(a,b);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,true,result.reason);
 assert.equal(result.componentCount,1);
 assert.ok(result.triangleCount>0);
 assert.ok(result.geometry.getAttribute("position").count>0);
});

test("offline Boolean weld rejects separated solids instead of calling them welded",async()=>{
 const group=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 b.position.x=3;group.add(a,b);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,false);
 assert.match(result.reason,/disconnected surfaces/i);
});

test("offline Boolean weld transfers source and attachment-bone weights onto the welded surface",async()=>{
 const group=new THREE.Group();
 const skeleton=new THREE.Skeleton([new THREE.Bone()]);
 const geometry=new THREE.BoxGeometry(1,1,1,4,4,4),count=geometry.getAttribute("position").count;
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(Array.from({length:count*4},(_,i)=>i%4===0?1:0),4));
 const articulated=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());articulated.bind(skeleton);
 const staticPiece=new THREE.Mesh(new THREE.BoxGeometry(1,1,1,4,4,4),new THREE.MeshBasicMaterial());staticPiece.position.set(.35,.1,.1);
 group.add(articulated,staticPiece);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group,{skeleton,staticBoneIndex:0,maxSkinTransferDistance:.05});
 assert.equal(result.valid,true,result.reason);
 assert.equal(result.skeleton,skeleton);
 assert.equal(result.skinIndex.length,result.geometry.getAttribute("position").count*4);
 assert.equal(result.skinWeight.length,result.skinIndex.length);
 for(let i=0;i<result.skinWeight.length;i+=4){
  const sum=result.skinWeight[i]+result.skinWeight[i+1]+result.skinWeight[i+2]+result.skinWeight[i+3];
  assert.ok(Math.abs(sum-1)<1e-5);
 }
 assert.ok([...result.skinIndex].every(index=>index===0));
 assert.equal(articulated.isSkinnedMesh,true);
 assert.equal(articulated.geometry.getAttribute("skinWeight").count,count);
});

test("offline Boolean weld rejects mixed skeletons before changing either source",async()=>{
 const group=new THREE.Group();
 const first=new THREE.SkinnedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const second=new THREE.SkinnedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 first.bind(new THREE.Skeleton([new THREE.Bone()]));second.bind(new THREE.Skeleton([new THREE.Bone()]));
 second.position.x=.25;group.add(first,second);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,false);
 assert.match(result.reason,/different skeletons/i);
 assert.equal(first.isSkinnedMesh,true);
 assert.equal(second.isSkinnedMesh,true);
});

test("static-only body-part weld assigns every vertex to the selected category bone",async()=>{
 const group=new THREE.Group(),skeleton=new THREE.Skeleton([new THREE.Bone(),new THREE.Bone()]);
 const first=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const second=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());second.position.x=.25;
 group.add(first,second);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group,{skeleton,staticBoneIndex:1});
 assert.equal(result.valid,true,result.reason);
 assert.equal(result.skeleton,skeleton);
 assert.ok([...result.skinIndex].every((value,index)=>index%4===0?value===1:value===0));
 assert.ok([...result.skinWeight].every((value,index)=>index%4===0?value===1:value===0));
 assert.equal(result.skinTransfer.staticAttachment,true);
});
