import test from "node:test";
import assert from "node:assert/strict";
import { packGeometryArray,unpackGeometryArray,packWeldedGeometry,unpackWeldedGeometry } from "../optimum-3d-editor/src/part-geometry-storage.js";

test("packed geometry arrays round-trip Float32 positions and Uint16 skin indices without precision loss",()=>{
 const positions=new Float32Array([0.125,-2.5,3.75,1/3,8,0]);
 const indices=new Uint16Array([0,1,65535,3,2,1,0,0]);
 const weights=new Float32Array([1,0,0,0,.25,.25,.25,.25]);
 for(const source of [positions,indices,weights]){
  const restored=unpackGeometryArray(packGeometryArray(source));
  assert.equal(restored.constructor,source.constructor);
  assert.deepEqual([...restored],[...source]);
 }
});

test("packed welded geometry preserves optional colours and skin attributes",()=>{
 const source={positions:new Float32Array([0,0,0,1,0,0,0,1,0]),colors:new Uint8Array([255,0,0,255,0,255,0,0,255]),skinIndices:new Uint16Array(12),skinWeights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0])};
 const restored=unpackWeldedGeometry({packed:packWeldedGeometry(source)});
 for(const key of Object.keys(source)){
  assert.equal(restored[key].constructor,source[key].constructor);
  assert.deepEqual([...restored[key]],[...source[key]]);
 }
});

test("legacy numeric-array saved parts remain readable",()=>{
 const legacy={positions:[0,0,0,1,0,0,0,1,0],colors:[255,0,0,0,255,0,0,0,255],skinIndices:[0,0,0,0],skinWeights:[1,0,0,0]};
 const restored=unpackWeldedGeometry(legacy);
 assert.deepEqual(restored.positions,legacy.positions);
 assert.deepEqual(restored.colors,legacy.colors);
 assert.deepEqual(restored.skinIndices,legacy.skinIndices);
 assert.deepEqual(restored.skinWeights,legacy.skinWeights);
});

test("packed geometry is materially smaller than expanded JSON number arrays",()=>{
 const source=Float32Array.from({length:30000},(_,index)=>Math.sin(index)*10);
 const packed=packGeometryArray(source);
 assert.ok(packed.data.length+packed.type.length+40<JSON.stringify([...source]).length*.65);
});
