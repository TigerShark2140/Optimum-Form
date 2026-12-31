const ARRAY_TYPES={Float32Array,Float64Array,Uint8Array,Uint8ClampedArray,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array};

export function packGeometryArray(value){
 if(!ArrayBuffer.isView(value)||value instanceof DataView)throw new TypeError("Geometry data must be a typed array.");
 const bytes=new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
 let binary="";
 for(let offset=0;offset<bytes.length;offset+=0x8000){
  binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));
 }
 return{type:value.constructor.name,length:value.length,data:btoa(binary)};
}

export function unpackGeometryArray(packed){
 if(!packed||typeof packed.data!=="string"||!Number.isSafeInteger(packed.length)||packed.length<0)throw new TypeError("Saved geometry data is incomplete.");
 const Type=ARRAY_TYPES[packed.type];
 if(!Type)throw new TypeError("Saved geometry uses an unsupported numeric format.");
 const binary=atob(packed.data),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 if(bytes.byteLength!==packed.length*Type.BYTES_PER_ELEMENT)throw new TypeError("Saved geometry data has an invalid length.");
 const aligned=bytes.byteOffset%Type.BYTES_PER_ELEMENT===0?bytes:new Uint8Array(bytes);
 return new Type(aligned.buffer,aligned.byteOffset,packed.length).slice();
}

export function packWeldedGeometry({positions,colors=null,skinIndices=null,skinWeights=null}){
 const packed={positions:packGeometryArray(positions)};
 if(colors)packed.colors=packGeometryArray(colors);
 if(skinIndices)packed.skinIndices=packGeometryArray(skinIndices);
 if(skinWeights)packed.skinWeights=packGeometryArray(skinWeights);
 return packed;
}

export function unpackWeldedGeometry(geometry){
 const packed=geometry?.packed;
 if(packed)return{
  positions:unpackGeometryArray(packed.positions),
  colors:packed.colors?unpackGeometryArray(packed.colors):null,
  skinIndices:packed.skinIndices?unpackGeometryArray(packed.skinIndices):null,
  skinWeights:packed.skinWeights?unpackGeometryArray(packed.skinWeights):null
 };
 return{
  positions:geometry?.positions||null,
  colors:geometry?.colors||null,
  skinIndices:geometry?.skinIndices||null,
  skinWeights:geometry?.skinWeights||null
 };
}
