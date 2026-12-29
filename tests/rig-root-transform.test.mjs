import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { getGroupToRigRootBindMatrix } from "../optimum-3d-editor/src/rig-root-transform.js";

test("root-parented assemblies retain their rig-root local transform",()=>{
 const root=new THREE.Group();root.position.x=3;
 const group=new THREE.Group();group.position.x=2;root.add(group);root.updateMatrixWorld(true);
 const matrix=getGroupToRigRootBindMatrix(THREE,root,group,new THREE.Skeleton([new THREE.Bone()]));
 const origin=new THREE.Vector3().applyMatrix4(matrix);
 assert.ok(Math.abs(origin.x-2)<1e-6);
});

test("bone-parented assemblies are mapped through the bone neutral bind pose, not its current pose",()=>{
 const root=new THREE.Group();root.position.x=2;
 const bone=new THREE.Bone();bone.name="pelvis";bone.position.x=1;root.add(bone);root.updateMatrixWorld(true);
 const skeleton=new THREE.Skeleton([bone]);
 const group=new THREE.Group();group.position.x=.5;bone.add(group);root.updateMatrixWorld(true);
 bone.position.x=5;root.updateMatrixWorld(true);
 const matrix=getGroupToRigRootBindMatrix(THREE,root,group,skeleton);
 const origin=new THREE.Vector3().applyMatrix4(matrix);
 assert.ok(Math.abs(origin.x-1.5)<1e-6,"expected bind-pose root-local x=1.5, received "+origin.x);
});
