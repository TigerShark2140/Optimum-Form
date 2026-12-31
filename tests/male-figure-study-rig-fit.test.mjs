import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {fitMaleFigureStudyRestPose} from "../optimum-3d-editor/src/male-figure-study-rig-fit.js";
import {readFile} from "node:fs/promises";

test("Male Figure Study arms are fitted into the approved Male rig rest pose before weight transfer",()=>{
 const masterRoot=new THREE.Group();
 const bones=[];
 for(const side of [{suffix:"L",x:-.2,sign:-1},{suffix:"R",x:.2,sign:1}]){
  const shoulder=new THREE.Bone();shoulder.name="upperarm01"+side.suffix;shoulder.position.set(side.x,1.4,0);masterRoot.add(shoulder);bones.push(shoulder);
  const wrist=new THREE.Bone();wrist.name="lowerarm02"+side.suffix;wrist.position.set(side.sign*.3,-.3,0);shoulder.add(wrist);bones.push(wrist);
 }
 const skeleton=new THREE.Skeleton(bones);
 const root=new THREE.Group();masterRoot.add(root);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute([-.5,1.4,0,-.3,1.4,0,0,1.4,0,.3,1.4,0,.5,1.4,0],3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());root.add(mesh);
 const result=fitMaleFigureStudyRestPose(THREE,root,[mesh],masterRoot,skeleton);
 const p=geometry.getAttribute("position");
 assert.equal(result.applied,true);
 assert.ok(result.changedVertices>=4);
 assert.ok(p.getY(0)<1.4,"left arm should rotate down toward the approved rig");
 assert.ok(p.getY(4)<1.4,"right arm should rotate down toward the approved rig");
 assert.ok(Math.abs(p.getY(2)-1.4)<1e-6,"the torso centre should remain unchanged");
 assert.equal(result.arms.length,2);
});

test("Male Figure Study pose fitting is limited to its own model and keeps the spatial safety threshold",async()=>{
 const main=await readFile(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
 assert.match(main,/fitMaleFigureStudyRestPose\(THREE,root,visibleMeshes,masterRoot,skeleton\)/);
 assert.match(main,/kind==="male"&&modelId==="male-figure-study-v1"/);
 assert.match(main,/bindAlternateMaleSkin\(root,visibleMeshes,id\)/);
 assert.match(main,/transfer\.maxDistance>\.3/);
});


test("Male Figure Study arm fitting follows the approved rig when its anatomical L/R coordinates are mirrored",()=>{
 const masterRoot=new THREE.Group();
 const bones=[];
 for(const side of [{suffix:"L",x:.2,sign:1},{suffix:"R",x:-.2,sign:-1}]){
  const shoulder=new THREE.Bone();shoulder.name="upperarm01"+side.suffix;shoulder.position.set(side.x,1.4,0);masterRoot.add(shoulder);bones.push(shoulder);
  const wrist=new THREE.Bone();wrist.name="lowerarm02"+side.suffix;wrist.position.set(side.sign*.3,-.3,0);shoulder.add(wrist);bones.push(wrist);
 }
 const skeleton=new THREE.Skeleton(bones);
 const root=new THREE.Group();masterRoot.add(root);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute([-.5,1.4,0,-.3,1.4,0,0,1.4,0,.3,1.4,0,.5,1.4,0],3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());root.add(mesh);
 const result=fitMaleFigureStudyRestPose(THREE,root,[mesh],masterRoot,skeleton);
 const p=geometry.getAttribute("position");
 assert.equal(result.applied,true);
 assert.equal(result.arms.length,2);
 assert.ok(result.arms.every(arm=>arm.angleDegrees<130),"both arm directions should align without tripping the pose-angle guard");
 assert.ok(p.getY(0)<1.4&&p.getY(4)<1.4,"both arms should rotate down toward the approved rig");
});
