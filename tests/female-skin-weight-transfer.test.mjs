import test from "node:test";
import assert from "node:assert/strict";
import { createSkinWeightTransferIndex, createSurfaceSkinWeightTransferIndex, transferSkinWeights } from "../optimum-3d-editor/src/female-skin-weight-transfer.js";

test("transfers influences across a different vertex layout and normalizes four weights",()=>{
 const result=transferSkinWeights({
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0,1,1,0]),
  sourceIndices:new Uint16Array([0,1,0,0,1,2,0,0,2,3,0,0,3,4,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,.7,.3,0,0,.6,.4,0,0,1,0,0,0]),
  targetPositions:new Float32Array([.2,.2,0,.8,.8,0])
 });
 assert.equal(result.targetVertexCount,2);
 assert.equal(result.sourceVertexCount,4);
 for(let i=0;i<2;i++){
  const start=i*4,weights=[...result.skinWeight.slice(start,start+4)];
  assert.ok(weights.every(Number.isFinite)&&weights.every(value=>value>=0));
  assert.ok(Math.abs(weights.reduce((a,b)=>a+b,0)-1)<1e-6);
 }
 assert.ok(result.skinIndex[0]<=4);
});

test("rejects mismatched and non-finite transfer data",()=>{
 assert.throws(()=>transferSkinWeights({sourcePositions:[0,0],sourceIndices:[0,0,0,0],sourceWeights:[1,0,0,0],targetPositions:[0,0,0]}),/incompatible/);
 assert.throws(()=>transferSkinWeights({sourcePositions:[NaN,0,0],sourceIndices:[0,0,0,0],sourceWeights:[1,0,0,0],targetPositions:[0,0,0]}),/finite/);
});

test("supports one influence and preserves valid bone indices",()=>{
 const result=transferSkinWeights({
  sourcePositions:[0,0,0],sourceIndices:[7,0,0,0],sourceWeights:[1,0,0,0],targetPositions:[.001,0,0],influenceCount:1
 });
 assert.deepEqual([...result.skinIndex],[7,0,0,0]);
 assert.deepEqual([...result.skinWeight],[1,0,0,0]);
});

test("spatially caps very large source meshes without losing full vertex accounting",()=>{
 const count=48000,positions=new Float32Array(count*3),indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  const x=(i%120)/120,y=(Math.floor(i/120)%100)/100,z=Math.floor(i/12000)/4;
  positions.set([x,y,z],i*3);indices[i*4]=i%163;weights[i*4]=1;
 }
 const transfer=createSkinWeightTransferIndex({sourcePositions:positions,sourceIndices:indices,sourceWeights:weights,maxIndexedSourceVertices:6000});
 const result=transfer(new Float32Array([.25,.25,.25,.75,.75,.75]));
 assert.equal(result.sourceVertexCount,count);
 assert.ok(result.indexedSourceVertexCount<=6000);
 assert.equal(result.targetVertexCount,2);
 assert.ok([...result.skinWeight].every(Number.isFinite));
 assert.ok([...result.skinWeight].every(value=>value>=0&&value<=1));
});

test("keeps exact source indexing for small rigs",()=>{
 const result=transferSkinWeights({
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0]),
  sourceIndices:new Uint16Array([0,0,0,0,1,0,0,0,2,0,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  targetPositions:new Float32Array([.1,.1,0])
 });
 assert.equal(result.indexedSourceVertexCount,3);
});

test("async transfer yields between bounded chunks and matches synchronous results",async()=>{
 const count=1200,sourcePositions=new Float32Array(count*3),sourceIndices=new Uint16Array(count*4),sourceWeights=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  sourcePositions.set([i/1000,(i%7)/10,0],i*3);
  sourceIndices[i*4]=i%12;sourceWeights[i*4]=1;
 }
 const targetPositions=new Float32Array(900*3);
 for(let i=0;i<900;i++)targetPositions.set([i/900,(i%7)/10,0],i*3);
 const transfer=createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights});
 const sync=transfer(targetPositions);
 let progressCalls=0;
 const asyncResult=await transfer.async(targetPositions,{chunkSize:64,onProgress:()=>progressCalls++});
 assert.deepEqual([...asyncResult.skinIndex],[...sync.skinIndex]);
 assert.deepEqual([...asyncResult.skinWeight],[...sync.skinWeight]);
 assert.equal(asyncResult.targetVertexCount,sync.targetVertexCount);
 assert.ok(progressCalls>=2);
});

test("rejects negative, non-finite, and empty source influence rows",()=>{
 const base={sourcePositions:[0,0,0],sourceIndices:[0,0,0,0],targetPositions:[0,0,0]};
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[-1,0,0,0]}),/finite and non-negative/);
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[NaN,0,0,0]}),/finite and non-negative/);
 assert.throws(()=>transferSkinWeights({...base,sourceWeights:[0,0,0,0]}),/at least one positive/);
});

test("surface transfer uses closest-triangle barycentric weights rather than nearest vertices",()=>{
 const transfer=createSurfaceSkinWeightTransferIndex({
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0]),
  sourceIndices:new Uint16Array([0,0,0,0,1,0,0,0,2,0,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  sourceTriangleIndices:new Uint16Array([0,1,2]),
  maxSkinTransferDistance:.02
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
  sourceTriangleIndices:new Uint16Array([0,1,2]),
  maxSkinTransferDistance:.02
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
