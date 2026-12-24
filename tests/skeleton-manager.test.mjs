import test from "node:test";
import assert from "node:assert/strict";
import {createSkeletonManager,inspectSkeletonProfile,inspectSkinnedScene,compareRigCoverage} from "../optimum-3d-editor/src/skeleton-manager.js";

const bones=["root","spine","neck","shoulder.L","elbow.L","wrist.L","hip.L","knee.L","ankle.L","shoulder.R","elbow.R","wrist.R","hip.R","knee.R","ankle.R"];

test("validates an independently rigged body profile",()=>{
 const profile=inspectSkeletonProfile({id:"male-william",label:"Male by William",kind:"male",bones,usedBoneIndices:bones.map((_,i)=>i),meshCount:2});
 assert.equal(profile.valid,true);assert.equal(profile.boneCount,15);
});
test("rejects missing rigs, missing influences and out-of-range bone references",()=>{
 assert.equal(inspectSkeletonProfile({id:"bad",label:"Bad",kind:"female",bones:[],usedBoneIndices:[],meshCount:0}).valid,false);
 assert.throws(()=>createSkeletonManager().register({id:"bad",label:"Bad",kind:"female",bones,usedBoneIndices:[99],meshCount:1}),/Skeleton profile rejected/);
});
test("keeps candidate rig profiles isolated and independently selectable",()=>{
 const manager=createSkeletonManager();
 manager.register({id:"male-william",label:"Male by William",kind:"male",bones,usedBoneIndices:[0,1,2],meshCount:1});
 manager.register({id:"female-textured",label:"Nude Female Textured",kind:"female",bones,usedBoneIndices:[0,1,2],meshCount:1});
 assert.equal(manager.get("male-william").kind,"male");
 assert.deepEqual(manager.list("female").map(x=>x.id),["female-textured"]);
 manager.remove("male-william");assert.equal(manager.get("female-textured")!==null,true);
});
test("coverage report does not silently accept unmapped bones",()=>{
 const profile=inspectSkeletonProfile({id:"x",label:"X",kind:"unisex",bones,usedBoneIndices:[0],meshCount:1});
 assert.equal(compareRigCoverage(profile,{compatible:false,sourceToTarget:{0:0},unsupported:[{name:"jaw",reason:"no mapping"}]}).compatible,false);
});
test("inspects original GLTF skeletons without mutating or merging them",()=>{
 const sharedBones=bones.map(name=>({name}));
 const mesh=(name)=>({isSkinnedMesh:true,name,skeleton:{bones:sharedBones},geometry:{getAttribute(key){if(key==="position")return{count:2};if(key==="skinIndex")return{count:2,itemSize:4,getComponent(v,s){return s===0?0:0;}};if(key==="skinWeight")return{count:2,itemSize:4,getComponent(v,s){return s===0?1:0;}};return null;}}});
 const meshes=[mesh("body-a"),mesh("body-b")];
 const scene={traverse(fn){meshes.forEach(fn);}};
 const result=inspectSkinnedScene({id:"native-female",label:"Native Female",kind:"female",scene});
 assert.equal(result.valid,true);assert.equal(result.meshCount,2);assert.equal(result.rigCount,1);
 assert.equal(result.rigs[0].nativeRig,true);assert.equal(result.rigs[0].boneCount,bones.length);assert.deepEqual(result.rigs[0].boneNames,bones);
});
test("does not merge unrelated native rigs that reuse the same bone names",()=>{
 const makeMesh=(name)=>({isSkinnedMesh:true,name,skeleton:{bones:bones.map(boneName=>({name:boneName}))},geometry:{getAttribute(key){return key==="position"?{count:1}:key==="skinIndex"?{count:1,itemSize:4,getComponent(){return 0;}}:key==="skinWeight"?{count:1,itemSize:4,getComponent(v,s){return s===0?1:0;}}:null;}}});
 const first=makeMesh("same-names-a"),second=makeMesh("same-names-b");
 const result=inspectSkinnedScene({id:"same-names",label:"Same Names",kind:"unisex",scene:{traverse(fn){fn(first);fn(second);}}});
 assert.equal(result.rigCount,2);
});
test("reports multiple distinct native skeletons separately",()=>{
 const first={isSkinnedMesh:true,name:"body-a",skeleton:{bones:bones.map(name=>({name}))},geometry:{getAttribute(key){return key==="position"?{count:1}:key==="skinIndex"?{count:1,itemSize:4,getComponent(){return 0;}}:key==="skinWeight"?{count:1,itemSize:4,getComponent(v,s){return s===0?1:0;}}:null;}}};
 const second={...first,name:"body-b",skeleton:{bones:[...bones,"extra"].map(name=>({name}))}};
 const result=inspectSkinnedScene({id:"multi",label:"Multi Rig",kind:"unisex",scene:{traverse(fn){fn(first);fn(second);}}});
 assert.equal(result.rigCount,2);
});
