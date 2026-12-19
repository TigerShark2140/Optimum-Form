// Replaceable male outer skin with a real Three.js skinning skeleton.
// Sensitive external-genital skin and pubic hair are excluded by anatomical part ID.
export async function buildMaleSkin({THREE,loader,url,targetBounds,root,skeleton,rootBoneIndex,partBoneMap}){
 const gltf=await loader.loadAsync(url);
 const source=gltf.scene;
 source.updateMatrixWorld(true);
 const metadata=[];
 source.traverse(object=>{if(object.userData?.humanBody)metadata.push(object.userData.humanBody);});
 if(metadata.length!==1)throw new Error("Male skin asset metadata is missing or duplicated.");
 const meta=metadata[0],parts=meta.parts,boxes=meta.boxes;
 if(meta.formatVersion!==1||meta.layer!=="skin"||!Array.isArray(parts)||!Array.isArray(boxes)||parts.length!==boxes.length)throw new Error("Male skin asset has an unsupported part catalogue.");
 if(!skeleton?.bones?.length||!Number.isInteger(rootBoneIndex)||!partBoneMap)throw new Error("Male skin rig is missing its bone and anatomical mapping.");
 const sensitive=new Set(["FMA322817","FMA54319"]);
 const skinMaterial=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.76,metalness:0,clearcoat:.035,clearcoatRoughness:.9,side:THREE.DoubleSide});
 const group=new THREE.Group();group.name="Male replaceable skinned outer surface";group.visible=true;
 const sectionGroups=new Map();
 const sectionForPart=partId=>{
  if(["FMA10461","FMA10462","FMA22984","FMA22988","FMA45285","FMA23021","FMA12166","FMA54241"].includes(partId))return"torso-head";
  if(partId==="FMA37722"||partId==="FMA37723")return partId==="FMA37722"?"upper-arm-r":"upper-arm-l";
  if(partId==="FMA38266"||partId==="FMA38267")return partId==="FMA38266"?"forearm-r":"forearm-l";
  if(partId==="FMA38296"||partId==="FMA38297")return partId==="FMA38296"?"hand-r":"hand-l";
  if(partId==="FMA37791"||partId==="FMA37792")return partId==="FMA37791"?"thigh-r":"thigh-l";
  if(partId==="FMA37829"||partId==="FMA37830")return partId==="FMA37829"?"lower-leg-r":"lower-leg-l";
  if(partId==="FMA37835"||partId==="FMA37836")return partId==="FMA37835"?"foot-r":"foot-l";
  return"torso-head";
 };
 const getSectionGroup=key=>{
  if(!sectionGroups.has(key)){const section=new THREE.Group();section.name="Male skin section · "+key;section.userData={skinSection:key,independentlyReplaceable:true};sectionGroups.set(key,section);group.add(section);}
  return sectionGroups.get(key);
 };
 const sourceMeshes=[];
 const excludedPartCounts={};
 const readPartIndex=(attribute,index)=>{const raw=attribute.array[index*attribute.itemSize];return attribute.normalized&&!(attribute.array instanceof Float32Array)&&!(attribute.array instanceof Float64Array)?raw:Math.round(attribute.getX(index));};
 const component=(attribute,index,c)=>c===0?attribute.getX(index):c===1?attribute.getY(index):c===2?attribute.getZ(index):attribute.getW(index);
 const sourceBounds=new THREE.Box3();
 // First pass computes the retained surface bounds without creating any geometry.
 source.traverse(original=>{
  if(!original.isMesh||!original.geometry?.attributes?.position)return;
  original.updateWorldMatrix(true,false);
  let geometry=original.geometry.clone();if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part");
  if(!position||!part||position.count%3!==0)throw new Error("Male skin mesh is missing its triangle part map.");
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i);
   if(partIndex<0||partIndex>=parts.length)throw new Error("Male skin mesh references an unknown anatomical part.");
   const partId=String(parts[partIndex]).split("~")[0];
   if(sensitive.has(partId)){excludedPartCounts[partId]=(excludedPartCounts[partId]||0)+1;continue;}
   for(let v=0;v<3;v++)sourceBounds.expandByPoint(new THREE.Vector3(position.getX(i+v),position.getY(i+v),position.getZ(i+v)).applyMatrix4(original.matrixWorld));
  }
  sourceMeshes.push(original);geometry.dispose();
 });
 const excludedTriangleTotal=Object.values(excludedPartCounts).reduce((sum,count)=>sum+count,0);
 if(!sourceMeshes.length||sourceBounds.isEmpty()||!excludedTriangleTotal)throw new Error("Male skin asset is missing its retained surface or sensitive-part catalogue.");
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),sourceCenter=sourceBounds.getCenter(new THREE.Vector3());
 const targetSize=targetBounds.getSize(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 if(sourceSize.y<=0||targetSize.y<=0)throw new Error("Male skin and skeleton bounds cannot be aligned.");
 const scale=targetSize.y/sourceSize.y;
 const offset=new THREE.Vector3(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 group.scale.setScalar(scale);group.position.copy(offset);
 let sourceTriangles=0,visibleTriangles=0,meshCount=0,skinnedVertices=0,anchoredEndpointVertices=0;
 const boundaryEdgeOwners=new Map(),boundaryVertexOwners=new Map(),pendingBatches=[];
 const quantizedPoint=point=>[point.x,point.y,point.z].map(value=>Math.round(value*100000)).join(",");
 const recordBoundaryEdge=(a,b,sectionKey)=>{const ka=quantizedPoint(a),kb=quantizedPoint(b),key=ka<kb?ka+"|"+kb:kb+"|"+ka;let owners=boundaryEdgeOwners.get(key);if(!owners){owners=new Set();boundaryEdgeOwners.set(key,owners);}owners.add(sectionKey);};
 // Second pass splits the imported anatomical surface into independently
 // replaceable section groups. Every triangle stays with its anatomical part;
 // section boundaries therefore do not depend on the source GLB's mesh naming.
 for(const original of sourceMeshes){
  original.updateWorldMatrix(true,false);
  let geometry=original.geometry.clone();if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part"),attributes=geometry.attributes;
  const sourceNormalMatrix=new THREE.Matrix3().getNormalMatrix(original.matrixWorld);
  const batches=new Map();
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i),partId=String(parts[partIndex]).split("~")[0];
   if(sensitive.has(partId))continue;
   const sectionKey=sectionForPart(partId),mapping=partBoneMap[partId]||{a:rootBoneIndex};
   // Record source-topology edges before splitting the skin into modules. If
   // adjacent anatomical parts share exact edges, these are ideal locations
   // for a weighted transition band rather than a floating patch or capsule.
   const edgePoints=[0,1,2].map(v=>new THREE.Vector3(position.getX(i+v),position.getY(i+v),position.getZ(i+v)).applyMatrix4(original.matrixWorld));
   recordBoundaryEdge(edgePoints[0],edgePoints[1],sectionKey);
   recordBoundaryEdge(edgePoints[1],edgePoints[2],sectionKey);
   recordBoundaryEdge(edgePoints[2],edgePoints[0],sectionKey);
   if(!batches.has(sectionKey))batches.set(sectionKey,{kept:Object.fromEntries(Object.keys(attributes).filter(k=>k!=="_part").map(k=>[k,[]])),skinIndices:[],skinWeights:[],triangles:0});
   const batch=batches.get(sectionKey);
   for(let v=0;v<3;v++){
    const vertex=i+v;
    for(const [key,attribute] of Object.entries(attributes)){
     if(key==="_part")continue;
     for(let c=0;c<attribute.itemSize;c++)batch.kept[key].push(component(attribute,vertex,c));
    }
    const worldPoint=new THREE.Vector3(position.getX(vertex),position.getY(vertex),position.getZ(vertex)).applyMatrix4(original.matrixWorld);
    const alignedPoint=worldPoint.multiplyScalar(scale).add(offset);
    let indices=[mapping.a??rootBoneIndex,0,0,0],weights=[1,0,0,0];
    if(Array.isArray(mapping.shoulders)&&mapping.shoulders.length){
     let nearest=mapping.shoulders[0],nearestDistance=Infinity;
     for(const candidate of mapping.shoulders){const distance=alignedPoint.distanceTo(new THREE.Vector3(...candidate.position));if(distance<nearestDistance){nearest=candidate;nearestDistance=distance;}}
     const t=THREE.MathUtils.clamp(nearestDistance/(mapping.blendRadius||.15),0,1),falloff=1-t*t*(3-2*t);
     indices=[mapping.a??rootBoneIndex,nearest.bone,0,0];weights=[1-falloff,falloff,0,0];
    }else if(mapping.b!==undefined&&mapping.b!==mapping.a&&mapping.start&&mapping.end){
     const startPoint=new THREE.Vector3(...mapping.start),endPoint=new THREE.Vector3(...mapping.end);
     const axis=endPoint.clone().sub(startPoint),axisLengthSq=axis.lengthSq();
     // Project onto the actual bone axis. Endpoint-distance ratios bend skin
     // unpredictably around long segments and shift the blend toward the sides.
     const distal=axisLengthSq>1e-10?THREE.MathUtils.clamp(alignedPoint.clone().sub(startPoint).dot(axis)/axisLengthSq,0,1):.5;
     const proximal=1-distal;
     // Pin each segment end to its matching skeletal joint, then ease into
     // the along-bone blend so joint boundaries cannot drift when articulated.
     const blendFraction=THREE.MathUtils.clamp(mapping.endpointBlendFraction??.18,.05,.4);
     const smooth=t=>{const x=THREE.MathUtils.clamp(t,0,1);return x*x*(3-2*x);};
     const startAnchor=1-smooth(distal/blendFraction),endAnchor=1-smooth((1-distal)/blendFraction);
     const freeWeight=Math.max(0,1-startAnchor-endAnchor),total=startAnchor+endAnchor+freeWeight;
     indices=[mapping.a,mapping.b,0,0];
     weights=[(proximal*freeWeight+startAnchor)/total,(distal*freeWeight+endAnchor)/total,0,0];
     if(startAnchor>.001||endAnchor>.001)anchoredEndpointVertices++;
    }else if(mapping.b!==undefined&&mapping.b!==mapping.a){
     indices=[mapping.a??rootBoneIndex,mapping.b,0,0];weights=[.5,.5,0,0];
    }
    const vertexSlot=batch.skinIndices.length/4,vertexKey=quantizedPoint(alignedPoint);
    let pointOwners=boundaryVertexOwners.get(vertexKey);if(!pointOwners){pointOwners=new Map();boundaryVertexOwners.set(vertexKey,pointOwners);}
    if(!pointOwners.has(sectionKey))pointOwners.set(sectionKey,[]);
    pointOwners.get(sectionKey).push({batch,vertexSlot,normalMatrix:sourceNormalMatrix});
    batch.skinIndices.push(...indices);batch.skinWeights.push(...weights);skinnedVertices++;
   }
   batch.triangles++;sourceTriangles++;visibleTriangles++;
  }
  for(const [sectionKey,batch] of batches)if(batch.kept.position.length)pendingBatches.push({original,sectionKey,batch,attributes});
  geometry.dispose();
 }
 // Vertices on matching anatomical section boundaries must use identical
 // skinning weights. Otherwise the two copies of a shared edge are pulled by
 // different bones during a pose and visibly peel apart even though the
 // source surface was watertight. Average the boundary weights per section,
 // then apply one canonical blend to every copy of that boundary vertex.
 let reconciledBoundaryVertices=0,reconciledBoundaryNormals=0;
 const sectionBoundaryAnchors=new Map();
 for(const [vertexKey,owners] of boundaryVertexOwners){
  if(owners.size<2)continue;
  const sectionBlends=[];
  for(const refs of owners.values()){
   const sums=new Map();
   for(const ref of refs)for(let slot=0;slot<4;slot++){
    const bone=ref.batch.skinIndices[ref.vertexSlot*4+slot],weight=ref.batch.skinWeights[ref.vertexSlot*4+slot];
    if(weight>1e-8)sums.set(bone,(sums.get(bone)||0)+weight/refs.length);
   }
   sectionBlends.push(sums);
  }
  // Shared section edges need shared normals as well as shared skin weights.
  // Otherwise independent meshes expose bright shading seams when articulated.
  const seamNormal=new THREE.Vector3();
  let seamNormalCount=0;
  for(const refs of owners.values())for(const ref of refs){
   const values=ref.batch.kept.normal;
   if(!values)continue;
   const index=ref.vertexSlot*3;
   const worldNormal=new THREE.Vector3(values[index],values[index+1],values[index+2]).applyMatrix3(ref.normalMatrix).normalize();
   if(worldNormal.lengthSq()>1e-8){seamNormal.add(worldNormal);seamNormalCount++;}
  }
  if(seamNormalCount)seamNormal.normalize();
  const combined=new Map();
  for(const blend of sectionBlends)for(const [bone,weight] of blend)combined.set(bone,(combined.get(bone)||0)+weight/sectionBlends.length);
  const strongest=[...combined.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4),total=strongest.reduce((sum,item)=>sum+item[1],0)||1;
  const indices=[0,0,0,0],weights=[0,0,0,0];
  strongest.forEach(([bone,weight],slot)=>{indices[slot]=bone;weights[slot]=weight/total;});
  const point=vertexKey.split(',').map(value=>Number(value)/100000);
  for(const [sectionKey,refs] of owners){
   if(!sectionBoundaryAnchors.has(sectionKey))sectionBoundaryAnchors.set(sectionKey,[]);
   sectionBoundaryAnchors.get(sectionKey).push({point,indices,weights,normal:seamNormal.toArray()});
   for(const ref of refs){
    for(let slot=0;slot<4;slot++){ref.batch.skinIndices[ref.vertexSlot*4+slot]=indices[slot];ref.batch.skinWeights[ref.vertexSlot*4+slot]=weights[slot];}
    if(seamNormalCount&&ref.batch.kept.normal){
     const localNormal=seamNormal.clone().applyMatrix3(ref.normalMatrix.clone().invert()).normalize(),normalOffset=ref.vertexSlot*3;
     ref.batch.kept.normal[normalOffset]=localNormal.x;ref.batch.kept.normal[normalOffset+1]=localNormal.y;ref.batch.kept.normal[normalOffset+2]=localNormal.z;
    }
   }
  }
  reconciledBoundaryVertices++;
  if(seamNormalCount)reconciledBoundaryNormals++;
 }
 // A shared edge can still open if only the exact seam vertices have matching
 // weights: the next ring of vertices on either side may be pulled by
 // different bones. Extend the common seam blend into a narrow surface band
 // on both adjoining sections, fading smoothly back to each section's own
 // weights. This keeps the joint transition continuous during articulation.
 const transitionRadius=.035,cellSize=transitionRadius;
 const smooth01=value=>{const x=THREE.MathUtils.clamp(value,0,1);return x*x*(3-2*x);};
 const anchorBuckets=new Map();
 const cellKey=(x,y,z)=>x+","+y+","+z;
 for(const [sectionKey,anchors] of sectionBoundaryAnchors){
  const buckets=new Map();
  for(const anchor of anchors){
   const cell=anchor.point.map(value=>Math.floor(value/cellSize)),key=cellKey(...cell);
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(anchor);
  }
  anchorBuckets.set(sectionKey,buckets);
 }
 let transitionBlendVertices=0;
 for(const {original,sectionKey,batch} of pendingBatches){
  const buckets=anchorBuckets.get(sectionKey);if(!buckets)continue;
  const positions=batch.kept.position,vertexCount=batch.skinIndices.length/4;
  const normalMatrix=new THREE.Matrix3().getNormalMatrix(original.matrixWorld),inverseNormalMatrix=normalMatrix.clone().invert();
  for(let vertexSlot=0;vertexSlot<vertexCount;vertexSlot++){
   const offsetIndex=vertexSlot*3;
   const alignedPoint=new THREE.Vector3(positions[offsetIndex],positions[offsetIndex+1],positions[offsetIndex+2]).applyMatrix4(original.matrixWorld).multiplyScalar(scale).add(offset);
   const cx=Math.floor(alignedPoint.x/cellSize),cy=Math.floor(alignedPoint.y/cellSize),cz=Math.floor(alignedPoint.z/cellSize);
   let nearest=null,nearestDistanceSq=transitionRadius*transitionRadius;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
    const candidates=buckets.get(cellKey(cx+dx,cy+dy,cz+dz));if(!candidates)continue;
    for(const anchor of candidates){
     const ax=alignedPoint.x-anchor.point[0],ay=alignedPoint.y-anchor.point[1],az=alignedPoint.z-anchor.point[2],distanceSq=ax*ax+ay*ay+az*az;
     if(distanceSq<nearestDistanceSq){nearest=anchor;nearestDistanceSq=distanceSq;}
    }
   }
   if(!nearest)continue;
   const blend=1-smooth01(Math.sqrt(nearestDistanceSq)/transitionRadius);
   if(blend<=.001)continue;
   if(batch.kept.normal&&nearest.normal){
    const normalOffset=vertexSlot*3,localNormal=new THREE.Vector3(batch.kept.normal[normalOffset],batch.kept.normal[normalOffset+1],batch.kept.normal[normalOffset+2]);
    const blendedNormal=localNormal.applyMatrix3(normalMatrix).normalize().lerp(new THREE.Vector3(...nearest.normal),blend).normalize().applyMatrix3(inverseNormalMatrix).normalize();
    batch.kept.normal[normalOffset]=blendedNormal.x;batch.kept.normal[normalOffset+1]=blendedNormal.y;batch.kept.normal[normalOffset+2]=blendedNormal.z;
   }
   const combined=new Map();
   for(let slot=0;slot<4;slot++){
    const bone=batch.skinIndices[vertexSlot*4+slot],weight=batch.skinWeights[vertexSlot*4+slot]*(1-blend);
    if(weight>1e-8)combined.set(bone,(combined.get(bone)||0)+weight);
    const targetBone=nearest.indices[slot],targetWeight=nearest.weights[slot]*blend;
    if(targetWeight>1e-8)combined.set(targetBone,(combined.get(targetBone)||0)+targetWeight);
   }
   const strongest=[...combined.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4),total=strongest.reduce((sum,item)=>sum+item[1],0)||1;
   for(let slot=0;slot<4;slot++){batch.skinIndices[vertexSlot*4+slot]=strongest[slot]?.[0]??0;batch.skinWeights[vertexSlot*4+slot]=(strongest[slot]?.[1]??0)/total;}
   transitionBlendVertices++;
  }
 }
 for(const {original,sectionKey,batch,attributes} of pendingBatches){
  const filtered=new THREE.BufferGeometry();
  for(const [key,values] of Object.entries(batch.kept))filtered.setAttribute(key,new THREE.Float32BufferAttribute(values,attributes[key].itemSize));
  filtered.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(batch.skinIndices,4));
  filtered.setAttribute("skinWeight",new THREE.Float32BufferAttribute(batch.skinWeights,4));
  if(!filtered.getAttribute("normal"))filtered.computeVertexNormals();
  filtered.computeBoundingBox();filtered.computeBoundingSphere();
  const mesh=new THREE.SkinnedMesh(filtered,skinMaterial);
  // The imported skin is a thin articulated shell. Receiving its own shadow
  // map creates dark acne at triangle and joint boundaries, which reads as
  // holes even when the reconciled skin surface is geometrically closed.
  // Keep casting shadows onto the scene, but do not self-shadow this shell.
  mesh.name="Male skinned surface · "+original.name+" · "+sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData.skinLayer=true;mesh.userData.skinSection=sectionKey;
  mesh.applyMatrix4(original.matrixWorld);getSectionGroup(sectionKey).add(mesh);meshCount++;
 }
 if(meshCount<1||visibleTriangles<1000||skinnedVertices<3000)throw new Error("Male skin asset did not contain enough skinned surface geometry.");
 root.add(group);root.updateMatrixWorld(true);skeleton.update();
 group.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.bind(skeleton);});
 const sectionCounts=Object.fromEntries([...sectionGroups].map(([key,section])=>[key,{meshCount:section.children.length,visibleTriangles:section.children.reduce((sum,mesh)=>sum+mesh.geometry.getAttribute("position").count/3,0)}]));
 const sharedBoundaryEdges=[...boundaryEdgeOwners.entries()].filter(([,owners])=>owners.size>1);
 const boundaryPairs={};
 for(const [,owners] of sharedBoundaryEdges){const keys=[...owners].sort();for(let a=0;a<keys.length;a++)for(let b=a+1;b<keys.length;b++){const pair=keys[a]+" <-> "+keys[b];boundaryPairs[pair]=(boundaryPairs[pair]||0)+1;}}
 const requiredSections=["torso-head","upper-arm-l","upper-arm-r","forearm-l","forearm-r","hand-l","hand-r","thigh-l","thigh-r","lower-leg-l","lower-leg-r","foot-l","foot-r"];
 const missingSections=requiredSections.filter(key=>!sectionCounts[key]);
 if(missingSections.length)throw new Error("Male skin is missing independently replaceable sections: "+missingSections.join(", "));
 return{group,sections:Object.fromEntries(sectionGroups),sectionCounts,receivesShadow:[...sectionGroups.values()].some(section=>section.children.some(mesh=>mesh.receiveShadow)),boundaryTopology:{uniqueEdges:boundaryEdgeOwners.size,sharedSectionEdges:sharedBoundaryEdges.length,sharedBoundaryVertices:reconciledBoundaryVertices,sharedBoundaryNormals:reconciledBoundaryNormals,transitionBlendVertices,transitionRadius,sectionPairs:boundaryPairs},anchoredEndpointVertices,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}
