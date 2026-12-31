import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { weldAssemblyMeshes } from "../optimum-3d-editor/src/boolean-union.js";
import { getGroupToRigRootBindMatrix } from "../optimum-3d-editor/src/rig-root-transform.js";
import { createSurfaceSkinWeightTransferIndex, transferSkinWeights } from "../optimum-3d-editor/src/female-skin-weight-transfer.js";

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

test("offline Boolean weld reports the exact remaining triangle count above the mobile safety limit",async()=>{
 const group=new THREE.Group();
 const detailed=new THREE.Mesh(new THREE.BoxGeometry(1,1,1,60,60,60),new THREE.MeshBasicMaterial());
 const second=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const originalVertexCount=detailed.geometry.getAttribute("position").count;\n group.add(detailed,second);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group);
 assert.equal(result.valid,false);
 assert.match(result.reason,/43200 remaining input triangles.*20000/i);
 assert.equal(detailed.geometry.getAttribute("position").count,originalVertexCount);
 assert.equal(group.children.length,2);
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
 const geometry=new THREE.BoxGeometry(.1,.1,.1);geometry.applyMatrix4(geometryToRoot);
 const count=geometry.getAttribute("position").count;
 const skinIndices=new Uint16Array(count*4),skinWeights=new Float32Array(count*4);
 for(let vertex=0;vertex<count;vertex++)skinWeights[vertex*4]=1;
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
 bone.position.x=1;root.updateMatrixWorld(true);
 const welded=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());
 root.add(welded);root.updateMatrixWorld(true);welded.bind(skeleton,root.matrixWorld.clone());skeleton.update();
 const before=welded.getVertexPosition(0,new THREE.Vector3()).x;
 bone.position.x=2;root.updateMatrixWorld(true);skeleton.update();
 const after=welded.getVertexPosition(0,new THREE.Vector3()).x;
 assert.ok(Math.abs((after-before)-1)<1e-5,"expected one unit of bone movement, received "+(after-before));
});
test("surface transfer uses closest-triangle barycentric weights rather than nearest vertices",()=>{
 const transfer=createSurfaceSkinWeightTransferIndex({
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0]),
  sourceIndices:new Uint16Array([0,0,0,0,1,0,0,0,2,0,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  sourceTriangleIndices:new Uint16Array([0,1,2]),maxSkinTransferDistance:.02
 });
 const result=transfer(new Float32Array([.25,.25,.01]));
 assert.equal(result.sourceTriangleCount,1);
 assert.ok(Math.abs(result.maxDistance-.01)<1e-6);
 assert.deepEqual([...result.skinIndex],[0,1,2,0]);
 assert.ok(Math.abs(result.skinWeight[0]-.5)<1e-6);
 assert.ok(Math.abs(result.skinWeight[1]-.25)<1e-6);
 assert.ok(Math.abs(result.skinWeight[2]-.25)<1e-6);
 assert.equal(result.skinWeight[3],0);
});

test("surface transfer async chunks match synchronous barycentric results",async()=>{
 const transfer=createSurfaceSkinWeightTransferIndex({
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0]),
  sourceIndices:new Uint16Array([0,0,0,0,1,0,0,0,2,0,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  sourceTriangleIndices:new Uint16Array([0,1,2]),maxSkinTransferDistance:.02
 });
 const targets=new Float32Array([.25,.25,.01,.5,.25,.005]);
 const sync=transfer(targets),asyncResult=await transfer.async(targets,{chunkSize:32});
 assert.deepEqual([...asyncResult.skinIndex],[...sync.skinIndex]);
 assert.deepEqual([...asyncResult.skinWeight],[...sync.skinWeight]);
 assert.equal(asyncResult.maxDistance,sync.maxDistance);
});

test("surface transfer rejects invalid triangle references and surfaces beyond tolerance",()=>{
 const base={sourcePositions:[0,0,0,1,0,0,0,1,0],sourceIndices:[0,0,0,0,1,0,0,0,2,0,0,0],sourceWeights:[1,0,0,0,1,0,0,0,1,0,0,0],sourceTriangleIndices:[0,1,3]};
 assert.throws(()=>createSurfaceSkinWeightTransferIndex(base),/outside the source mesh/);
 const transfer=createSurfaceSkinWeightTransferIndex({...base,sourceTriangleIndices:[0,1,2],maxSkinTransferDistance:.01});
 assert.throws(()=>transfer([.25,.25,.1]),/too far from the source surface/);
});

test("skin transfer rejects negative, non-finite, and empty source influence rows",()=>{
 const base={sourcePositions:[0,0,0],sourceIndices:[0,0,0,0],targetPositions:[0,0,0]};
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[-1,0,0,0]}),/finite and non-negative/);
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[NaN,0,0,0]}),/finite and non-negative/);
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[0,0,0,0]}),/at least one positive/);
});

test("offline Boolean weld rejects different mesh bind matrices on an otherwise shared skeleton",async()=>{
 const group=new THREE.Group(),bone=new THREE.Bone(),skeleton=new THREE.Skeleton([bone]);
 const first=new THREE.SkinnedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 const second=new THREE.SkinnedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 first.bind(skeleton,new THREE.Matrix4());
 second.bind(skeleton,new THREE.Matrix4().makeTranslation(.2,0,0));
 second.position.x=.25;group.add(first,second);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group,{skeleton,staticBoneIndex:0});
 assert.equal(result.valid,false);
 assert.match(result.reason,/different mesh bind matrices/i);
 assert.equal(first.isSkinnedMesh,true);
 assert.equal(second.isSkinnedMesh,true);
});

test("offline Boolean weld rejects out-of-range bone indices even when their influence weight is zero",async()=>{
 const group=new THREE.Group(),skeleton=new THREE.Skeleton([new THREE.Bone()]);
 const geometry=new THREE.BoxGeometry(1,1,1,2,2,2),count=geometry.getAttribute("position").count;
 const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
 for(let vertex=0;vertex<count;vertex++){indices[vertex*4]=0;indices[vertex*4+1]=7;weights[vertex*4]=1;}
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(indices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(weights,4));
 const first=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial());first.bind(skeleton);
 const second=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 second.position.x=.2;group.add(first,second);group.updateMatrixWorld(true);
 const result=await weldAssemblyMeshes(THREE,group,{skeleton,staticBoneIndex:0});
 assert.equal(result.valid,false);
 assert.match(result.reason,/even if that influence currently has zero weight/i);
 assert.equal(first.geometry.getAttribute("skinIndex").getX(0),0);
 assert.equal(first.geometry.getAttribute("skinIndex").getY(0),7);
});
