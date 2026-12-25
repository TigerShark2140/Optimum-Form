import test from "node:test";
import assert from "node:assert/strict";
import { createSkinWeightTransferIndex, transferSkinWeights } from "../optimum-3d-editor/src/female-skin-weight-transfer.js";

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


test("asynchronous transfer matches synchronous weights while yielding between chunks", async () => {
 const options={
  sourcePositions:new Float32Array([0,0,0,1,0,0,0,1,0,1,1,0]),
  sourceIndices:new Uint16Array([0,1,0,0,1,2,0,0,2,3,0,0,3,4,0,0]),
  sourceWeights:new Float32Array([1,0,0,0,.7,.3,0,0,.6,.4,0,0,1,0,0,0])
 };
 const targets=new Float32Array([.2,.2,0,.8,.8,0,.5,.5,0]);
 const transfer=createSkinWeightTransferIndex(options);
 const synchronous=transfer(targets);
 let yields=0;
 const progress=[];
 const asynchronous=await transfer.async(targets,{
  chunkSize:1,
  yieldControl:async()=>{yields++;},
  onProgress:value=>progress.push(value.progress)
 });
 assert.deepEqual([...asynchronous.skinIndex],[...synchronous.skinIndex]);
 assert.deepEqual([...asynchronous.skinWeight],[...synchronous.skinWeight]);
 assert.equal(yields,2);
 assert.deepEqual(progress,[1/3,2/3,1]);
 assert.equal(asynchronous.maxDistance,synchronous.maxDistance);
 assert.equal(asynchronous.averageDistance,synchronous.averageDistance);
});
