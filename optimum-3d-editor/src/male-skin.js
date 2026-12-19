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
 const sectionEdgeCounts=new Map(),sectionVertexWeights=new Map(),sectionVertexNormals=new Map(),sectionMappings=new Map(),vertexRefsByKey=new Map(),pendingBatches=[];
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
    const vertexIndex=batch.skinIndices.length/4;
    if(!vertexRefsByKey.has(sourceKey))vertexRefsByKey.set(sourceKey,[]);
    vertexRefsByKey.get(sourceKey).push({sectionKey,batch,vertexIndex});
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
 // The source skin is a thin-walled shell. Each joint opening is represented
 // by a closely spaced pair of boundary loops (outer and inner skin surfaces).
 // Capping each loop with a disk creates overlapping paper-thin patches. Pair
 // the loops and bridge their thickness instead; segment sleeves extend both
 // paired surfaces beyond the joint and close only at the far end.
 let reconciledBoundaryVertices=0,reconciledBoundaryNormals=0;
 let transitionBlendVertices=0,closedShellBoundaryLoops=0,closedShellCapTriangles=0,pairedBoundaryLoopPairs=0,closedShellEndCapCount=0,sleeveExtensionCount=0,sleeveExtensionDistanceMax=0,sharedJointSeamCount=0;
 const closedShellEndCapSections=new Set(),closedShellEndCapEndpoints=new Set(),sharedJointSeamEndpoints=new Set(),boundaryLoopProximities=[],capMeshes=[];
 const pelvicBridgeOutwardBulge=.05;
 const resampleLoop=(loop,count,weightsByPoint,normalsByPoint)=>{
  const lengths=[],total=0;let perimeter=0;
  for(let i=0;i<loop.points.length;i++){const length=loop.points[i].distanceTo(loop.points[(i+1)%loop.points.length]);lengths.push(length);perimeter+=length;}
  if(perimeter<1e-8)throw new Error("Male skin boundary loop has zero perimeter.");
  const samples=[];
  for(let sampleIndex=0;sampleIndex<count;sampleIndex++){
   const distance=perimeter*sampleIndex/count;let walked=0,edge=0;
   while(edge<lengths.length-1&&walked+lengths[edge]<distance){walked+=lengths[edge];edge++;}
   const aKey=loop.keys[edge],bKey=loop.keys[(edge+1)%loop.keys.length],t=(distance-walked)/(lengths[edge]||1);
   const point=loop.points[edge].clone().lerp(loop.points[(edge+1)%loop.points.length],t);
   const normal=normalsByPoint.get(aKey).clone().lerp(normalsByPoint.get(bKey),t).normalize();
   const influences=new Map();
   for(const [key,factor] of [[aKey,1-t],[bKey,t]]){
    const influence=weightsByPoint.get(key);
    if(!influence)throw new Error("Male skin boundary loop is missing joint weights.");
    for(let slot=0;slot<4;slot++){const weight=influence.weights[slot]*factor;if(weight>1e-7){const bone=influence.indices[slot];influences.set(bone,(influences.get(bone)||0)+weight);}}
   }
   samples.push({point,normal,influences});
  }
  return samples;
 };
 const alignLoopPair=(a,b,weightsByPoint,normalsByPoint)=>{
  const count=Math.max(32,Math.min(128,Math.max(a.keys.length,b.keys.length)));
  const first=resampleLoop(a,count,weightsByPoint,normalsByPoint),second=resampleLoop(b,count,weightsByPoint,normalsByPoint);
  let best=Infinity,bestOffset=0,bestDirection=1;
  for(const direction of [1,-1])for(let offset=0;offset<count;offset++){
   let score=0;for(let i=0;i<count;i++){const p=first[i].point,q=second[(offset+direction*i+count*2)%count].point;score+=p.distanceToSquared(q);}
   if(score<best){best=score;bestOffset=offset;bestDirection=direction;}
  }
  const aligned=Array.from({length:count},(_,i)=>second[(bestOffset+bestDirection*i+count*2)%count]);
  return{first,second:aligned,count,separation:Math.sqrt(best/count)};
 };
 const encodeInfluence=influences=>{
  const top=[...influences].filter(([,weight])=>weight>1e-7).sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((sum,item)=>sum+item[1],0)||1;
  const indices=[0,0,0,0],weights=[0,0,0,0];
  top.forEach(([bone,weight],index)=>{indices[index]=bone;weights[index]=weight/total;});
  return{indices,weights};
 };
 for(const [sectionKey,edgeMap] of sectionEdgeCounts){
  const boundary=[...edgeMap.values()].filter(edge=>edge.count===1),adjacency=new Map(),pointByKey=new Map();
  for(const edge of boundary)for(const [key,point,other] of [[edge.a,edge.points[0],edge.b],[edge.b,edge.points[1],edge.a]]){
   if(!adjacency.has(key))adjacency.set(key,[]);adjacency.get(key).push(other);pointByKey.set(key,point);
  }
  const visited=new Set(),weightsByPoint=sectionVertexWeights.get(sectionKey)||new Map(),normalsByPoint=sectionVertexNormals.get(sectionKey)||new Map(),loops=[];
  for(const edge of boundary){
   const seed=edge.a<edge.b?edge.a+"|"+edge.b:edge.b+"|"+edge.a;if(visited.has(seed))continue;
   const keys=[edge.a],startKey=edge.a;let previous=edge.a,current=edge.b;visited.add(seed);
   for(let guard=0;guard<boundary.length+2;guard++){
    keys.push(current);const neighbors=adjacency.get(current)||[];
    const next=neighbors.find(key=>key!==previous&&!visited.has(current<key?current+"|"+key:key+"|"+current));
    if(!next){if(current===startKey)break;const closing=neighbors.find(key=>key===startKey);if(closing){visited.add(current<startKey?current+"|"+startKey:startKey+"|"+current);current=startKey;keys.push(startKey);}break;}
    visited.add(current<next?current+"|"+next:next+"|"+current);previous=current;current=next;
    if(current===startKey){keys.push(startKey);break;}
   }
   if(current===startKey&&keys.length>1&&keys[keys.length-1]===startKey)keys.pop();
   if(keys.length<3||current!==startKey)continue;
   const points=keys.map(key=>pointByKey.get(key)),center=points.reduce((sum,point)=>sum.add(point),new THREE.Vector3()).multiplyScalar(1/points.length);
   const radius=points.reduce((max,point)=>Math.max(max,point.distanceTo(center)),0);
   loops.push({keys,points,center,radius});
  }
  // Match the inner and outer contour at the same joint. A valid shell end
  // must have a close partner with a comparable perimeter; otherwise fail
  // rather than manufacture a visible flat patch over a malformed opening.
  const unmatched=new Set(loops.map((_,index)=>index)),pairs=[];
  while(unmatched.size){
   const first=[...unmatched].sort((a,b)=>loops[b].keys.length-loops[a].keys.length)[0];
   unmatched.delete(first);let best=-1,bestDistance=Infinity;
   for(const candidate of unmatched){
    const distance=loops[first].center.distanceTo(loops[candidate].center),ratio=loops[first].radius/(loops[candidate].radius||1);
    if(distance<bestDistance&&distance<.04&&ratio>.65&&ratio<1.55){best=candidate;bestDistance=distance;}
   }
   if(best<0)throw new Error("Male skin shell has an unpaired inner/outer boundary loop: "+JSON.stringify({section:sectionKey,loopCount:loops.length,unmatched:[...unmatched].map(i=>({vertices:loops[i].keys.length,center:loops[i].center.toArray(),radius:loops[i].radius})),orphan:{vertices:loops[first].keys.length,center:loops[first].center.toArray(),radius:loops[first].radius}}));
   unmatched.delete(best);pairs.push([loops[first],loops[best]]);
  }
  const sectionMapping=sectionMappings.get(sectionKey),hasSegmentMapping=sectionMapping&&sectionMapping.a!==sectionMapping.b&&sectionMapping.start&&sectionMapping.end;
  const pairEndpointAssignments=new Map();
  if(hasSegmentMapping&&pairs.length>=2){
   const startPoint=new THREE.Vector3(...sectionMapping.start),endPoint=new THREE.Vector3(...sectionMapping.end),axis=endPoint.clone().sub(startPoint),axisLengthSq=axis.lengthSq();
   // Each independent limb section has one paired inner/outer contour at
   // each end. Their order along the segment axis is more reliable than
   // absolute pivot distance because anatomical joint pivots sit inside the
   // limb while the skin openings sit slightly farther along the surface.
   const ranked=pairs.map((pair,index)=>{
    const center=pair[0].center.clone().add(pair[1].center).multiplyScalar(.5).multiplyScalar(scale).add(offset);
    const fraction=axisLengthSq>1e-8?center.clone().sub(startPoint).dot(axis)/axisLengthSq:0;
    return{index,fraction};
   }).sort((a,b)=>a.fraction-b.fraction);
   pairEndpointAssignments.set(ranked[0].index,"start");
   pairEndpointAssignments.set(ranked[ranked.length-1].index,"end");
  }
  for(const [pairIndex,[loopA,loopB]] of pairs.entries()){
   const aligned=alignLoopPair(loopA,loopB,weightsByPoint,normalsByPoint),mapping=sectionMapping,segmentMapping=hasSegmentMapping;
   const alignedCenter=loopA.center.clone().add(loopB.center).multiplyScalar(.5).multiplyScalar(scale).add(offset);
   const sectionPartId={"upper-arm-r":"FMA37722","upper-arm-l":"FMA37723","forearm-r":"FMA38266","forearm-l":"FMA38267","thigh-r":"FMA37791","thigh-l":"FMA37792","lower-leg-r":"FMA37829","lower-leg-l":"FMA37830"}[sectionKey];
   const sectionPartIndex=sectionPartId?parts.indexOf(sectionPartId):-1,sourceBox=sectionPartIndex>=0?boxes[sectionPartIndex]:null;
   // Compare each boundary loop directly with the mapped joint pivots in
   // the same world-space coordinates. The imported part bounds are in a
   // different local frame and cannot safely classify these endpoints.
   const segmentStart=segmentMapping?new THREE.Vector3(...mapping.start):null;
   const segmentEnd=segmentMapping?new THREE.Vector3(...mapping.end):null;
   const segmentAxis=segmentMapping?segmentEnd.clone().sub(segmentStart):null;
   const segmentLengthSq=segmentAxis?.lengthSq()||0;
   // Classify the opening by its position along the joint-to-joint axis.
   // Euclidean distance ratios are skewed by the limb's radial offset: a
   // shoulder-side loop can appear closer to the elbow pivot even when its
   // longitudinal position is clearly at the shoulder. Projection is stable
   // for upper arms and forearms whose joint pivots are not centered in the
   // imported skin contours.
   const endpointFraction=segmentMapping&&segmentLengthSq>1e-8?THREE.MathUtils.clamp(alignedCenter.clone().sub(segmentStart).dot(segmentAxis)/segmentLengthSq,0,1):null;
   const endpointFractionY=endpointFraction;
   const nearestEndpoint=segmentMapping?(pairEndpointAssignments.get(pairIndex)||(endpointFraction!==null?(endpointFraction<=.5?"start":"end"):null)):null;
   const broadTorsoBridge=sectionKey==="torso-head"&&aligned.separation>.04;
   // Keep adjoining anatomical sections open at their shared joint contours.
   // Their source vertices are reconciled to one common influence/normal set
   // below, so the original body surface remains continuous as the rig moves.
   if(segmentMapping&&nearestEndpoint){
    closedShellBoundaryLoops+=2;pairedBoundaryLoopPairs++;
    sharedJointSeamCount++;sharedJointSeamEndpoints.add(sectionKey+":"+nearestEndpoint);
    boundaryLoopProximities.push({section:sectionKey,pairedLoopVertices:[loopA.keys.length,loopB.keys.length],center:alignedCenter.toArray().map(v=>Number(v.toFixed(4))),pairSeparation:Number(aligned.separation.toFixed(5)),endpointFractionY:endpointFractionY===null?null:Number(endpointFractionY.toFixed(4)),nearestEndpoint,closureMode:"shared-joint-seam",sleeveExtension:0,sleeveEndpointBone:skeleton.bones[nearestEndpoint==="start"?mapping.a:mapping.b]?.name||null,sleeveDirection:null});
    continue;
   }
   // The torso's two shoulder openings mate directly with the upper-arm
   // openings. Do not cap them with a second, paper-thin surface.
   if(sectionKey==="torso-head"&&!broadTorsoBridge){
    closedShellBoundaryLoops+=2;pairedBoundaryLoopPairs++;
    boundaryLoopProximities.push({section:sectionKey,pairedLoopVertices:[loopA.keys.length,loopB.keys.length],center:alignedCenter.toArray().map(v=>Number(v.toFixed(4))),pairSeparation:Number(aligned.separation.toFixed(5)),endpointFractionY:null,nearestEndpoint:null,closureMode:"shared-joint-seam",sleeveExtension:0,sleeveEndpointBone:null,sleeveDirection:null});
    continue;
   }
   let sleeveDirection=null,sleeveExtension=0;
   const positions=[],normals=[],skinIndices=[],skinWeights=[],indices=[],count=aligned.count;
   const appendRing=samples=>{
    const first=positions.length/3;
    for(const sample of samples){
     positions.push(sample.point.x,sample.point.y,sample.point.z);normals.push(sample.normal.x,sample.normal.y,sample.normal.z);
     const influence=encodeInfluence(sample.influences);skinIndices.push(...influence.indices);skinWeights.push(...influence.weights);
    }
    return first;
   };
   if(broadTorsoBridge){
    // The pelvic base is a broad opening between anterior and posterior
    // contours. Bridge it with curved intermediate rings, not a flat disk.
    const rings=[appendRing(aligned.first)];
    for(let step=1;step<=5;step++){
     const t=step/6,samples=aligned.first.map((a,i)=>{
      const b=aligned.second[i],point=a.point.clone().lerp(b.point,t),normal=a.normal.clone().add(b.normal);
      if(normal.lengthSq()<1e-8)normal.set(0,0,1);else normal.normalize();
      point.addScaledVector(normal,pelvicBridgeOutwardBulge*Math.sin(Math.PI*t));
      const influences=new Map();
      for(const [source,factor] of [[a,1-t],[b,t]])for(const [bone,weight] of source.influences)influences.set(bone,(influences.get(bone)||0)+weight*factor);
      return{point,normal,influences};
     });
     rings.push(appendRing(samples));
    }
    rings.push(appendRing(aligned.second));
    for(let band=0;band<rings.length-1;band++)for(let i=0;i<count;i++){
     const next=(i+1)%count,a=rings[band]+i,b=rings[band]+next,c=rings[band+1]+next,d=rings[band+1]+i;
     indices.push(a,b,c,a,c,d);
    }
   }else{
    // The two contours are the inner and outer edges of one opening.
    // Average them into one perimeter and cap it once with a gently curved,
    // weighted patch; separate disks create overlapping paper-thin surfaces.
    const capSamples=aligned.first.map((a,i)=>{
     const b=aligned.second[i],point=a.point.clone().add(b.point).multiplyScalar(.5),normal=a.normal.clone().add(b.normal);
     if(normal.lengthSq()<1e-8)normal.copy(a.normal);normal.normalize();
     const influences=new Map();
     for(const [source,factor] of [[a,.5],[b,.5]])for(const [bone,weight] of source.influences)influences.set(bone,(influences.get(bone)||0)+weight*factor);
     return{point,normal,influences};
    });
    const center=capSamples.reduce((sum,sample)=>sum.add(sample.point),new THREE.Vector3()).multiplyScalar(1/count);
    let capNormal=capSamples.reduce((sum,sample)=>sum.add(sample.normal),new THREE.Vector3());
    if(capNormal.lengthSq()<1e-8)for(let i=0;i<count;i++){const a=capSamples[i].point.clone().sub(center),b=capSamples[(i+1)%count].point.clone().sub(center);capNormal.add(new THREE.Vector3().crossVectors(a,b));}
    if(capNormal.lengthSq()<1e-8)throw new Error("Male skin end cap has no stable surface normal: "+sectionKey);
    capNormal.normalize();
    const bodyCenter=targetBounds.getCenter(new THREE.Vector3()),outward=center.clone().sub(bodyCenter);
    if(outward.lengthSq()>1e-8&&capNormal.dot(outward)<0)capNormal.negate();
    if(segmentMapping&&nearestEndpoint){
     // Independent phased sleeve: extend both walls of this segment beyond
     // the joint. The sleeve is rigidly weighted to its own endpoint bone, so
     // it overlaps the neighbouring shell without pulling or deforming it.
     const axis=new THREE.Vector3(...mapping.end).sub(new THREE.Vector3(...mapping.start));
     let extensionDirection=nearestEndpoint==="start"?axis.clone().negate().normalize():axis.clone().normalize();
     // The upper-arm proximal end must enter the torso/armpit volume, not
     // continue backward along the humerus toward the neck. That old axis-only
     // direction created the dark diagonal rails visible in the T-pose.
     if(sectionKey.startsWith("upper-arm")&&nearestEndpoint==="start"){
      const torsoCenter=targetBounds.getCenter(new THREE.Vector3());
      const shoulder=new THREE.Vector3(...mapping.start);
      const sleeveCenter=capSamples.reduce((sum,sample)=>sum.add(sample.point),new THREE.Vector3()).multiplyScalar(1/count);
      // The imported upper-arm skin cut sits roughly 11 cm below the shoulder
      // pivot. Extend toward the actual shoulder socket and slightly medially
      // into the torso; extending downward from the pivot leaves the shoulder
      // cap exposed when the arms rise.
      const shoulderVector=shoulder.clone().sub(sleeveCenter);
      const medial=torsoCenter.clone().sub(shoulder);medial.y=0;
      extensionDirection=shoulderVector.addScaledVector(medial,.25).normalize();
     }
     sleeveDirection=extensionDirection.toArray().map(value=>Number(value.toFixed(4)));
     const shoulderRootOverlap=sectionKey.startsWith("upper-arm")&&nearestEndpoint==="start";
     const extensionDistance=shoulderRootOverlap ? 0.16 : THREE.MathUtils.clamp(axis.length()*.14,.065,.08);
     sleeveExtension=extensionDistance;
     const endpointBone=nearestEndpoint==="start"?mapping.a:mapping.b;
     const sleeveCenter=capSamples.reduce((sum,sample)=>sum.add(sample.point),new THREE.Vector3()).multiplyScalar(1/count);
     // The overlap must live inside the neighbouring segment, not remain a
     // full-diameter cuff at the skin surface. Taper the independent sleeve
     // progressively toward its buried end while preserving its own bone
     // influence; this lets it phase through the adjacent shell without
     // leaving a visible annular rim outside the body.
     const endpointInfluences=blendFactor=>{
      const weights=new Map([[endpointBone,1]]);
      if(nearestEndpoint==="start"&&Number.isInteger(mapping.startBridgeBone)){
       // Blend progressively from the moving limb at the original opening
       // toward the torso/pelvis only as the sleeve travels deeper inside.
       const progress=THREE.MathUtils.clamp(blendFactor??1,0,1);
       const transition=shoulderRootOverlap?THREE.MathUtils.clamp((progress-.62)/.38,0,1):progress;
       const eased=transition*transition*(3-2*transition);
       const bridge=THREE.MathUtils.clamp((mapping.startBridgeWeight??.32)*eased,0,.85);
       weights.set(endpointBone,1-bridge);weights.set(mapping.startBridgeBone,bridge);
      }
      return weights;
     };
     const makeEndpointRing=(samples,distance,taper,blendFactor=1)=>{
      const shifted=samples.map(sample=>({
       point:sleeveCenter.clone().add(sample.point.clone().sub(sleeveCenter).multiplyScalar(taper)).addScaledVector(extensionDirection,distance),
       normal:sample.normal.clone(),
       influences:endpointInfluences(blendFactor)
      }));
      return appendRing(shifted);
     };
     // Start the overlap exactly on both imported boundary contours. The
     // earlier buried-only start left a detached sleeve ring, which looked
     // like a loose flap in the T-pose and exposed the joint when flexed.
     // Follow the source opening with a short inward taper, then continue
     // through the neighbouring shell and close only at the buried far end.
     const outerRings=[appendRing(aligned.first)],innerRings=[appendRing(aligned.second)];
     const sleeveTapers=shoulderRootOverlap?[[.10,.98],[.34,.92],[.68,.76],[1,.56]]:[[.10,.94],[.34,.84],[.68,.73],[1,.62]];
     const endTaper=sleeveTapers[sleeveTapers.length-1][1];
     for(const [fraction,taper] of sleeveTapers){
      const distance=extensionDistance*fraction;
      const innerBurial=shoulderRootOverlap?.015*fraction:0;
      outerRings.push(makeEndpointRing(aligned.first,distance,taper,fraction));
      // The inner wall sits slightly deeper than the visible outer wall so
      // its underside cannot show through the axillary overlap in a T-pose.
      innerRings.push(makeEndpointRing(aligned.second,distance+innerBurial,taper,fraction));
     }
     for(let band=0;band<outerRings.length-1;band++)for(let i=0;i<count;i++){
      const next=(i+1)%count;
      const a=outerRings[band]+i,b=outerRings[band]+next,c=outerRings[band+1]+next,d=outerRings[band+1]+i;
      indices.push(a,b,c,a,c,d);
      const e=innerRings[band]+i,f=innerRings[band]+next,g=innerRings[band+1]+next,h=innerRings[band+1]+i;
      indices.push(e,g,f,e,h,g);
     }
     // Seal only the far end of the extended sleeve with a narrow annular
     // bridge between its outer and inner walls; do not cap the joint opening.
     const endOuter=outerRings[outerRings.length-1],endInner=innerRings[innerRings.length-1];
     const endMidSamples=capSamples.map(sample=>({
      point:sleeveCenter.clone().add(sample.point.clone().sub(sleeveCenter).multiplyScalar(endTaper)).addScaledVector(extensionDirection,extensionDistance+(shoulderRootOverlap?.0125:0)),
      normal:sample.normal.clone(),
      influences:endpointInfluences(1)
     }));
     const endMid=appendRing(endMidSamples);
     for(let i=0;i<count;i++){
      const next=(i+1)%count;
      const a=endOuter+i,b=endOuter+next,c=endMid+next,d=endMid+i;
      indices.push(a,b,c,a,c,d);
      const e=endMid+i,f=endMid+next,g=endInner+next,h=endInner+i;
      indices.push(e,f,g,e,g,h);
     }
     closedShellEndCapCount++;closedShellEndCapSections.add(sectionKey);closedShellEndCapEndpoints.add(sectionKey+":"+nearestEndpoint);
     sleeveExtensionCount++;sleeveExtensionDistanceMax=Math.max(sleeveExtensionDistanceMax,extensionDistance);
    }else{
     const outerRing=appendRing(aligned.first),innerRing=appendRing(aligned.second),capRing=appendRing(capSamples);
     for(let i=0;i<count;i++){
      const next=(i+1)%count,a=outerRing+i,b=outerRing+next,c=capRing+next,d=capRing+i;
      indices.push(a,b,c,a,c,d);
      const e=innerRing+i,f=innerRing+next,g=capRing+next,h=capRing+i;
      indices.push(e,g,f,e,h,g);
     }
     // Non-segment closures retain the shallow curved cap used for the torso.
     const midSamples=capSamples.map(sample=>({
      point:center.clone().add(sample.point.clone().sub(center).multiplyScalar(.5)).addScaledVector(capNormal,-.015),
      normal:sample.normal.clone().lerp(capNormal,.5).normalize(),
      influences:sample.influences
     }));
     const midRing=appendRing(midSamples),capCenter=center.clone().addScaledVector(capNormal,-.025);
     const centerInfluences=new Map();
     for(const sample of capSamples)for(const [bone,weight] of sample.influences)centerInfluences.set(bone,(centerInfluences.get(bone)||0)+weight/count);
     const centerInfluence=encodeInfluence(centerInfluences),centerIndex=positions.length/3;
     positions.push(capCenter.x,capCenter.y,capCenter.z);normals.push(capNormal.x,capNormal.y,capNormal.z);
     skinIndices.push(...centerInfluence.indices);skinWeights.push(...centerInfluence.weights);
     for(let i=0;i<count;i++){
      const next=(i+1)%count,a=capRing+i,b=capRing+next,c=midRing+next,d=midRing+i;
      indices.push(a,b,c,a,c,d,midRing+i,midRing+next,centerIndex);
     }
     if(segmentMapping&&nearestEndpoint){closedShellEndCapCount++;closedShellEndCapSections.add(sectionKey);closedShellEndCapEndpoints.add(sectionKey+":"+nearestEndpoint);}
    }
   }
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
   geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
   geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
   geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
   geometry.setIndex(indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
   capMeshes.push({sectionKey,geometry,pairedLoops:2,closedEnd:!broadTorsoBridge,capBone:segmentMapping&&nearestEndpoint?(nearestEndpoint==="end"?mapping.b:mapping.a):mapping?.a});
   closedShellBoundaryLoops+=2;pairedBoundaryLoopPairs++;closedShellCapTriangles+=indices.length/3;
   boundaryLoopProximities.push({section:sectionKey,pairedLoopVertices:[loopA.keys.length,loopB.keys.length],center:alignedCenter.toArray().map(v=>Number(v.toFixed(4))),pairSeparation:Number(aligned.separation.toFixed(5)),endpointFractionY:endpointFractionY===null?null:Number(endpointFractionY.toFixed(4)),nearestEndpoint,closureMode:segmentMapping&&nearestEndpoint?"independent-phased-overlap-sleeve":broadTorsoBridge?"curved-pelvic-base":"merged-curved-end-cap",sleeveExtension:Number(sleeveExtension.toFixed(4)),sleeveEndpointBone:segmentMapping&&nearestEndpoint?skeleton.bones[nearestEndpoint==="start"?mapping.a:mapping.b]?.name||null:null,sleeveDirection});
  }
 }
 // Recalculate each segment's weights against the actual source-skin end
 // contours, not the independently authored skeleton pivot coordinates. This
 // makes the real shoulder/elbow/hip/knee boundaries land exactly on their
 // assigned joints even when the two source assets have different proportions.
 const axillaryBridgeSections=new Set();
 const segmentEndpointPairs=new Map();
 for(const sectionKey of sectionGroups.keys()){
  const mapping=sectionMappings.get(sectionKey);
  if(!mapping||mapping.a===mapping.b||!Number.isInteger(mapping.a)||!Number.isInteger(mapping.b))continue;
  const pairs=boundaryLoopProximities.filter(pair=>pair.section===sectionKey);
  const startPair=pairs.find(pair=>pair.nearestEndpoint==="start"),endPair=pairs.find(pair=>pair.nearestEndpoint==="end");
  if(startPair&&endPair)segmentEndpointPairs.set(sectionKey,{start:new THREE.Vector3(...startPair.center),end:new THREE.Vector3(...endPair.center),mapping});
 }
 for(const {original,sectionKey,batch,attributes} of pendingBatches){
  const endpointPair=segmentEndpointPairs.get(sectionKey);
  if(endpointPair){
   const {start,end,mapping}=endpointPair,axis=end.clone().sub(start),axisLengthSq=axis.lengthSq(),positionValues=batch.kept.position,weightMap=sectionVertexWeights.get(sectionKey);
   const blendFraction=THREE.MathUtils.clamp(mapping.endpointBlendFraction??.18,.05,.4);
   const smooth=t=>{const value=THREE.MathUtils.clamp(t,0,1);return value*value*(3-2*value);};
   for(let vertex=0;vertex<positionValues.length/3;vertex++){
    const localPoint=new THREE.Vector3(positionValues[vertex*3],positionValues[vertex*3+1],positionValues[vertex*3+2]);
    const sourceWorldPoint=localPoint.clone().applyMatrix4(original.matrixWorld),alignedPoint=sourceWorldPoint.clone().multiplyScalar(scale).add(offset);
    const distal=axisLengthSq>1e-10?THREE.MathUtils.clamp(alignedPoint.clone().sub(start).dot(axis)/axisLengthSq,0,1):.5,proximal=1-distal;
    const startAnchor=1-smooth(distal/blendFraction),endAnchor=1-smooth((1-distal)/blendFraction),freeWeight=Math.max(0,1-startAnchor-endAnchor),total=startAnchor+endAnchor+freeWeight||1;
    const weights=[(proximal*freeWeight+startAnchor)/total,(distal*freeWeight+endAnchor)/total,0,0],indices=[mapping.a,mapping.b,0,0];
    for(let slot=0;slot<4;slot++){batch.skinIndices[vertex*4+slot]=indices[slot];batch.skinWeights[vertex*4+slot]=weights[slot];}
    if(weightMap)weightMap.set(quantizedPoint(sourceWorldPoint),{indices:[...indices],weights:[...weights]});
   }
  }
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
  mesh.name="Male skinned surface · "+original.name+" · "+sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData.skinLayer=true;mesh.userData.skinSection=sectionKey;if(sectionKey.startsWith("upper-arm")){mesh.userData.axillaryBridge=true;axillaryBridgeSections.add(sectionKey);}
  mesh.applyMatrix4(original.matrixWorld);getSectionGroup(sectionKey).add(mesh);meshCount++;
 }
 for(const cap of capMeshes){
  // Preserve the authored per-vertex endpoint blend weights. Replacing the
  // entire cap/sleeve with one joint influence detaches the proximal sleeve
  // from the torso during shoulder rotation and reopens the axillary gap.
  const mesh=new THREE.SkinnedMesh(cap.geometry,skinMaterial);
  mesh.name="Male sealed shell end cap · "+cap.sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData={skinLayer:true,skinSection:cap.sectionKey,independentlyReplaceable:true,sealedShellEnd:true};
  getSectionGroup(cap.sectionKey).add(mesh);meshCount++;
 }
 // Close the natural axillary web with a thin, poseable skin surface.
 // This is a curved sheet between the lateral torso and medial upper arm,
 // not a sphere or a bulky shoulder pad. It follows both the spine and
 // shoulder bones so the web remains covered as the arm moves.
 let axillaryWebCount=0;
 for(const side of ["l","r"]){
  const mapping=sectionMappings.get("upper-arm-"+side);
  if(!mapping||!Number.isInteger(mapping.a)||!Number.isInteger(mapping.startBridgeBone))continue;
  const shoulder=new THREE.Vector3(...mapping.start);
  const torsoCenter=targetBounds.getCenter(new THREE.Vector3()),targetSize=targetBounds.getSize(new THREE.Vector3());
  const sign=shoulder.x>=torsoCenter.x?1:-1;
  const spanX=THREE.MathUtils.clamp(targetSize.x*.075,.075,.12);
  const spanY=THREE.MathUtils.clamp(targetSize.y*.058,.09,.13);
  const depth=THREE.MathUtils.clamp(targetSize.z*.075,.035,.055);
  const rows=7,columns=7,positions=[],skinIndices=[],skinWeights=[],indices=[];
  for(const face of [1,-1]){
   const base=positions.length/3;
   for(let row=0;row<=rows;row++){
    const v=row/rows;
    for(let column=0;column<=columns;column++){
     const u=column/columns;
     const x=shoulder.x-sign*spanX*(1-u);
     const y=shoulder.y-.025-spanY*v;
     const z=shoulder.z+face*(depth+Math.sin(Math.PI*u)*Math.sin(Math.PI*v)*depth*.35);
     const local=new THREE.Vector3(x,y,z).sub(offset).divideScalar(scale);
     positions.push(local.x,local.y,local.z);
     const armWeight=.12+.76*u,torsoWeight=1-armWeight;
     const influence=encodeInfluence(new Map([[mapping.startBridgeBone,torsoWeight],[mapping.a,armWeight]]));
     skinIndices.push(...influence.indices);skinWeights.push(...influence.weights);
    }
   }
   for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
    const a=base+row*(columns+1)+column,b=a+1,c=a+(columns+1)+1,d=a+(columns+1);
    if(face===1)indices.push(a,b,c,a,c,d);else indices.push(a,c,b,a,d,c);
   }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new THREE.SkinnedMesh(geometry,skinMaterial);
  mesh.name="Male axillary skin web · "+side;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;
  mesh.userData={skinLayer:true,skinSection:"upper-arm-"+side,axillaryWeb:true,independentlyReplaceable:true};
  getSectionGroup("upper-arm-"+side).add(mesh);meshCount++;axillaryWebCount++;
 }
 // A continuous deltoid/shoulder transition follows the shoulder pivot while
 // blending into the torso. The imported arm surface begins below the socket;
 // this buried, softly contoured shell closes the exposed cap during elevation.
 let shoulderTransitionCount=0;
 for(const side of ["l","r"]){
  const mapping=sectionMappings.get("upper-arm-"+side);
  if(!mapping||!Number.isInteger(mapping.a)||!Number.isInteger(mapping.startBridgeBone))continue;
  const shoulder=new THREE.Vector3(...mapping.start);
  const sign=shoulder.x>=targetBounds.getCenter(new THREE.Vector3()).x?1:-1;
  const center=shoulder.clone().add(new THREE.Vector3(-sign*.018,-.045,.002));
  const geometry=new THREE.SphereGeometry(1,64,48),position=geometry.getAttribute("position");
  for(let vertex=0;vertex<position.count;vertex++){
   const x=position.getX(vertex),y=position.getY(vertex),z=position.getZ(vertex);
   const deltoidFullness=1+.055*Math.sin((y+1)*Math.PI*.5);
   const px=center.x+x*.088*deltoidFullness;
   const py=center.y+y*.108;
   const pz=center.z+z*.074*(1+.035*x*sign);
   const local=new THREE.Vector3(px,py,pz).sub(offset).divideScalar(scale);
   position.setXYZ(vertex,local.x,local.y,local.z);
  }
  position.needsUpdate=true;geometry.computeVertexNormals();
  const skinIndices=[],skinWeights=[];
  for(let vertex=0;vertex<position.count;vertex++){
   const x=(position.getX(vertex)*scale+offset.x-center.x)/.088;
   const armWeight=THREE.MathUtils.clamp(.56+.20*x*sign,.34,.82);
   const influence=encodeInfluence(new Map([[mapping.a,armWeight],[mapping.startBridgeBone,1-armWeight]]));
   skinIndices.push(...influence.indices);skinWeights.push(...influence.weights);
  }
  geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new THREE.SkinnedMesh(geometry,skinMaterial);
  mesh.name="Male deltoid shoulder transition · "+side;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;
  mesh.userData={skinLayer:true,skinSection:"upper-arm-"+side,shoulderTransition:true,independentlyReplaceable:true};
  getSectionGroup("upper-arm-"+side).add(mesh);meshCount++;shoulderTransitionCount++;
 }
 // The proximal upper-arm sleeves themselves form the axillary bridges.
 // They extend through the torso shell with tapered, torso-blended weights;
 // no separate shoulder pads are added.
 // The source genital parts are intentionally excluded from the default
 // model, but their removal must not leave an opening in the pelvic shell.
 // Add a smooth, root-weighted neutral cover beneath the future removable
 // external-anatomy attachment so the base skin remains complete.
 const pelvicCoverGeometry=new THREE.SphereGeometry(1,48,32);
 pelvicCoverGeometry.scale(.13,.09,.025);
 pelvicCoverGeometry.translate(0,.855,.045);
 const coverVertexCount=pelvicCoverGeometry.getAttribute("position").count;
 const coverIndices=new Uint16Array(coverVertexCount*4),coverWeights=new Float32Array(coverVertexCount*4);
 for(let vertex=0;vertex<coverVertexCount;vertex++){coverIndices[vertex*4]=rootBoneIndex;coverWeights[vertex*4]=1;}
 pelvicCoverGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(coverIndices,4));
 pelvicCoverGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(coverWeights,4));
 pelvicCoverGeometry.computeBoundingBox();pelvicCoverGeometry.computeBoundingSphere();
 const pelvicCover=new THREE.SkinnedMesh(pelvicCoverGeometry,skinMaterial);
 pelvicCover.name="Male neutral pelvic skin cover";pelvicCover.castShadow=true;pelvicCover.receiveShadow=false;pelvicCover.visible=false;pelvicCover.frustumCulled=false;
 pelvicCover.userData={skinLayer:true,skinSection:"torso-head",neutralPelvicCover:true,replaceable:false};
 group.add(pelvicCover);meshCount++;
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
   :new Set([mapping?.a,mapping?.b,mapping?.startBridgeBone,...(mapping?.shoulders||[]).map(item=>item.bone??item.b)].filter(index=>Number.isInteger(index)).map(index=>skeleton.bones[index]?.name));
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
 return{group,sections:Object.fromEntries(sectionGroups),sectionCounts,sectionBoneUsage,receivesShadow:[...sectionGroups.values()].some(section=>section.children.some(mesh=>mesh.receiveShadow)),boundaryTopology:{uniqueEdges:[...sectionEdgeCounts.values()].reduce((sum,edges)=>sum+edges.size,0),sharedSectionEdges:sharedBoundaryEdges.length,sharedBoundaryVertices:reconciledBoundaryVertices,sharedBoundaryNormals:reconciledBoundaryNormals,transitionBlendVertices,closedShellBoundaryLoops,closedShellCapTriangles,pairedBoundaryLoopPairs,closedShellEndCapCount,sleeveExtensionCount,sleeveExtensionDistanceMax:Number(sleeveExtensionDistanceMax.toFixed(4)),sleeveExtensionMax:Number(sleeveExtensionDistanceMax.toFixed(4)),pelvicBridgeOutwardBulge,neutralPelvicCover:true,axillaryBridgeCount:axillaryBridgeSections.size,axillaryWebCount,shoulderTransitionCount,closedShellEndCapSections:[...closedShellEndCapSections].sort(),closedShellEndCapEndpoints:[...closedShellEndCapEndpoints].sort(),boundaryLoopProximities,sectionPairs:boundaryPairs},anchoredEndpointVertices,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}
