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
 const sectionEdgeCounts=new Map(),sectionVertexWeights=new Map(),sectionVertexNormals=new Map(),sectionMappings=new Map(),pendingBatches=[];
 const quantizedPoint=point=>[point.x,point.y,point.z].map(value=>Math.round(value*100000)).join(",");
 const recordSectionEdge=(a,b,sectionKey)=>{
  const ka=quantizedPoint(a),kb=quantizedPoint(b),key=ka<kb?ka+"|"+kb:kb+"|"+ka;
  if(!sectionEdgeCounts.has(sectionKey))sectionEdgeCounts.set(sectionKey,new Map());
  const edges=sectionEdgeCounts.get(sectionKey),entry=edges.get(key)||{a:ka,b:kb,count:0,points:[a.clone(),b.clone()]};
  entry.count++;edges.set(key,entry);
 };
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
   if(!sectionMappings.has(sectionKey))sectionMappings.set(sectionKey,mapping);
   // Record each section's own triangle edges. Boundary loops are sealed
   // within that section only; no edge or vertex is shared across appendages.
   const edgePoints=[0,1,2].map(v=>new THREE.Vector3(position.getX(i+v),position.getY(i+v),position.getZ(i+v)).applyMatrix4(original.matrixWorld));
   recordSectionEdge(edgePoints[0],edgePoints[1],sectionKey);
   recordSectionEdge(edgePoints[1],edgePoints[2],sectionKey);
   recordSectionEdge(edgePoints[2],edgePoints[0],sectionKey);
   if(!batches.has(sectionKey))batches.set(sectionKey,{kept:Object.fromEntries(Object.keys(attributes).filter(k=>k!=="_part").map(k=>[k,[]])),skinIndices:[],skinWeights:[],triangles:0});
   const batch=batches.get(sectionKey);
   for(let v=0;v<3;v++){
    const vertex=i+v;
    for(const [key,attribute] of Object.entries(attributes)){
     if(key==="_part")continue;
     for(let c=0;c<attribute.itemSize;c++)batch.kept[key].push(component(attribute,vertex,c));
    }
    const worldPoint=new THREE.Vector3(position.getX(vertex),position.getY(vertex),position.getZ(vertex)).applyMatrix4(original.matrixWorld);
    const sourceWorldPoint=worldPoint.clone();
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
    const sourceKey=quantizedPoint(sourceWorldPoint);
    if(!sectionVertexWeights.has(sectionKey))sectionVertexWeights.set(sectionKey,new Map());
    if(!sectionVertexWeights.get(sectionKey).has(sourceKey))sectionVertexWeights.get(sectionKey).set(sourceKey,{indices:[...indices],weights:[...weights]});
    if(attributes.normal){
     if(!sectionVertexNormals.has(sectionKey))sectionVertexNormals.set(sectionKey,new Map());
     if(!sectionVertexNormals.get(sectionKey).has(sourceKey)){
      const normal=new THREE.Vector3(attributes.normal.getX(vertex),attributes.normal.getY(vertex),attributes.normal.getZ(vertex)).applyMatrix3(sourceNormalMatrix).normalize();
      sectionVertexNormals.get(sectionKey).set(sourceKey,normal);
     }
    }
    batch.skinIndices.push(...indices);batch.skinWeights.push(...weights);skinnedVertices++;
   }
   batch.triangles++;sourceTriangles++;visibleTriangles++;
  }
  for(const [sectionKey,batch] of batches)if(batch.kept.position.length)pendingBatches.push({original,sectionKey,batch,attributes});
  geometry.dispose();
 }
 // Each anatomical shell is independently skinned. Do not average weights or
 // normals across section boundaries and do not create cross-section transition
 // bands: adjacent shells must never pull, wrinkle, or trench one another.
 let reconciledBoundaryVertices=0,reconciledBoundaryNormals=0;
 let transitionBlendVertices=0,closedShellBoundaryLoops=0,closedShellCapTriangles=0,overlapSleeveCount=0;const overlapSleeveSections=new Set(),overlapSleeveEndpoints=new Set(),boundaryLoopProximities=[];
 const capMeshes=[];
 for(const [sectionKey,edgeMap] of sectionEdgeCounts){
  const boundary=[...edgeMap.values()].filter(edge=>edge.count===1),adjacency=new Map(),pointByKey=new Map();
  for(const edge of boundary){
   for(const [key,point] of [[edge.a,edge.points[0]],[edge.b,edge.points[1]]]){
    if(!adjacency.has(key))adjacency.set(key,[]);
    adjacency.get(key).push(key===edge.a?edge.b:edge.a);pointByKey.set(key,point);
   }
  }
  const visited=new Set(),weightsByPoint=sectionVertexWeights.get(sectionKey)||new Map(),normalsByPoint=sectionVertexNormals.get(sectionKey)||new Map();
  for(const edge of boundary){
   const seed=edge.a<edge.b?edge.a+"|"+edge.b:edge.b+"|"+edge.a;if(visited.has(seed))continue;
   const loop=[edge.a],start=edge.a;let previous=edge.a,current=edge.b;visited.add(seed);
   for(let guard=0;guard<boundary.length+2;guard++){
    loop.push(current);const neighbors=adjacency.get(current)||[];
    const next=neighbors.find(key=>key!==previous&&!visited.has(current<key?current+"|"+key:key+"|"+current));
    if(!next){if(current===start)break;const closing=neighbors.find(key=>key===start);if(closing){visited.add(current<start?current+"|"+start:start+"|"+current);current=start;loop.push(start);}break;}
    visited.add(current<next?current+"|"+next:next+"|"+current);previous=current;current=next;
    if(current===start){loop.push(start);break;}
   }
   // The traversal closes by returning to its first vertex. That repeated
   // terminal vertex is an edge marker, not another polygon corner: retaining
   // it creates zero-length contour edges and degenerate cap triangles.
   if(current===start&&loop.length>1&&loop[loop.length-1]===start)loop.pop();
   if(loop.length<3||current!==start)continue;
   const points=loop.map(key=>pointByKey.get(key));if(points.length<3)continue;
   const center=points.reduce((sum,point)=>sum.add(point),new THREE.Vector3()).multiplyScalar(1/points.length);
   const normal=new THREE.Vector3();
   for(let i=0;i<points.length;i++){const a=points[i].clone().sub(center),b=points[(i+1)%points.length].clone().sub(center);normal.add(new THREE.Vector3().crossVectors(a,b));}
   if(normal.lengthSq()<1e-12)continue;normal.normalize();
   const u=points[1].clone().sub(points[0]).normalize(),v=new THREE.Vector3().crossVectors(normal,u).normalize();
   const contour=points.map(point=>new THREE.Vector2(point.clone().sub(center).dot(u),point.clone().sub(center).dot(v)));
   const triangles=THREE.ShapeUtils.triangulateShape(contour,[]);
   if(!triangles.length)continue;
   const capGeometry=new THREE.BufferGeometry(),positions=[],normals=[],skinIndices=[],skinWeights=[];
   const mapping=sectionMappings.get(sectionKey),segmentMapping=mapping&&mapping.a!==mapping.b&&mapping.start&&mapping.end;
   const alignedCenter=center.clone().multiplyScalar(scale).add(offset);
   const startPoint=segmentMapping?new THREE.Vector3(...mapping.start):null;
   const endPoint=segmentMapping?new THREE.Vector3(...mapping.end):null;
   const sleeveLength=sectionKey.startsWith("upper-arm-")?.085:.055;
   const proximalDistance=segmentMapping?alignedCenter.distanceTo(startPoint):null;
   const distalDistance=segmentMapping?alignedCenter.distanceTo(endPoint):null;
   const axis=segmentMapping?endPoint.clone().sub(startPoint):null;
   const axisLengthSq=axis?axis.lengthSq():0;
   const axisT=axisLengthSq>1e-10?alignedCenter.clone().sub(startPoint).dot(axis)/axisLengthSq:null;
   const nearestEndpoint=segmentMapping?(axisT<=.5?"start":"end"):null;
   const nearestDistance=segmentMapping?Math.min(proximalDistance,distalDistance):Infinity;
   if(segmentMapping)boundaryLoopProximities.push({section:sectionKey,proximalDistance:Number(proximalDistance.toFixed(4)),distalDistance:Number(distalDistance.toFixed(4)),axisT:Number(axisT.toFixed(4)),nearestEndpoint,nearestDistance:Number(nearestDistance.toFixed(4))});
   const makeOverlapSleeve=!!segmentMapping&&["upper-arm-l","upper-arm-r","forearm-l","forearm-r","thigh-l","thigh-r","lower-leg-l","lower-leg-r"].includes(sectionKey)&&nearestDistance<.3;
   const sleeveBone=nearestEndpoint==="end"?mapping.b:mapping.a;
   const extension=makeOverlapSleeve?(nearestEndpoint==="end"?endPoint.clone().sub(startPoint):startPoint.clone().sub(endPoint)).normalize().multiplyScalar(sleeveLength):null;
   const ringCount=loop.length;
   for(const key of loop){
    const point=pointByKey.get(key),influence=weightsByPoint.get(key),normal=normalsByPoint.get(key);
    if(!influence)throw new Error("Male skin shell cap is missing its source-joint weights: "+sectionKey);
    if(!normal)throw new Error("Male skin shell cap is missing its smooth boundary normal: "+sectionKey);
    positions.push(point.x,point.y,point.z);normals.push(normal.x,normal.y,normal.z);skinIndices.push(...influence.indices);skinWeights.push(...influence.weights);
   }
   let capIndices=[],sleeveSurfaceIndices=[],capRingStart=0;
   if(makeOverlapSleeve){
    for(const key of loop){
     const point=pointByKey.get(key),normal=normalsByPoint.get(key),extended=point.clone().add(extension);
     positions.push(extended.x,extended.y,extended.z);normals.push(normal.x,normal.y,normal.z);
     skinIndices.push(sleeveBone,0,0,0);skinWeights.push(1,0,0,0);
    }
    sleeveSurfaceIndices=[];
    for(let index=0;index<ringCount;index++){
     const next=(index+1)%ringCount,a=index,b=next,c=ringCount+next,d=ringCount+index;
     sleeveSurfaceIndices.push(a,b,c,a,c,d);
    }
    capRingStart=positions.length/3;const capNormal=extension.clone().normalize();
    for(const key of loop){
     const extended=pointByKey.get(key).clone().add(extension);
     positions.push(extended.x,extended.y,extended.z);normals.push(capNormal.x,capNormal.y,capNormal.z);
     skinIndices.push(sleeveBone,0,0,0);skinWeights.push(1,0,0,0);
    }
    capIndices=triangles.flat().map(index=>capRingStart+index);
    capIndices.push(...sleeveSurfaceIndices);
    overlapSleeveCount++;overlapSleeveSections.add(sectionKey);overlapSleeveEndpoints.add(sectionKey+":"+nearestEndpoint);
   }else{
    capRingStart=positions.length/3;
    for(const key of loop){
     const point=pointByKey.get(key),normal=normalsByPoint.get(key),influence=weightsByPoint.get(key);
     if(!normal||!influence)throw new Error("Male skin shell cap is missing boundary attributes: "+sectionKey);
     positions.push(point.x,point.y,point.z);normals.push(normal.x,normal.y,normal.z);
     skinIndices.push(...influence.indices);skinWeights.push(...influence.weights);
    }
    capIndices=triangles.flat().map(index=>capRingStart+index);
   }
   // Subdivide each cap triangle around an interior point and gently dome that
   // point along the shell's outward normal. This avoids the visibly flat,
   // paper-like patches produced by a single planar triangulation of a curved
   // anatomical opening, while retaining each shell's own bone influences.
   const capCenter=new THREE.Vector3();
   for(let index=0;index<ringCount;index++){
    const offset=(capRingStart+index)*3;
    capCenter.add(new THREE.Vector3(positions[offset],positions[offset+1],positions[offset+2]));
   }
   capCenter.multiplyScalar(1/ringCount);
   let capRadius=0;
   for(let index=0;index<ringCount;index++){
    const offset=(capRingStart+index)*3;
    capRadius=Math.max(capRadius,new THREE.Vector3(positions[offset],positions[offset+1],positions[offset+2]).distanceTo(capCenter));
   }
   const originalCapTriangles=triangles;
   const curvedCapIndices=[];
   for(const triangle of originalCapTriangles){
    const vertexIds=triangle.map(index=>capRingStart+index);
    const points=vertexIds.map(index=>new THREE.Vector3(positions[index*3],positions[index*3+1],positions[index*3+2]));
    const centroid=points[0].clone().add(points[1]).add(points[2]).multiplyScalar(1/3);
    const radial=THREE.MathUtils.clamp(centroid.distanceTo(capCenter)/(capRadius||1),0,1);
    const normal=vertexIds.reduce((sum,index)=>sum.add(new THREE.Vector3(normals[index*3],normals[index*3+1],normals[index*3+2])),new THREE.Vector3()).normalize();
    centroid.addScaledVector(normal,capRadius*.16*(1-radial));
    const centerIndex=positions.length/3;
    positions.push(centroid.x,centroid.y,centroid.z);normals.push(normal.x,normal.y,normal.z);
    if(makeOverlapSleeve){
     skinIndices.push(sleeveBone,0,0,0);skinWeights.push(1,0,0,0);
    }else{
     const blended=new Map();
     for(const vertexId of vertexIds)for(let slot=0;slot<4;slot++){
      const weight=skinWeights[vertexId*4+slot]/3;
      if(weight>1e-6){const bone=skinIndices[vertexId*4+slot];blended.set(bone,(blended.get(bone)||0)+weight);}
     }
     const top=[...blended].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((sum,item)=>sum+item[1],0)||1;
     const ids=[0,0,0,0],values=[0,0,0,0];
     top.forEach(([bone,weight],slot)=>{ids[slot]=bone;values[slot]=weight/total;});
     skinIndices.push(...ids);skinWeights.push(...values);
    }
    curvedCapIndices.push(vertexIds[0],vertexIds[1],centerIndex,vertexIds[1],vertexIds[2],centerIndex,vertexIds[2],vertexIds[0],centerIndex);
   }
   capIndices=curvedCapIndices.concat(sleeveSurfaceIndices);
   capGeometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
   capGeometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
   capGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
   capGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
   capGeometry.setIndex(capIndices);capGeometry.computeBoundingBox();capGeometry.computeBoundingSphere();
   capMeshes.push({sectionKey,geometry:capGeometry});closedShellBoundaryLoops++;closedShellCapTriangles+=triangles.length*3;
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
 for(const cap of capMeshes){
  const mesh=new THREE.SkinnedMesh(cap.geometry,skinMaterial);
  mesh.name="Male sealed shell end cap · "+cap.sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData={skinLayer:true,skinSection:cap.sectionKey,independentlyReplaceable:true,sealedShellEnd:true};
  getSectionGroup(cap.sectionKey).add(mesh);meshCount++;
 }
 if(meshCount<1||visibleTriangles<1000||skinnedVertices<3000)throw new Error("Male skin asset did not contain enough skinned surface geometry.");
 root.add(group);root.updateMatrixWorld(true);skeleton.update();
 group.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.bind(skeleton);});
 const sectionCounts=Object.fromEntries([...sectionGroups].map(([key,section])=>[key,{meshCount:section.children.length,visibleTriangles:section.children.reduce((sum,mesh)=>sum+mesh.geometry.getAttribute("position").count/3,0)}]));
 const sectionBoneUsage=Object.fromEntries([...sectionGroups].map(([key,section])=>{
  const used=new Set();
  for(const mesh of section.children){
   const indices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
   for(let vertex=0;vertex<indices.count;vertex++)for(let slot=0;slot<4;slot++)if(weights.array[vertex*4+slot]>1e-5)used.add(skeleton.bones[indices.array[vertex*4+slot]]?.name||"UNKNOWN");
  }
  return[key,[...used].sort()];
 }));
 // Enforce the independent-shell contract at runtime: a section may only
 // reference the joints explicitly assigned to its own anatomical segment.
 const sectionBoneViolations=[];
 for(const [key,section] of sectionGroups){
  const mapping=sectionMappings.get(key);
  const allowed=key==="torso-head"
   ?new Set(["Male skin rig · root","Male skin rig · spine","Male skin rig · neck"])
   :new Set([mapping?.a,mapping?.b,...(mapping?.shoulders||[]).map(item=>item.bone??item.b)].filter(index=>Number.isInteger(index)).map(index=>skeleton.bones[index]?.name));
  for(const mesh of section.children){
   const indices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
   for(let vertex=0;vertex<indices.count;vertex++)for(let slot=0;slot<4;slot++){
    if(weights.array[vertex*4+slot]<=1e-5)continue;
    const boneName=skeleton.bones[indices.array[vertex*4+slot]]?.name||"UNKNOWN";
    if(!allowed.has(boneName))sectionBoneViolations.push({section:key,bone:boneName});
   }
  }
 }
 if(sectionBoneViolations.length)throw new Error("Male skin sections contain cross-section joint influences: "+JSON.stringify(sectionBoneViolations.slice(0,12)));
 const sharedBoundaryEdges=[];
 const boundaryPairs={};
 const requiredSections=["torso-head","upper-arm-l","upper-arm-r","forearm-l","forearm-r","hand-l","hand-r","thigh-l","thigh-r","lower-leg-l","lower-leg-r","foot-l","foot-r"];
 const missingSections=requiredSections.filter(key=>!sectionCounts[key]);
 if(missingSections.length)throw new Error("Male skin is missing independently replaceable sections: "+missingSections.join(", "));
 return{group,sections:Object.fromEntries(sectionGroups),sectionCounts,sectionBoneUsage,receivesShadow:[...sectionGroups.values()].some(section=>section.children.some(mesh=>mesh.receiveShadow)),boundaryTopology:{uniqueEdges:[...sectionEdgeCounts.values()].reduce((sum,edges)=>sum+edges.size,0),sharedSectionEdges:sharedBoundaryEdges.length,sharedBoundaryVertices:reconciledBoundaryVertices,sharedBoundaryNormals:reconciledBoundaryNormals,transitionBlendVertices,closedShellBoundaryLoops,closedShellCapTriangles,overlapSleeveCount,overlapSleeveSections:[...overlapSleeveSections].sort(),overlapSleeveEndpoints:[...overlapSleeveEndpoints].sort(),boundaryLoopProximities,sectionPairs:boundaryPairs},anchoredEndpointVertices,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}
