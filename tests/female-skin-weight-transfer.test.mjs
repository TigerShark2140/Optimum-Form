import test from "node:test";
import assert from "node:assert/strict";
import { transferSkinWeights } from "../optimum-3d-editor/src/female-skin-weight-transfer.js";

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
