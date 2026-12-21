import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../assets/vendor/three/three.module.js";
import { weldAssemblyMeshes } from "../optimum-3d-editor/src/boolean-union.js";

test("offline Boolean weld merges overlapping solids into one closed mesh",()=>{
 const group=new THREE.Group();
 const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 b.position.x=.5;group.add(a,b);group.updateMatrixWorld(true);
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
