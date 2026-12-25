import { classifySkinnedBodyFaces } from "./skinned-body-regions.js";

function compactAttribute(attribute,sourceVertexIndices){
 if(attribute.isInterleavedBufferAttribute)throw new Error("Interleaved vertex attributes are not supported by the safe region splitter.");
 const itemSize=attribute.itemSize,ArrayType=attribute.array.constructor,array=new ArrayType(sourceVertexIndices.length*itemSize);
 for(let vertex=0;vertex<sourceVertexIndices.length;vertex++){
  const sourceOffset=sourceVertexIndices[vertex]*itemSize,targetOffset=vertex*itemSize;
  for(let component=0;component<itemSize;component++)array[targetOffset+component]=attribute.array[sourceOffset+component];
 }
 const copy=new attribute.constructor(array,itemSize,attribute.normalized);
 copy.name=attribute.name;
 if(typeof copy.setUsage==="function"&&attribute.usage!==undefined)copy.setUsage(attribute.usage);
 if(attribute.gpuType!==undefined)copy.gpuType=attribute.gpuType;
 return copy;
}

// Build a compact, independent BufferGeometry containing only one anatomical
// region. Source vertex order, skin weights, normals, UVs, colors and morph
// targets are copied for the used vertices; the source geometry is untouched.
export function buildSkinnedBodyRegionGeometry(geometry,boneNames,region){
 if(!geometry||typeof geometry.getAttribute!=="function"||typeof geometry.setAttribute!=="function")throw new TypeError("A source BufferGeometry is required.");
 if(!["head","torso","limbs"].includes(region))throw new RangeError("Region must be head, torso, or limbs.");
 const position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
 if(!position||!skinIndex||!skinWeight)throw new Error("Source geometry must contain position, skinIndex, and skinWeight attributes.");
 const sourceIndex=geometry.index?.array||null;
 const result=classifySkinnedBodyFaces({boneNames,skinIndices:skinIndex.array,skinWeights:skinWeight.array,vertexCount:position.count,triangleIndices:sourceIndex});
 const faceIds=result.faceGroups[region],sourceIndices=[],usedVertices=[],vertexMap=new Map();
 for(const face of faceIds){
  for(let corner=0;corner<3;corner++){
   const sourceVertex=sourceIndex?sourceIndex[face*3+corner]:face*3+corner;
   let targetVertex=vertexMap.get(sourceVertex);
   if(targetVertex===undefined){targetVertex=usedVertices.length;vertexMap.set(sourceVertex,targetVertex);usedVertices.push(sourceVertex);}
   sourceIndices.push(targetVertex);
  }
 }
 const split=new geometry.constructor();
 split.name=geometry.name+" · "+region;
 split.userData={...geometry.userData,bodyRegion:region,sourceGeometryName:geometry.name||""};
 split.morphTargetsRelative=!!geometry.morphTargetsRelative;
 for(const [name,attribute] of Object.entries(geometry.attributes))split.setAttribute(name,compactAttribute(attribute,usedVertices));
 for(const [name,list] of Object.entries(geometry.morphAttributes||{}))split.morphAttributes[name]=list.map(attribute=>compactAttribute(attribute,usedVertices));
 split.setIndex(sourceIndices);
 split.clearGroups();
 split.setDrawRange(0,sourceIndices.length);
 split.computeBoundingBox();
 split.computeBoundingSphere();
 return{geometry:split,faceCount:faceIds.length,vertexCount:usedVertices.length,sourceVertexCount:position.count,boundaryFaceCount:result.boundaryFaceCount,sourceFaceCount:result.totalFaces};
}
