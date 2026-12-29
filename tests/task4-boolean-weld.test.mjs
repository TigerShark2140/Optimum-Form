import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { weldAssemblyMeshes } from "../optimum-3d-editor/src/boolean-union.js";

test("offline Boolean weld merges overlapping solids into one closed mesh",()=>{
 const group=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 b.position.set(.5,.25,.15);group.add(a,b);group.updateMatrixWorld(true);
 const result=weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,true,result.reason);
 assert.equal(result.componentCount,1);
 assert.ok(result.triangleCount>0);
 assert.ok(result.geometry.getAttribute("position").count>0);
});

test("offline Boolean weld rejects separated solids instead of calling them welded",()=>{
 const group=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 b.position.x=3;group.add(a,b);group.updateMatrixWorld(true);
 const result=weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,false);
 assert.match(result.reason,/disconnected surfaces/i);
});

test("offline Boolean weld refuses articulated skin until weight transfer is available",()=>{
 const group=new THREE.Group();
 const skeleton=new THREE.Skeleton([new THREE.Bone()]);
 const geometry=new THREE.BoxGeometry(1,1,1);
 const count=geometry.getAttribute("position").count;
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(Array.from({length:count*4},(_,i)=>i%4===0?1:0),4));
 const a=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 a.bind(skeleton);b.position.x=.25;group.add(a,b);group.updateMatrixWorld(true);
 const result=weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,false);
 assert.match(result.reason,/skin-weight transfer is not yet supported/i);
 assert.equal(a.isSkinnedMesh,true);
 assert.equal(a.geometry.getAttribute("skinIndex").count,count);
});
