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
 let excludedHairTriangles=0;
 const skinMaterial=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.76,metalness:0,clearcoat:.035,clearcoatRoughness:.9,side:THREE.DoubleSide});
 const glansMaterial=new THREE.MeshPhysicalMaterial({color:0xc98279,roughness:.68,metalness:0,clearcoat:.08,clearcoatRoughness:.86,side:THREE.DoubleSide});
 const legacySkinMaterial=new THREE.MeshPhysicalMaterial({color:0xe0b49a,emissive:0x3b2018,emissiveIntensity:.12,roughness:.7,metalness:0,clearcoat:.12,clearcoatRoughness:.82,side:THREE.DoubleSide,map:null,vertexColors:false,transparent:false,opacity:1,depthTest:true,depthWrite:true});
 const legacyGlansMaterial=new THREE.MeshPhysicalMaterial({color:0xc98279,emissive:0x351512,emissiveIntensity:.1,roughness:.62,metalness:0,clearcoat:.18,clearcoatRoughness:.78,side:THREE.DoubleSide,map:null,vertexColors:false,transparent:false,opacity:1,depthTest:true,depthWrite:true});
 const group=new THREE.Group();group.name="Male replaceable skinned outer surface";group.visible=true;
 const sectionGroups=new Map();
 const sectionForPart=(partId,partLabel="")=>{
  if(partId==="FMA22984"&&partLabel==="neutral")return"neutral-pelvis-base";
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
  if(!sectionGroups.has(key)){const section=new THREE.Group();section.name="Male skin section · "+key;section.userData={skinSection:key,independentlyReplaceable:true,neutralPelvicBase:key==="neutral-pelvis-base",legacyAnatomyPart:key.startsWith("legacy-1-")};sectionGroups.set(key,section);group.add(section);}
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
   const partEntry=String(parts[partIndex]),partId=partEntry.split("~")[0],partLabel=partEntry.split("~").slice(1).join(" ").toLowerCase();
   if(sensitive.has(partId)){excludedPartCounts[partId]=(excludedPartCounts[partId]||0)+1;continue;}
   if(/\bhair\b|hairstyle|hair style/.test(partLabel)){excludedHairTriangles++;continue;}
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
   const partIndex=readPartIndex(part,i),partEntry=String(parts[partIndex]),partId=partEntry.split("~")[0],partLabel=partEntry.split("~").slice(1).join(" ").toLowerCase();
   if(/\bhair\b|hairstyle|hair style/.test(partLabel))continue;
   const sectionKey=sensitive.has(partId)?(partId==="FMA54319"?"legacy-1-glans":"legacy-1-shaft"):sectionForPart(partId,partLabel),mapping=partBoneMap[partId]||{a:rootBoneIndex};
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
 // Only retain vertex references for exact source positions on a boundary
 // shared by multiple anatomical sections. Tracking every interior vertex
 // adds substantial memory pressure without helping joint continuity.
 const boundaryKeySections=new Map();
 for(const [sectionKey,edges] of sectionEdgeCounts)for(const edge of edges.values())if(edge.count===1)for(const key of [edge.a,edge.b]){
  if(!boundaryKeySections.has(key))boundaryKeySections.set(key,new Set());
  boundaryKeySections.get(key).add(sectionKey);
 }
 const sharedBoundaryKeys=new Set([...boundaryKeySections].filter(([,sections])=>sections.size>1).map(([key])=>key));
 const vertexRefsByKey=new Map();
 if(sharedBoundaryKeys.size)for(const {original,sectionKey,batch} of pendingBatches){
  const positions=batch.kept.position;
  for(let vertex=0;vertex<positions.length/3;vertex++){
   const worldPoint=new THREE.Vector3(positions[vertex*3],positions[vertex*3+1],positions[vertex*3+2]).applyMatrix4(original.matrixWorld);
   const sourceKey=quantizedPoint(worldPoint);
   if(!sharedBoundaryKeys.has(sourceKey))continue;
   if(!vertexRefsByKey.has(sourceKey))vertexRefsByKey.set(sourceKey,[]);
   vertexRefsByKey.get(sourceKey).push({sectionKey,batch,vertexIndex:vertex});
  }
 }
 // The source skin is a thin-walled shell. Each joint opening is represented
 // by a closely spaced pair of boundary loops (outer and inner skin surfaces).
 // Capping each loop with a disk creates overlapping paper-thin patches. Pair
 // the loops and bridge their thickness instead; segment sleeves extend both
 // paired surfaces beyond the joint and close only at the far end.
 let reconciledBoundaryVertices=0,reconciledBoundaryNormals=0;
 let transitionBlendVertices=0,closedShellBoundaryLoops=0,closedShellCapTriangles=0,pairedBoundaryLoopPairs=0,closedShellEndCapCount=0,sleeveExtensionCount=0,sleeveExtensionDistanceMax=0,sharedJointSeamCount=0;
 const closedShellEndCapSections=new Set(),closedShellEndCapEndpoints=new Set(),sharedJointSeamEndpoints=new Set(),sharedBoundaryEdges=[],boundaryLoopProximities=[],capMeshes=[];
 let sharedTorsoSeamCount=0;
 const pelvicBridgeOutwardBulge=.02;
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
  // The neutral pelvic base is an overlapping surface cap, not a hollow
  // sleeve. Its single perimeter is intentionally covered by the adjacent
  // torso skin and is hidden whenever Legacy 1 is attached.
  if(sectionKey==="neutral-pelvis-base"||sectionKey.startsWith("legacy-1-")){
   boundaryLoopProximities.push({section:sectionKey,pairedLoopVertices:loops.map(loop=>loop.keys.length),center:loops[0]?.center.toArray().map(v=>Number(v.toFixed(4)) )||[0,0,0],pairSeparation:0,closureMode:sectionKey==="neutral-pelvis-base"?"overlapping-neutral-base":"legacy-anatomy-surface",sleeveExtension:0});
   continue;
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
   const sharedJointSeam=segmentMapping&&nearestEndpoint!==null;
   const sharedTorsoSeam=sectionKey==="torso-head"&&!broadTorsoBridge;
   if(sharedJointSeam){sharedJointSeamCount++;sharedJointSeamEndpoints.add(sectionKey+":"+nearestEndpoint);}
   if(sharedTorsoSeam)sharedTorsoSeamCount++;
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
   if(sharedJointSeam||sharedTorsoSeam){
    // Close only the thin shell edge at the joint. This annular bridge joins
    // the original inner and outer contours without extending a cuff over the
    // neighboring limb or adding a visible geometric shoulder pad.
    const insetShellEdge=samples=>samples.map(sample=>({
     point:sample.point.clone().addScaledVector(sample.normal,-.0025),
     normal:sample.normal.clone(),influences:sample.influences
    }));
    const outerRing=appendRing(insetShellEdge(aligned.first)),innerRing=appendRing(insetShellEdge(aligned.second));
    for(let i=0;i<count;i++){
     const next=(i+1)%count,a=outerRing+i,b=outerRing+next,c=innerRing+next,d=innerRing+i;
     indices.push(a,b,c,a,c,d);
    }
   }else if(broadTorsoBridge){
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
   boundaryLoopProximities.push({section:sectionKey,pairedLoopVertices:[loopA.keys.length,loopB.keys.length],center:alignedCenter.toArray().map(v=>Number(v.toFixed(4))),pairSeparation:Number(aligned.separation.toFixed(5)),endpointFractionY:endpointFractionY===null?null:Number(endpointFractionY.toFixed(4)),nearestEndpoint,closureMode:sharedJointSeam||sharedTorsoSeam?"shared-joint-seam":broadTorsoBridge?"curved-pelvic-base":"merged-curved-end-cap",sleeveExtension:Number(sleeveExtension.toFixed(4)),sleeveEndpointBone:segmentMapping&&nearestEndpoint?skeleton.bones[nearestEndpoint==="start"?mapping.a:mapping.b]?.name||null:null,sleeveDirection});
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
 // First apply the per-segment along-bone weights. Joint seam reconciliation
// follows this pass so the two sections sharing a source vertex receive exactly
// the same final bone influences.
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
}
// Reconcile every source position shared by two anatomical sections. A seam
// vertex gets one averaged influence map and one averaged normal on both sides,
// so the torso/limb surfaces cannot pull apart when their bones rotate.
for(const [sourceKey,refs] of vertexRefsByKey){
 const sectionRefs=new Map();
 for(const ref of refs){
  if(!sectionRefs.has(ref.sectionKey))sectionRefs.set(ref.sectionKey,[]);
  sectionRefs.get(ref.sectionKey).push(ref);
 }
 if(sectionRefs.size<2)continue;
 const normalSum=new THREE.Vector3();
 let normalCount=0,referenceNormal=null;
 for(const sectionKey of sectionRefs.keys()){
  const normal=sectionVertexNormals.get(sectionKey)?.get(sourceKey);
  if(normal){
   const alignedNormal=normal.clone();
   if(referenceNormal&&referenceNormal.dot(alignedNormal)<0)alignedNormal.negate();
   if(!referenceNormal)referenceNormal=alignedNormal.clone();
   normalSum.add(alignedNormal);normalCount++;
  }
 }
 const commonNormal=normalCount?(normalSum.lengthSq()>1e-8?normalSum.normalize():referenceNormal):null;
 const seamAllowedBoneNames={
  "torso-head":new Set(["root","spine","neck","l shoulders","r shoulders","l hips","r hips"]),
  "upper-arm-l":new Set(["l shoulders","l elbows","spine"]),"upper-arm-r":new Set(["r shoulders","r elbows","spine"]),
  "forearm-l":new Set(["l elbows","l wrists","l shoulders","spine"]),"forearm-r":new Set(["r elbows","r wrists","r shoulders","spine"]),
  "hand-l":new Set(["l wrists","l elbows"]),"hand-r":new Set(["r wrists","r elbows"]),
  "thigh-l":new Set(["l hips","l knees","root"]),"thigh-r":new Set(["r hips","r knees","root"]),
  "lower-leg-l":new Set(["l knees","l ankles","l hips","root"]),"lower-leg-r":new Set(["r knees","r ankles","r hips","root"]),
  "foot-l":new Set(["l ankles","l knees"]),"foot-r":new Set(["r ankles","r knees"])
 };
 // Each section receives a blend limited to its own joint and its immediate
 // axial/adjacent bones; no opposite-side or distal joint weights can leak in.
 for(const [targetSection,targetRefs] of sectionRefs){
  const allowedNames=seamAllowedBoneNames[targetSection]||new Set();
  const combined=new Map();
  let contributingSections=0;
  for(const sourceSection of sectionRefs.keys()){
   const influence=sectionVertexWeights.get(sourceSection)?.get(sourceKey);
   if(!influence)continue;
   let acceptedWeight=0;
   for(let slot=0;slot<4;slot++){
    const weight=influence.weights[slot],bone=influence.indices[slot],boneName=skeleton.bones[bone]?.name||"",shortName=boneName.split(" · ").pop();
    if(weight>1e-7&&allowedNames.has(shortName)){combined.set(bone,(combined.get(bone)||0)+weight);acceptedWeight+=weight;}
   }
   if(acceptedWeight>1e-7)contributingSections++;
  }
  if(contributingSections<2)continue;
  for(const [bone,weight] of combined)combined.set(bone,weight/contributingSections);
  const encoded=encodeInfluence(combined);
  for(const ref of targetRefs){
   for(let slot=0;slot<4;slot++){
    ref.batch.skinIndices[ref.vertexIndex*4+slot]=encoded.indices[slot];
    ref.batch.skinWeights[ref.vertexIndex*4+slot]=encoded.weights[slot];
   }
   sectionVertexWeights.get(targetSection)?.set(sourceKey,{indices:[...encoded.indices],weights:[...encoded.weights]});
   if(commonNormal){
    sectionVertexNormals.get(targetSection)?.set(sourceKey,commonNormal.clone());
    const normals=ref.batch.kept.normal;
    if(normals){normals[ref.vertexIndex*3]=commonNormal.x;normals[ref.vertexIndex*3+1]=commonNormal.y;normals[ref.vertexIndex*3+2]=commonNormal.z;}
   }
  }
 }
 sharedBoundaryEdges.push(sourceKey);reconciledBoundaryVertices++;
 if(normalCount>1)reconciledBoundaryNormals++;
 transitionBlendVertices++;
}
// Build the independently replaceable section meshes only after seam weights
// and normals have been reconciled.
for(const {original,sectionKey,batch,attributes} of pendingBatches){
 const filtered=new THREE.BufferGeometry();
 for(const [key,values] of Object.entries(batch.kept))filtered.setAttribute(key,new THREE.Float32BufferAttribute(values,attributes[key].itemSize));
 filtered.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(batch.skinIndices,4));
 filtered.setAttribute("skinWeight",new THREE.Float32BufferAttribute(batch.skinWeights,4));
 if(!filtered.getAttribute("normal"))filtered.computeVertexNormals();
 filtered.computeBoundingBox();filtered.computeBoundingSphere();
 const mesh=new THREE.SkinnedMesh(filtered,sectionKey==="legacy-1-glans"?legacyGlansMaterial:sectionKey==="legacy-1-shaft"?legacySkinMaterial:skinMaterial);
 mesh.name=sectionKey==="legacy-1-glans"?"Legacy 1 · Glans":sectionKey==="legacy-1-shaft"?"Legacy 1 · Average Size":"Male skinned surface · "+original.name+" · "+sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData.skinLayer=true;mesh.userData.skinSection=sectionKey;mesh.userData.legacyAnatomyPart=sectionKey.startsWith("legacy-1-");
 if(sectionKey.startsWith("upper-arm")){mesh.userData.axillaryBridge=true;axillaryBridgeSections.add(sectionKey);}
 mesh.applyMatrix4(original.matrixWorld);getSectionGroup(sectionKey).add(mesh);meshCount++;
}
for(const cap of capMeshes){
 const mesh=new THREE.SkinnedMesh(cap.geometry,skinMaterial);
 mesh.name="Male sealed shell end cap · "+cap.sectionKey;mesh.castShadow=true;mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;mesh.userData={skinLayer:true,skinSection:cap.sectionKey,independentlyReplaceable:true,sealedShellEnd:true};
 getSectionGroup(cap.sectionKey).add(mesh);meshCount++;
}
const axillaryWebCount=0,shoulderTransitionCount=0;
if(meshCount<1||visibleTriangles<1000||skinnedVertices<3000)throw new Error("Male skin asset did not contain enough skinned surface geometry.");
 root.add(group);root.updateMatrixWorld(true);skeleton.update();
 // Add fitted, skin-coloured head details to close the eye sockets and define
 // the ears. The scalp is a smooth bald dome fitted to the underlying skull
 // bounds rather than a hair-shaped silhouette.
 const skullMesh=root.getObjectByName("skull"),neckPivot=root.getObjectByName("Male neck");
  let headDetails={eyes:0,ears:0,baldScalp:false};
  if(skullMesh&&neckPivot){
   const skullBounds=new THREE.Box3().setFromObject(skullMesh),headSize=skullBounds.getSize(new THREE.Vector3());
   const skullCenter=skullBounds.getCenter(new THREE.Vector3());
   const headCenter=neckPivot.worldToLocal(skullCenter.clone());
   const headGroup=new THREE.Group();headGroup.name="Male skin head details · scalp fitted to head surface, inset eyes and shaped ears";headGroup.position.copy(headCenter);headGroup.userData.skinLayer=true;neckPivot.add(headGroup);
   const skinDetailMaterial=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.74,metalness:0,clearcoat:.025,clearcoatRoughness:.92,emissive:0x1b0e09,emissiveIntensity:.035,side:THREE.DoubleSide});
   const eyeMaterial=new THREE.MeshPhysicalMaterial({color:0xf7f5ef,roughness:.3,metalness:0,clearcoat:.22,clearcoatRoughness:.32,side:THREE.DoubleSide,depthTest:false,depthWrite:false});
   const sphere=new THREE.SphereGeometry(1,32,24);
   const earGeometry=sphere.clone(),earPosition=earGeometry.getAttribute("position");
   for(let vertex=0;vertex<earPosition.count;vertex++){const y=earPosition.getY(vertex),taper=.48+.52*(1-y*y);earPosition.setX(vertex,earPosition.getX(vertex)*taper);earPosition.setZ(vertex,earPosition.getZ(vertex)*(.78+.22*(1-y*y)));}
   earGeometry.computeVertexNormals();
   const raycaster=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
   const headSkinSection=sectionGroups.get("torso-head");
   headSkinSection?.traverse(object=>{if(object.isMesh){object.visible=true;if(object.isSkinnedMesh)object.bind(skeleton);}});
   group.updateMatrixWorld(true);headSkinSection?.updateMatrixWorld(true);skeleton.update();headGroup.updateMatrixWorld(true);
   const scalpTarget=headSkinSection||skullMesh;
   const scalpPositions=[],scalpIndices=[],segments=32,rings=8;
   const sampleScalp=(x,z,ring)=>{
    raycaster.set(new THREE.Vector3(x,skullBounds.max.y+headSize.y*.45,z),down);
    const hit=raycaster.intersectObject(scalpTarget,true)[0];
    const nx=(x-skullCenter.x)/(headSize.x*.6),nz=(z-skullCenter.z)/(headSize.z*.64);
    const domeY=skullBounds.max.y-headSize.y*.36*Math.min(1,nx*nx+nz*nz);
    const point=hit?hit.point.clone():new THREE.Vector3(x,domeY,z);
    point.y+=.003;
    return headGroup.worldToLocal(point);
   };
   const scalpCenter=sampleScalp(skullCenter.x,skullCenter.z,0);
   scalpPositions.push(scalpCenter.x,scalpCenter.y,scalpCenter.z);
   const scalpRings=[];
   for(let ring=1;ring<=rings;ring++){
    const ids=[],fraction=ring/rings;
    for(let i=0;i<segments;i++){
     const angle=Math.PI*2*i/segments;
     const point=sampleScalp(skullCenter.x+Math.cos(angle)*headSize.x*.6*fraction,skullCenter.z+Math.sin(angle)*headSize.z*.64*fraction,fraction);
     ids.push(scalpPositions.length/3);scalpPositions.push(point.x,point.y,point.z);
    }
    scalpRings.push(ids);
   }
   for(let i=0;i<segments;i++){const next=(i+1)%segments;scalpIndices.push(0,scalpRings[0][i],scalpRings[0][next]);}
   for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
    const next=(i+1)%segments,inner=scalpRings[ring-1],outer=scalpRings[ring];
    scalpIndices.push(inner[i],outer[i],outer[next],inner[i],outer[next],inner[next]);
   }
   const scalpGeometry=new THREE.BufferGeometry();scalpGeometry.setAttribute("position",new THREE.Float32BufferAttribute(scalpPositions,3));scalpGeometry.setIndex(scalpIndices);scalpGeometry.computeVertexNormals();scalpGeometry.computeBoundingSphere();
   const scalp=new THREE.Mesh(scalpGeometry,skinDetailMaterial);
   scalp.name="Smooth bald scalp contour";scalp.userData.skinLayer=true;scalp.castShadow=false;scalp.receiveShadow=false;scalp.renderOrder=4;scalp.material.depthTest=false;scalp.material.depthWrite=false;headGroup.add(scalp);headDetails.baldScalp=true;
   for(const side of [-1,1]){
    const eye=new THREE.Mesh(sphere,eyeMaterial);eye.name=side<0?"Left white eye surface":"Right white eye surface";
    eye.scale.set(headSize.x*.055,headSize.y*.052,headSize.z*.04);
    eye.position.set(side*headSize.x*.16,-headSize.y*.12,headSize.z*.47);
    eye.userData.skinLayer=true;eye.renderOrder=6;headGroup.add(eye);headDetails.eyes++;
    const ear=new THREE.Mesh(earGeometry,skinDetailMaterial);ear.name=side<0?"Left defined ear":"Right defined ear";
    ear.scale.set(headSize.x*.11,headSize.y*.18,headSize.z*.065);
    ear.position.set(side*headSize.x*.56,-headSize.y*.08,headSize.z*.025);
    ear.rotation.z=side*.10;ear.rotation.y=side*-.18;ear.renderOrder=5;
    ear.userData.skinLayer=true;headGroup.add(ear);
    const concha=new THREE.Mesh(sphere,new THREE.MeshPhysicalMaterial({color:0xc18e7c,roughness:.86,metalness:0,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
    concha.name=side<0?"Left ear concha":"Right ear concha";
    concha.scale.set(headSize.x*.045,headSize.y*.09,headSize.z*.03);
    concha.position.set(side*headSize.x*.575,-headSize.y*.09,headSize.z*.065);
    concha.rotation.z=side*.10;concha.renderOrder=6;concha.userData.skinLayer=true;headGroup.add(concha);headDetails.ears++;
   }
  }
 // Small overlapping skin pads bridge the visible tears at movable joints.
 // Each pad follows its own articulated skin-rig bone so it does not become
 // a static band when the limbs are posed.
 const jointPads=[
  ["l shoulders",.043],["r shoulders",.043],["l elbows",.027],["r elbows",.027],
  ["l wrists",.019],["r wrists",.019],["l hips",.044],["r hips",.044],
  ["l knees",.031],["r knees",.031],["l ankles",.021],["r ankles",.021]
 ];
 root.updateMatrixWorld(true);skeleton.update();
 const jointPadMaterial=skinMaterial.clone();jointPadMaterial.depthTest=false;jointPadMaterial.depthWrite=false;
 for(const [suffix,radius] of jointPads){
  const bone=skeleton.bones.find(item=>item.name.endsWith(suffix));
  if(!bone)continue;
  const parentBone=bone.parent?.isBone?bone.parent:null,childBone=bone.children.find(item=>item.isBone);
  let axis=new THREE.Vector3(0,1,0);
  if(parentBone&&childBone){
   const parentPoint=bone.worldToLocal(parentBone.getWorldPosition(new THREE.Vector3()));
   const childPoint=bone.worldToLocal(childBone.getWorldPosition(new THREE.Vector3()));
   const candidate=childPoint.sub(parentPoint);if(candidate.lengthSq()>.000001)axis=candidate.normalize();
  }else if(childBone){
   const candidate=bone.worldToLocal(childBone.getWorldPosition(new THREE.Vector3()));if(candidate.lengthSq()>.000001)axis=candidate.normalize();
  }
  const isBroadJoint=suffix.includes("shoulders")||suffix.includes("hips");
  const pad=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),jointPadMaterial);
  pad.name="Skin joint transition sleeve · "+suffix;
  pad.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  pad.scale.set(radius*(isBroadJoint ? .48 : .58),radius*(isBroadJoint ? .72 : 1.05),radius*(isBroadJoint?.48:.58));
  pad.castShadow=false;pad.receiveShadow=false;pad.renderOrder=3;pad.userData.skinLayer=true;bone.add(pad);
 }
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
 const adjacentSections={
  "torso-head":["upper-arm-l","upper-arm-r","thigh-l","thigh-r"],
  "upper-arm-l":["torso-head","forearm-l"],"upper-arm-r":["torso-head","forearm-r"],
  "forearm-l":["upper-arm-l","hand-l"],"forearm-r":["upper-arm-r","hand-r"],
  "hand-l":["forearm-l"],"hand-r":["forearm-r"],
  "thigh-l":["torso-head","lower-leg-l"],"thigh-r":["torso-head","lower-leg-r"],
  "lower-leg-l":["thigh-l","foot-l"],"lower-leg-r":["thigh-r","foot-r"],
  "foot-l":["lower-leg-l"],"foot-r":["lower-leg-r"]
 };
 const torsoPartIds=["FMA10461","FMA10462","FMA22984","FMA45285","FMA22988","FMA23021","FMA12166","FMA54241"];
 const addMappingBones=(allowed,mapping)=>{
  if(!mapping)return;
  for(const index of [mapping.a,mapping.b,mapping.startBridgeBone,...(mapping.shoulders||[]).map(item=>item.bone??item.b)])if(Number.isInteger(index))allowed.add(skeleton.bones[index]?.name||"UNKNOWN");
 };
 const addSectionBones=(allowed,sectionKey)=>{
  if(sectionKey==="torso-head")for(const partId of torsoPartIds)addMappingBones(allowed,partBoneMap[partId]);
  else addMappingBones(allowed,sectionMappings.get(sectionKey));
 };
 for(const [key,section] of sectionGroups){
  const allowed=new Set();
  addSectionBones(allowed,key);
  for(const adjacent of adjacentSections[key]||[])addSectionBones(allowed,adjacent);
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
 const boundaryPairs={};
 const requiredSections=["torso-head","upper-arm-l","upper-arm-r","forearm-l","forearm-r","hand-l","hand-r","thigh-l","thigh-r","lower-leg-l","lower-leg-r","foot-l","foot-r"];
 const missingSections=requiredSections.filter(key=>!sectionCounts[key]);
 if(missingSections.length)throw new Error("Male skin is missing independently replaceable sections: "+missingSections.join(", "));
 return{group,sections:Object.fromEntries(sectionGroups),sectionCounts,sectionBoneUsage,receivesShadow:[...sectionGroups.values()].some(section=>section.children.some(mesh=>mesh.receiveShadow)),boundaryTopology:{uniqueEdges:[...sectionEdgeCounts.values()].reduce((sum,edges)=>sum+edges.size,0),sharedSectionEdges:sharedBoundaryEdges.length,sharedBoundaryVertices:reconciledBoundaryVertices,sharedBoundaryNormals:reconciledBoundaryNormals,transitionBlendVertices,closedShellBoundaryLoops,closedShellCapTriangles,pairedBoundaryLoopPairs,closedShellEndCapCount,sleeveExtensionCount,sleeveExtensionDistanceMax:Number(sleeveExtensionDistanceMax.toFixed(4)),sharedJointSeamCount,sharedJointSeamEndpoints:[...sharedJointSeamEndpoints].sort(),sharedTorsoSeamCount,sleeveExtensionMax:Number(sleeveExtensionDistanceMax.toFixed(4)),pelvicBridgeOutwardBulge,neutralPelvicCover:true,axillaryBridgeCount:axillaryBridgeSections.size,axillaryWebCount,shoulderTransitionCount,closedShellEndCapSections:[...closedShellEndCapSections].sort(),closedShellEndCapEndpoints:[...closedShellEndCapEndpoints].sort(),boundaryLoopProximities,sectionPairs:boundaryPairs},anchoredEndpointVertices,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,excludedHairTriangles,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}


// Recover the historical integrated "Average Size" appearance from the
// original male skin GLB. These are source triangles from the original mesh,
// not a procedural recreation or an interchangeable attachment.
export async function buildLegacyAverage({THREE,loader,url,targetBounds}){
 const gltf=await loader.loadAsync(url),source=gltf.scene;
 source.updateMatrixWorld(true);
 const metadata=[];
 source.traverse(object=>{if(object.userData?.humanBody)metadata.push(object.userData.humanBody);});
 if(metadata.length!==1)throw new Error("Legacy Average source mesh metadata is missing or duplicated.");
 const parts=metadata[0].parts;
 if(!Array.isArray(parts))throw new Error("Legacy Average source mesh part catalogue is unavailable.");
 const legacyPartIds=new Set(["FMA322817","FMA54319"]);
 const partIndices=new Set();
 parts.forEach((value,index)=>{
  const id=String(value).split("~")[0];
  if(legacyPartIds.has(id))partIndices.add(index);
 });
 if(!partIndices.size)throw new Error("Legacy Average source mesh parts were not found in the original catalogue.");
 const sourceBounds=new THREE.Box3(),batches=[];
 source.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry?.attributes?.position)return;
  let geometry=mesh.geometry.clone();
  if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part")||geometry.getAttribute("_PART");
  if(!position||!part){geometry.dispose();return;}
  mesh.updateWorldMatrix(true,false);
  const matrix=mesh.matrixWorld;
  const takeByPart=new Map();
  for(let i=0;i+2<position.count;i+=3){
   const index=Math.round(part.getX(i));
   const tri=[i,i+1,i+2];
   if(partIndices.has(index)){
    if(!takeByPart.has(index))takeByPart.set(index,[]);
    takeByPart.get(index).push(...tri);
   }else{
    for(const vertex of tri)sourceBounds.expandByPoint(new THREE.Vector3(position.getX(vertex),position.getY(vertex),position.getZ(vertex)).applyMatrix4(matrix));
   }
  }
  if(takeByPart.size){
   for(const [partIndex,take] of takeByPart){
    const label=String(parts[partIndex]||"").split("~").slice(1).join("~").trim();
    batches.push({geometry:geometry.clone(),material:mesh.material,mesh,matrix:matrix.clone(),take,partIndex,partLabel:label});
   }
  }
  geometry.dispose();
 });
 if(sourceBounds.isEmpty()||!batches.length)throw new Error("Legacy Average source mesh contains no recoverable external-anatomy triangles.");
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),targetSize=targetBounds.getSize(new THREE.Vector3());
 if(sourceSize.y<=0||targetSize.y<=0)throw new Error("Legacy Average source and target body bounds cannot be aligned.");
 const scale=targetSize.y/sourceSize.y;
 const sourceCenter=sourceBounds.getCenter(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 const offset=new THREE.Vector3(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 const align=new THREE.Matrix4().makeScale(scale,scale,scale);
 const translation=new THREE.Matrix4().makeTranslation(offset.x,offset.y,offset.z);
 const prepared=batches.map(batch=>{
  const geometry=batch.geometry;geometry.setIndex(batch.take);
  geometry.clearGroups();geometry.addGroup(0,batch.take.length,0);
  geometry.applyMatrix4(batch.matrix);
  geometry.applyMatrix4(translation.clone().multiply(align));
  geometry.computeVertexNormals();
  const sourcePosition=geometry.getAttribute("position"),partBounds=new THREE.Box3();
  for(const vertex of batch.take)partBounds.expandByPoint(new THREE.Vector3(sourcePosition.getX(vertex),sourcePosition.getY(vertex),sourcePosition.getZ(vertex)));
  geometry.boundingBox=partBounds;
  geometry.boundingSphere=new THREE.Sphere(partBounds.getCenter(new THREE.Vector3()),partBounds.getSize(new THREE.Vector3()).length()/2);
  const size=partBounds.getSize(new THREE.Vector3());
  const axes=["x","y","z"].sort((a,b)=>size[b]-size[a]);
  const axis=axes[0],aspectRatio=size[axis]/Math.max(size[axes[1]],1e-6);
  const low=new THREE.Vector3(),high=new THREE.Vector3();
  low[axis]=geometry.boundingBox.min[axis];high[axis]=geometry.boundingBox.max[axis];
  const headAtMin=low.distanceTo(targetCenter)>high.distanceTo(targetCenter);
  return{...batch,geometry,size,axis,aspectRatio,headAtMin,sourcePartId:String(parts[batch.partIndex]||"").split("~")[0]};
 });
 // The source catalogue only carries numeric FMA IDs. Identify the elongated
 // penile region by its geometry, then split its proximal cap into a distinct
 // glans surface so its natural colour is independent of the shaft material.
 const penileRegion=prepared.reduce((best,item)=>!best||item.aspectRatio>best.aspectRatio?item:best,null);
 const group=new THREE.Group();group.name="Legacy 1 · Average Size · recovered original source mesh";
 const regionDiagnostics=[];let faces=0;
 const makeSkinMaterial=(batch,isGlans)=>{
  // Unlit fallback isolates the recovered geometry from the scene's PBR
  // lighting while the body-shell overlap is being verified.
  const material=new THREE.MeshBasicMaterial({
   color:isGlans?0xc98279:0xe0b49a,
   side:THREE.DoubleSide,map:null,vertexColors:false,
   transparent:false,opacity:1,depthTest:false,depthWrite:false,toneMapped:false
  });
  material.color.setHex(isGlans?0xc98279:0xe0b49a);
  material.needsUpdate=true;
  return material;
 };
 const addRegionMesh=(batch,indices,label,isGlans)=>{
  if(!indices.length)return;
  const geometry=batch.geometry.clone();geometry.setIndex(indices);
  geometry.clearGroups();geometry.addGroup(0,indices.length,0);
  geometry.computeVertexNormals();
  const position=geometry.getAttribute("position"),bounds=new THREE.Box3();
  for(const vertex of indices)bounds.expandByPoint(new THREE.Vector3(position.getX(vertex),position.getY(vertex),position.getZ(vertex)));
  geometry.boundingBox=bounds;geometry.boundingSphere=new THREE.Sphere(bounds.getCenter(new THREE.Vector3()),bounds.getSize(new THREE.Vector3()).length()/2);
  const mesh=new THREE.Mesh(geometry,makeSkinMaterial(batch,isGlans));
  mesh.name="Recovered Original Average Size · "+label;
  mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=10;mesh.frustumCulled=false;
  mesh.userData={legacySource:true,sourcePartIds:[...legacyPartIds],sourcePartId:batch.sourcePartId,sourcePartIndex:batch.partIndex,sourcePartLabel:label,glansTone:isGlans,interchangeable:false,integratedSkinLayer:true};
  group.add(mesh);
 };
 for(const batch of prepared){
  const position=batch.geometry.getAttribute("position"),full=batch.take,glans=[],shaft=[];
  const axisGetter=batch.axis==="x"?"getX":batch.axis==="y"?"getY":"getZ";
  const axisValue=index=>position[axisGetter](index);
  const namedGlans=/glans|glans penis|head of penis/i.test(batch.partLabel||"");
  const isPenile=batch===penileRegion&&!namedGlans;
  const threshold=batch.headAtMin
   ?batch.geometry.boundingBox.min[batch.axis]+batch.size[batch.axis]*.20
   :batch.geometry.boundingBox.max[batch.axis]-batch.size[batch.axis]*.20;
  if(namedGlans){glans.push(...full);}
  else if(isPenile){
   for(let i=0;i+2<full.length;i+=3){
    const a=full[i],b=full[i+1],c=full[i+2];
    const centroid=(axisValue(a)+axisValue(b)+axisValue(c))/3;
    const inHead=batch.headAtMin?centroid<=threshold:centroid>=threshold;
    (inHead?glans:shaft).push(a,b,c);
   }
   if(!glans.length){
    const ordered=[];
    for(let i=0;i+2<full.length;i+=3){
     const a=full[i],b=full[i+1],c=full[i+2];
     ordered.push({indices:[a,b,c],value:(axisValue(a)+axisValue(b)+axisValue(c))/3});
    }
    ordered.sort((a,b)=>batch.headAtMin?a.value-b.value:b.value-a.value);
    const capCount=Math.max(1,Math.floor(ordered.length*.18));
    for(let i=0;i<ordered.length;i++)(i<capCount?glans:shaft).push(...ordered[i].indices);
   }
  }else{shaft.push(...full);}
  const fallbackLabel=batch.partLabel||("Source region "+batch.sourcePartId);
  if(namedGlans){
   addRegionMesh(batch,glans,"Glans · distinct natural tone",true);
  }else if(isPenile){
   addRegionMesh(batch,shaft,"Penile shaft · "+fallbackLabel,false);
   addRegionMesh(batch,glans,"Glans · distinct natural tone",true);
  }else{
   addRegionMesh(batch,shaft,fallbackLabel,false);
  }
  regionDiagnostics.push({partId:batch.sourcePartId,label:fallbackLabel,dimensions:batch.size.toArray(),axis:batch.axis,aspectRatio:batch.aspectRatio,triangles:full.length/3,glansTriangles:glans.length/3});
  faces+=full.length/3;batch.geometry.dispose();
 }
 group.userData={legacyId:1,label:"Average Size",source:"Original Model Studio body-skin.glb source mesh",faces,partLabels:prepared.map(batch=>batch.partLabel||("Source region "+batch.sourcePartId)),sourcePartIds:prepared.map(batch=>batch.sourcePartId),regionDiagnostics,glansToneMeshCount:group.children.filter(mesh=>mesh.userData.glansTone).length,integratedSkinLayer:true,interchangeable:false};
 return group;
}
