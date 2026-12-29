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
test("neutral rig-root geometry follows a posed bone exactly once after welding",()=>{
 const root=new THREE.Group();root.position.x=2;
 const bone=new THREE.Bone();bone.name="pelvis";bone.position.x=1;root.add(bone);root.updateMatrixWorld(true);
 const skeleton=new THREE.Skeleton([bone]);
 const group=new THREE.Group();group.position.x=.5;bone.add(group);root.updateMatrixWorld(true);
 bone.position.x=4;root.updateMatrixWorld(true);
 const geometryToRoot=getGroupToRigRootBindMatrix(THREE,root,group,skeleton);
 const geometry=new THREE.BoxGeometry(.1,.1,.1);
 geometry.applyMatrix4(geometryToRoot);
 const count=geometry.getAttribute("position").count;
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(new Uint16Array(count*4).map((_,index)=>index%4===0?0:0),4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(new Float32Array(count*4).map((_,index)=>index%4===0?1:0),4));
 bone.position.x=1;root.updateMatrixWorld(true);
 const welded=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());
 root.add(welded);root.updateMatrixWorld(true);welded.bind(skeleton,root.matrixWorld.clone());skeleton.update();
 const before=welded.getVertexPosition(0,new THREE.Vector3()).x;
 bone.position.x=2;root.updateMatrixWorld(true);skeleton.update();
 const after=welded.getVertexPosition(0,new THREE.Vector3()).x;
 assert.ok(Math.abs((after-before)-1)<1e-5,"expected one unit of bone movement, received "+(after-before));
});
