import { CSG } from "./vendor/three-csg.js";
import { createSurfaceSkinWeightTransferIndex } from "./female-skin-weight-transfer.js?v=7";

function conformTJunctions(THREE,geometry,tolerance=1e-3){
 const position=geometry.getAttribute("position"),count=position?.count||0;
 if(count<3||count%3!==0)return geometry;
 const unique=new Map();
 for(let i=0;i<count;i++){
  const p=[position.getX(i),position.getY(i),position.getZ(i)];
  const key=p.map(v=>Math.round(v/tolerance)).join(",");
  if(!unique.has(key))unique.set(key,p);
 }
 const points=[...unique.values()];
 const sorted=[0,1,2].map(axis=>points.map((p,index)=>({value:p[axis],index})).sort((a,b)=>a.value-b.value));
 const lowerBound=(items,value)=>{let lo=0,hi=items.length;while(lo<hi){const mid=(lo+hi)>>1;if(items[mid].value<value)lo=mid+1;else hi=mid;}return lo;};
 const boundaryPoints=(a,b)=>{
  const delta=b.map((v,i)=>v-a[i]),axis=delta.reduce((best,v,i)=>Math.abs(v)>Math.abs(delta[best])?i:best,0),lengthSq=delta.reduce((sum,v)=>sum+v*v,0);
  if(lengthSq<=tolerance*tolerance)return[];
  const items=sorted[axis],low=Math.min(a[axis],b[axis])-tolerance,high=Math.max(a[axis],b[axis])+tolerance;
  const result=[];
  for(let n=lowerBound(items,low);n<items.length&&items[n].value<=high;n++){
   const p=points[items[n].index],t=delta.reduce((sum,v,i)=>sum+(p[i]-a[i])*v,0)/lengthSq;
   if(t<=tolerance/Math.sqrt(lengthSq)||t>=1-tolerance/Math.sqrt(lengthSq))continue;
   const distanceSq=p.reduce((sum,v,i)=>{const d=v-(a[i]+t*delta[i]);return sum+d*d;},0);
   if(distanceSq<=tolerance*tolerance)result.push({p,t});
  }
  result.sort((x,y)=>x.t-y.t);
  return result.map(item=>item.p);
 };
 const output=[];
 for(let i=0;i<count;i+=3){
  const a=[position.getX(i),position.getY(i),position.getZ(i)],b=[position.getX(i+1),position.getY(i+1),position.getZ(i+1)],c=[position.getX(i+2),position.getY(i+2),position.getZ(i+2)];
  const ab=boundaryPoints(a,b),bc=boundaryPoints(b,c),ca=boundaryPoints(c,a);
  if(!ab.length&&!bc.length&&!ca.length){output.push(...a,...b,...c);continue;}
  const boundary=[a,...ab,b,...bc,c,...ca],center=boundary.reduce((sum,p)=>sum.map((v,j)=>v+p[j]/boundary.length),[0,0,0]);
  for(let j=0;j<boundary.length;j++)output.push(...center,...boundary[j],...boundary[(j+1)%boundary.length]);
 }
 if(output.length===count*3)return geometry;
 const refined=new THREE.BufferGeometry();
 refined.setAttribute("position",new THREE.Float32BufferAttribute(output,3));
 refined.computeVertexNormals();refined.computeBoundingBox();refined.computeBoundingSphere();
 return refined;
}

function matricesMatch(a,b,tolerance=1e-5){
 if(!a?.elements||!b?.elements||a.elements.length!==16||b.elements.length!==16)return false;
 for(let i=0;i<16;i++)if(!Number.isFinite(a.elements[i])||!Number.isFinite(b.elements[i])||Math.abs(a.elements[i]-b.elements[i])>tolerance)return false;
 return true;
}

function validateClosedSingleSurface(geometry,tolerance=1e-3){
 const position=geometry.getAttribute("position");
 if(!position||position.count<12||position.count%3!==0)return{valid:false,reason:"The union did not produce a usable triangle surface."};
 const triangleCount=position.count/3,parent=new Int32Array(triangleCount);
 for(let i=0;i<triangleCount;i++)parent[i]=i;
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
 const edgeMap=new Map(),vertexOwners=new Map();
 const keyFor=i=>[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v/tolerance)).join(",");
 let degenerateTriangles=0;
 for(let triangle=0;triangle<triangleCount;triangle++){
  const i=triangle*3,keys=[keyFor(i),keyFor(i+1),keyFor(i+2)];
  if(new Set(keys).size!==3)degenerateTriangles++;
  // CSG triangulation can leave T-junctions along coplanar faces. Use
  // shared geometric vertices for component connectivity, then separately
  // require every geometric edge to have exactly two incident faces.
  for(const key of keys){
   const owner=vertexOwners.get(key);
   if(owner===undefined)vertexOwners.set(key,triangle);
   else join(triangle,owner);
  }
  for(const [a,b] of [[keys[0],keys[1]],[keys[1],keys[2]],[keys[2],keys[0]]]){
   const edge=a<b?a+"|"+b:b+"|"+a,previous=edgeMap.get(edge);
   if(previous)previous.count++;
   else edgeMap.set(edge,{count:1});
  }
 }
 const components=new Set();
 for(let i=0;i<triangleCount;i++)components.add(find(i));
 const openEdges=[...edgeMap.values()].filter(edge=>edge.count!==2).length;
 if(degenerateTriangles)return{valid:false,reason:"The union contains "+degenerateTriangles+" degenerate triangles and cannot be saved as a solid.",components:components.size,openEdges};
 if(components.size!==1)return{valid:false,reason:"The result still contains "+components.size+" disconnected surfaces. Move the pieces so they overlap, then weld again.",components:components.size,openEdges};
 if(openEdges)return{valid:false,reason:"The result has "+openEdges+" open or non-manifold edges and cannot be saved as a solid.",components:components.size,openEdges};
 return{valid:true,components:1,openEdges:0,triangles:triangleCount};
}

export async function weldAssemblyMeshes(THREE,group,{skeleton=null,staticBoneIndex=0,maxSkinTransferDistance=.05,onProgress=null}={}){
 if(!group||!group.isGroup)return{valid:false,reason:"Select an assembly first."};
 group.updateWorldMatrix(true,true);
 const inverseGroup=new THREE.Matrix4().copy(group.matrixWorld).invert();
 const meshes=[];
 group.traverse(object=>{if(object.isMesh&&object.visible&&object.geometry)meshes.push(object);});
 if(meshes.length<2)return{valid:false,reason:"Add at least two visible pieces before welding."};
 let triangleCount=0;
 const geometries=[];
 for(const mesh of meshes){
  const source=mesh.geometry,positions=source.getAttribute("position");
  if(!positions||positions.count<3)return{valid:false,reason:"A selected piece has no usable surface geometry."};
  const skinIndex=source.getAttribute("skinIndex"),skinWeight=source.getAttribute("skinWeight");
  if(Boolean(skinIndex)!==Boolean(skinWeight))return{valid:false,reason:"A source mesh has incomplete skin-weight attributes. Nothing was changed."};
  if(skinIndex&&!mesh.isSkinnedMesh)return{valid:false,reason:"A mesh has skin attributes but is not bound to a skeleton. Nothing was changed."};
  if(mesh.isSkinnedMesh&&!mesh.skeleton)return{valid:false,reason:"An articulated source has no skeleton. Nothing was changed."};
  if(mesh.isSkinnedMesh&&skeleton&&(mesh.skeleton.bones.length!==skeleton.bones.length||mesh.skeleton.bones.some((bone,index)=>bone!==skeleton.bones[index])||mesh.skeleton.boneInverses?.length!==skeleton.boneInverses?.length||mesh.skeleton.boneInverses?.some((matrix,index)=>!matricesMatch(matrix,skeleton.boneInverses[index]))))return{valid:false,reason:"The assembly contains different skeletons or bind poses. Retarget the pieces to one approved rig before welding."};
  if(mesh.isSkinnedMesh&&!skeleton)skeleton=mesh.skeleton;
  if(mesh.isSkinnedMesh){
   const reference=meshes.find(item=>item.isSkinnedMesh);
   if(reference&&(!matricesMatch(mesh.bindMatrix,reference.bindMatrix)||!matricesMatch(mesh.bindMatrixInverse,reference.bindMatrixInverse)))return{valid:false,reason:"The articulated pieces use different mesh bind matrices. Rebind them to the same neutral rig-root pose before welding; nothing was changed."};
  }
  triangleCount+=source.index?source.index.count/3:positions.count/3;
  if(triangleCount>20000)return{valid:false,reason:"This assembly has "+triangleCount+" remaining input triangles, above the safe on-device weld limit of 20000. Remove more faces or reduce the source detail, then weld again. The original pieces have been kept unchanged."};
  const relative=new THREE.Matrix4().multiplyMatrices(inverseGroup,mesh.matrixWorld),geometry=source.clone();
  geometry.applyMatrix4(relative);
  if(!geometry.getAttribute("normal"))geometry.computeVertexNormals();
  geometries.push(geometry);
 }
 let result;
 try{result=CSG.BufferGeometry(CSG.union(geometries));}
 catch(error){return{valid:false,reason:"The offline Boolean union failed: "+(error?.message||String(error))};}
 if(!result||!result.getAttribute("position"))return{valid:false,reason:"The Boolean operation returned an empty surface."};
 result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();
 result=conformTJunctions(THREE,result);
 const validation=validateClosedSingleSurface(result);
 if(!validation.valid)return{...validation,valid:false};
 let skinIndex=null,skinWeight=null,skinTransfer=null;
 if(skeleton){
  if(!Array.isArray(skeleton.bones)||!skeleton.bones.length)return{valid:false,reason:"The active skeleton contains no usable bones."};
  if(!Number.isInteger(staticBoneIndex)||staticBoneIndex<0||staticBoneIndex>=skeleton.bones.length)return{valid:false,reason:"The welded part has no valid attachment bone in the active skeleton."};
  let vertexCount=0;
  for(const mesh of meshes)vertexCount+=mesh.geometry.getAttribute("position").count;
  const sourcePositions=new Float32Array(vertexCount*3),sourceIndices=new Uint16Array(vertexCount*4),sourceWeights=new Float32Array(vertexCount*4),sourceTriangleIndices=[];
  let offset=0;
  for(const mesh of meshes){
   const source=mesh.geometry,position=source.getAttribute("position"),indices=source.getAttribute("skinIndex"),weights=source.getAttribute("skinWeight");
   const relative=new THREE.Matrix4().multiplyMatrices(inverseGroup,mesh.matrixWorld),point=new THREE.Vector3();
   const meshIndex=source.index?.array;
   if(meshIndex){for(let index=0;index+2<meshIndex.length;index+=3){sourceTriangleIndices.push(offset+meshIndex[index],offset+meshIndex[index+1],offset+meshIndex[index+2]);}}
   else{for(let index=0;index+2<position.count;index+=3)sourceTriangleIndices.push(offset+index,offset+index+1,offset+index+2);}
   for(let vertex=0;vertex<position.count;vertex++){
    point.fromBufferAttribute(position,vertex).applyMatrix4(relative);
    sourcePositions[offset*3]=point.x;sourcePositions[offset*3+1]=point.y;sourcePositions[offset*3+2]=point.z;
    if(mesh.isSkinnedMesh){
     if(!indices||!weights||!mesh.skeleton)return{valid:false,reason:"An articulated source is missing valid skin weights or skeleton data."};
     for(let slot=0;slot<4;slot++){
      const read=slot===0?"getX":slot===1?"getY":slot===2?"getZ":"getW",bone=indices[read](vertex),weight=weights[read](vertex);
      if(bone>=skeleton.bones.length)return{valid:false,reason:"A source vertex references a bone outside the active skeleton, even if that influence currently has zero weight."};
      sourceIndices[offset*4+slot]=bone;sourceWeights[offset*4+slot]=weight;
     }
    }else{
     sourceIndices[offset*4]=staticBoneIndex;sourceWeights[offset*4]=1;
    }
    offset++;
   }
  }
  const targetCount=result.getAttribute("position").count,hasSkinnedSources=meshes.some(mesh=>mesh.isSkinnedMesh);
  if(!hasSkinnedSources){
   skinIndex=new Uint16Array(targetCount*4);skinWeight=new Float32Array(targetCount*4);
   for(let vertex=0;vertex<targetCount;vertex++){skinIndex[vertex*4]=staticBoneIndex;skinWeight[vertex*4]=1;}
   skinTransfer={sourceVertexCount:vertexCount,targetVertexCount:targetCount,maxDistance:0,averageDistance:0,staticAttachment:true};
  }else{
   try{
    const transfer=createSurfaceSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,sourceTriangleIndices,maxSkinTransferDistance});
    const transferred=await transfer.async(result.getAttribute("position").array,{chunkSize:256,onProgress});
    skinIndex=transferred.skinIndex;skinWeight=transferred.skinWeight;
    skinTransfer={sourceVertexCount:transferred.sourceVertexCount,sourceTriangleCount:transferred.sourceTriangleCount,targetVertexCount:transferred.targetVertexCount,maxDistance:transferred.maxDistance,averageDistance:transferred.averageDistance,method:"closest-triangle-barycentric"};
   }catch(error){return{valid:false,reason:"The welded surface could not inherit reliable bone weights: "+(error?.message||String(error))+". Nothing was changed."};}
  }
 }
 return{valid:true,geometry:result,skinIndex,skinWeight,skeleton,skinTransfer,triangleCount:validation.triangles,componentCount:validation.components,sourceCount:meshes.length,material:meshes[0].material};
}
