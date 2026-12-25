import { classifySkinnedBodyFaces } from "./skinned-body-regions.js";

// Return an independent geometry view containing only faces assigned to one
// anatomical region. The source buffers, skin weights, UVs, morph targets,
// and vertex order are retained so a new SkinnedMesh can share the same rig.
export function buildSkinnedBodyRegionGeometry(geometry,boneNames,region){
 if(!geometry||typeof geometry.clone!=="function"||typeof geometry.getAttribute!=="function")throw new TypeError("A source BufferGeometry is required.");
 if(!["head","torso","limbs"].includes(region))throw new RangeError("Region must be head, torso, or limbs.");
 const position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
 if(!position||!skinIndex||!skinWeight)throw new Error("Source geometry must contain position, skinIndex, and skinWeight attributes.");
 const sourceIndex=geometry.index?.array||null;
 const result=classifySkinnedBodyFaces({boneNames,skinIndices:skinIndex.array,skinWeights:skinWeight.array,vertexCount:position.count,triangleIndices:sourceIndex});
 const faceIds=result.faceGroups[region],indices=new Array(faceIds.length*3);
 for(let faceOffset=0;faceOffset<faceIds.length;faceOffset++){
  const face=faceIds[faceOffset],target=faceOffset*3,source=face*3;
  indices[target]=sourceIndex?sourceIndex[source]:source;
  indices[target+1]=sourceIndex?sourceIndex[source+1]:source+1;
  indices[target+2]=sourceIndex?sourceIndex[source+2]:source+2;
 }
 const split=geometry.clone();
 split.setIndex(indices);
 split.clearGroups();
 split.setDrawRange(0,indices.length);
 split.computeBoundingBox();
 split.computeBoundingSphere();
 return{geometry:split,faceCount:faceIds.length,vertexCount:position.count,boundaryFaceCount:result.boundaryFaceCount,sourceFaceCount:result.totalFaces};
}
