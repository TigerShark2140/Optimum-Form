import test from "node:test";
import assert from "node:assert/strict";
import {createSkeletonManager,inspectSkeletonProfile,compareRigCoverage} from "../optimum-3d-editor/src/skeleton-manager.js";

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
