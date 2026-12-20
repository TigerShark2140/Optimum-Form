// Continuous, animation-first male skin shell.
// The imported source surface is rebuilt as one welded SkinnedMesh rather than
// thirteen independently capped limb shells. Joint weights are reconciled at
// shared source vertices so the surface remains continuous through articulation.
export async function buildMaleSkin({THREE,loader,url,targetBounds,root,skeleton,rootBoneIndex,partBoneMap}){
 const gltf=await loader.loadAsync(url),source=gltf.scene;
 source.updateMatrixWorld(true);
 const metadata=[];
 source.traverse(object=>{if(object.userData?.humanBody)metadata.push(object.userData.humanBody);});
 if(metadata.length!==1)throw new Error("Male skin asset metadata is missing or duplicated.");
 const meta=metadata[0],parts=meta.parts;
 if(meta.formatVersion!==1||meta.layer!=="skin"||!Array.isArray(parts))throw new Error("Male skin asset has an unsupported part catalogue.");
 if(!skeleton?.bones?.length||!Number.isInteger(rootBoneIndex)||!partBoneMap)throw new Error("Male skin rig is missing its bone and anatomical mapping.");
 const sensitive=new Set(["FMA322817","FMA54319"]);
 const readPartIndex=(attribute,index)=>{
  const raw=attribute.array[index*attribute.itemSize];
  return attribute.normalized&&!(attribute.array instanceof Float32Array)&&!(attribute.array instanceof Float64Array)?raw:Math.round(attribute.getX(index));
 };
 const component=(attribute,index,c)=>c===0?attribute.getX(index):c===1?attribute.getY(index):c===2?attribute.getZ(index):attribute.getW(index);
 const pointKey=point=>[point.x,point.y,point.z].map(value=>Math.round(value*100000)).join(",");
 const uvKey=(attribute,index)=>{
  if(!attribute)return"0,0";
  return[attribute.getX(index),attribute.getY(index)].map(value=>Math.round(value*100000)).join(",");
 };
 const sourceBounds=new THREE.Box3(),sourceMeshes=[];
 let excludedHairTriangles=0,sourceTriangles=0,excludedTriangleTotal=0;
 const excludedPartCounts={};
 source.traverse(original=>{
  if(!original.isMesh||!original.geometry?.attributes?.position)return;
  original.updateWorldMatrix(true,false);
  let geometry=original.geometry.clone();if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part");
  if(!position||!part||position.count%3!==0)throw new Error("Male skin mesh is missing its triangle part map.");
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i);
   if(partIndex<0||partIndex>=parts.length)throw new Error("Male skin mesh references an unknown anatomical part.");
   const entry=String(parts[partIndex]),partId=entry.split("~")[0],label=entry.split("~").slice(1).join(" ").toLowerCase();
   if(/\bhair\b|hairstyle|hair style/.test(label)){excludedHairTriangles++;continue;}
   if(sensitive.has(partId)){excludedPartCounts[partId]=(excludedPartCounts[partId]||0)+1;excludedTriangleTotal++;continue;}
   for(let v=0;v<3;v++)sourceBounds.expandByPoint(new THREE.Vector3(position.getX(i+v),position.getY(i+v),position.getZ(i+v)).applyMatrix4(original.matrixWorld));
  }
  sourceMeshes.push(original);sourceTriangles+=position.count/3;geometry.dispose();
 });
 if(!sourceMeshes.length||sourceBounds.isEmpty()||!excludedTriangleTotal)throw new Error("Male skin source is missing its retained body or optional-anatomy catalogue.");
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),sourceCenter=sourceBounds.getCenter(new THREE.Vector3());
 const targetSize=targetBounds.getSize(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 const scale=targetSize.y/sourceSize.y;
 const offset=new THREE.Vector3(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 const sections=new Map();
 const makeBatch=key=>{
  if(!sections.has(key))sections.set(key,{key,positions:[],uvs:[],indices:[],vertices:new Map(),normalSums:new Map(),influenceSums:new Map(),influenceCounts:new Map(),triangles:0});
  return sections.get(key);
 };
 const smooth=t=>{const x=THREE.MathUtils.clamp(t,0,1);return x*x*(3-2*x);};
 const influenceCache=new WeakMap();
 const preparedMapping=mapping=>{
  if(influenceCache.has(mapping))return influenceCache.get(mapping);
  const prepared={...mapping};
  if(mapping.start&&mapping.end){prepared.startPoint=new THREE.Vector3(...mapping.start);prepared.endPoint=new THREE.Vector3(...mapping.end);prepared.axis=prepared.endPoint.clone().sub(prepared.startPoint);prepared.axisLengthSq=prepared.axis.lengthSq();}
  if(Array.isArray(mapping.shoulders))prepared.shoulderCandidates=mapping.shoulders.map(candidate=>({...candidate,point:new THREE.Vector3(...candidate.position)}));
  influenceCache.set(mapping,prepared);return prepared;
 };
 const vertexInfluence=(mapping,point)=>{
  mapping=preparedMapping(mapping);
  const influences=new Map();
  const add=(bone,weight)=>{if(Number.isInteger(bone)&&bone>=0&&bone<skeleton.bones.length&&weight>1e-7)influences.set(bone,(influences.get(bone)||0)+weight);};
  if(Array.isArray(mapping.shoulders)&&mapping.shoulders.length){
   let nearest=mapping.shoulders[0],distance=Infinity;
   for(const candidate of mapping.shoulderCandidates||[]){const d=point.distanceTo(candidate.point);if(d<distance){nearest=candidate;distance=d;}}
   const t=THREE.MathUtils.clamp(distance/(mapping.blendRadius||.15),0,1),falloff=1-smooth(t);
   add(mapping.a??rootBoneIndex,1-falloff);add(nearest.bone??nearest.b,falloff);
  }else if(mapping.b!==undefined&&mapping.b!==mapping.a&&mapping.start&&mapping.end){
   const a=mapping.startPoint,b=mapping.endPoint,axis=mapping.axis,lengthSq=mapping.axisLengthSq;
   const distal=lengthSq>1e-10?THREE.MathUtils.clamp(point.clone().sub(a).dot(axis)/lengthSq,0,1):.5;
   const blend=THREE.MathUtils.clamp(mapping.endpointBlendFraction??.18,.05,.4);
   const startAnchor=1-smooth(distal/blend),endAnchor=1-smooth((1-distal)/blend);
   const free=Math.max(0,1-startAnchor-endAnchor),total=startAnchor+endAnchor+free||1;
   add(mapping.a,(1-distal)*free/total+startAnchor/total);
   add(mapping.b,distal*free/total+endAnchor/total);
   if(Number.isInteger(mapping.startBridgeBone)&&mapping.startBridgeWeight>0){
    const bridge=THREE.MathUtils.clamp(mapping.startBridgeWeight*(1-smooth(distal/.22)),0,.45);
    for(const [bone,weight] of [...influences])influences.set(bone,weight*(1-bridge));
    add(mapping.startBridgeBone,bridge);
   }
  }else if(Number.isInteger(mapping.a))add(mapping.a,1);
  if(!influences.size)add(rootBoneIndex,1);
  const total=[...influences.values()].reduce((sum,value)=>sum+value,0)||1;
  for(const [bone,value] of influences)influences.set(bone,value/total);
  return influences;
 };
 const muscleRelief=(point,normal)=>{
  // Subtle continuous sculpting follows the original body surface; it does not
  // add floating muscle pads or separate geometry at the pectorals/abdominals.
  const h=targetSize.y,x=point.x-targetCenter.x,y=(point.y-targetBounds.min.y)/h;
  const front=Math.max(0,normal.z);
  if(front<.15)return 0;
  const gaussian=(a,b,wx,wy)=>Math.exp(-((a/wx)**2+(b/wy)**2)*1.65);
  const pecY=.735,pecX=targetSize.x*.115,pecW=targetSize.x*.105,pecH=h*.038;
  let relief=(gaussian(x-pecX,point.y-(targetBounds.min.y+h*pecY),pecW,pecH)+gaussian(x+pecX,point.y-(targetBounds.min.y+h*pecY),pecW,pecH))*.0045;
  const abY=[.665,.625,.585],abX=targetSize.x*.052,abW=targetSize.x*.047,abH=h*.018;
  for(const row of abY)for(const side of [-1,1])relief+=gaussian(x-side*abX,point.y-(targetBounds.min.y+h*row),abW,abH)*.0019;
  return relief*front;
 };
 const textureSet=()=>{
  const size=1024,colour=document.createElement("canvas"),rough=document.createElement("canvas"),bump=document.createElement("canvas");
  for(const canvas of [colour,rough,bump]){canvas.width=size;canvas.height=size;}
  const c=colour.getContext("2d"),r=rough.getContext("2d"),b=bump.getContext("2d");
  const image=c.createImageData(size,size),roughImage=r.createImageData(size,size),bumpImage=b.createImageData(size,size);
  let seed=214013;const random=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
  for(let i=0;i<size*size;i++){
   const n=(random()-.5)*13,variation=(random()-.5)*5;
   image.data[i*4]=Math.max(0,Math.min(255,220+n+variation));
   image.data[i*4+1]=Math.max(0,Math.min(255,174+n*.78));
   image.data[i*4+2]=Math.max(0,Math.min(255,151+n*.72));
   image.data[i*4+3]=255;
   const pore=random()<.035?-18:random()<.045?12:0;
   const rv=Math.max(0,Math.min(255,184+(random()-.5)*20));
   roughImage.data[i*4]=roughImage.data[i*4+1]=roughImage.data[i*4+2]=rv;roughImage.data[i*4+3]=255;
   const bv=Math.max(0,Math.min(255,128+pore+(random()-.5)*9));
   bumpImage.data[i*4]=bumpImage.data[i*4+1]=bumpImage.data[i*4+2]=bv;bumpImage.data[i*4+3]=255;
  }
  c.putImageData(image,0,0);r.putImageData(roughImage,0,0);b.putImageData(bumpImage,0,0);
  for(let i=0;i<18000;i++){
   const x=random()*size,y=random()*size,rad=.25+random()*.8;
   b.fillStyle=random()>.5?"rgba(255,255,255,.14)":"rgba(0,0,0,.12)";
   b.beginPath();b.arc(x,y,rad,0,Math.PI*2);b.fill();
  }
  const map=new THREE.CanvasTexture(colour),roughnessMap=new THREE.CanvasTexture(rough),bumpMap=new THREE.CanvasTexture(bump);
  map.colorSpace=THREE.SRGBColorSpace;
  for(const texture of [map,roughnessMap,bumpMap]){texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;}
  return{map,roughnessMap,bumpMap};
 };
 const textures=textureSet();
 const skinMaterial=new THREE.MeshPhysicalMaterial({color:0xffffff,map:textures.map,roughness:.68,roughnessMap:textures.roughnessMap,bumpMap:textures.bumpMap,bumpScale:.00028,metalness:0,clearcoat:.055,clearcoatRoughness:.86,sheen:.12,sheenColor:new THREE.Color(0xd59a83),side:THREE.DoubleSide});
 const glansMaterial=new THREE.MeshPhysicalMaterial({color:0xd59a91,map:textures.map,roughness:.62,roughnessMap:textures.roughnessMap,bumpMap:textures.bumpMap,bumpScale:.0002,clearcoat:.08,clearcoatRoughness:.82,side:THREE.DoubleSide});
 const legacyShaftMaterial=skinMaterial.clone(),legacyGlansMaterial=glansMaterial.clone();
 const makeVertex=(batch,original,geometry,vertex,mapping,normalMatrix)=>{
  const p=geometry.getAttribute("position"),n=geometry.getAttribute("normal"),uv=geometry.getAttribute("uv");
  const sourcePoint=new THREE.Vector3(p.getX(vertex),p.getY(vertex),p.getZ(vertex)).applyMatrix4(original.matrixWorld);
  const aligned=sourcePoint.clone().multiplyScalar(scale).add(offset);
  const normal=n?new THREE.Vector3(n.getX(vertex),n.getY(vertex),n.getZ(vertex)).applyMatrix3(normalMatrix).normalize():new THREE.Vector3(0,1,0);
  const positionKey=pointKey(sourcePoint),key=positionKey+"|"+uvKey(uv,vertex);
  const influence=vertexInfluence(mapping,aligned);
  if(!batch.influenceSums.has(positionKey)){batch.influenceSums.set(positionKey,new Map());batch.influenceCounts.set(positionKey,0);batch.normalSums.set(positionKey,new THREE.Vector3());}
  const sum=batch.influenceSums.get(positionKey);
  for(const [bone,weight] of influence)sum.set(bone,(sum.get(bone)||0)+weight);
  batch.influenceCounts.set(positionKey,batch.influenceCounts.get(positionKey)+1);
  batch.normalSums.get(positionKey).add(normal);
  if(batch.vertices.has(key))return batch.vertices.get(key);
  const relief= batch.key==="body"?muscleRelief(aligned,normal):0;
  aligned.addScaledVector(normal,relief);
  const index=batch.positions.length/3;
  batch.vertices.set(key,index);
  batch.positions.push(aligned.x,aligned.y,aligned.z);
  if(uv)batch.uvs.push(uv.getX(vertex),uv.getY(vertex));
  else batch.uvs.push(Math.atan2(aligned.z-targetCenter.z,aligned.x-targetCenter.x)/(Math.PI*2)+.5,(aligned.y-targetBounds.min.y)/targetSize.y);
  return index;
 };
 for(const original of sourceMeshes){
  original.updateWorldMatrix(true,false);
  let geometry=original.geometry.clone();if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part");
  const normalMatrix=new THREE.Matrix3().getNormalMatrix(original.matrixWorld);
  const batches=new Map();
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i),entry=String(parts[partIndex]),partId=entry.split("~")[0],partLabel=entry.split("~").slice(1).join(" ").toLowerCase();
   if(/\bhair\b|hairstyle|hair style/.test(partLabel))continue;
   const sectionKey=sensitive.has(partId)?(partId==="FMA54319"?"legacy-1-glans":"legacy-1-shaft"):(partId==="FMA22984"&&partLabel==="neutral"?"neutral-pelvis-base":"body");
   if(!batches.has(sectionKey))batches.set(sectionKey,makeBatch(sectionKey));
   const batch=batches.get(sectionKey),mapping=partBoneMap[partId]||{a:rootBoneIndex};
   const tri=[0,1,2].map(v=>makeVertex(batch,original,geometry,i+v,mapping,normalMatrix));
   batch.indices.push(...tri);batch.triangles++;
  }
  for(const batch of batches.values())batch.sourceMeshes=(batch.sourceMeshes||0)+1;
  geometry.dispose();
 }
 const group=new THREE.Group();group.name="Male continuous animation-ready skin";group.userData={continuousUnifiedSurface:true,animationFirst:true};
 const sectionGroups={};
 const sectionCounts={},sectionBoneUsage={};
 let meshCount=0,visibleTriangles=0,skinnedVertices=0,weldedVertices=0;
 const createSection=(key,material)=>{
  const batch=sections.get(key);if(!batch||!batch.indices.length)return null;
  const geometry=new THREE.BufferGeometry(),vertexCount=batch.positions.length/3;
  const normals=new Float32Array(vertexCount*3),skinIndices=new Uint16Array(vertexCount*4),skinWeights=new Float32Array(vertexCount*4);
  for(const [key,index] of batch.vertices){
   const positionKey=key.split("|")[0],normal=batch.normalSums.get(positionKey)?.clone().normalize()||new THREE.Vector3(0,1,0);
   normals[index*3]=normal.x;normals[index*3+1]=normal.y;normals[index*3+2]=normal.z;
   const sums=batch.influenceSums.get(positionKey)||new Map(),count=batch.influenceCounts.get(positionKey)||1;
   const top=[...sums].map(([bone,value])=>[bone,value/count]).sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((sum,item)=>sum+item[1],0)||1;
   top.forEach(([bone,value],slot)=>{skinIndices[index*4+slot]=bone;skinWeights[index*4+slot]=value/total;});
  }
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(batch.positions,3));
  geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(batch.uvs,2));
  geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  geometry.setIndex(batch.indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const section=new THREE.Group();section.name="Male skin section · "+key;section.userData={skinSection:key,independentlyReplaceable:true,neutralPelvicBase:key==="neutral-pelvis-base",legacyAnatomyPart:key.startsWith("legacy-1-")};
  const mesh=new THREE.SkinnedMesh(geometry,material);
  mesh.name=key==="body"?"Male continuous skin shell · unified welded surface":key==="neutral-pelvis-base"?"Male neutral pelvic skin cover":key==="legacy-1-glans"?"Legacy 1 · Glans":"Legacy 1 · Average Size";
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=false;mesh.frustumCulled=false;
  mesh.userData={skinLayer:true,skinSection:key,legacyAnatomyPart:key.startsWith("legacy-1-"),continuousUnifiedSurface:key==="body"};
  section.add(mesh);group.add(section);sectionGroups[key]=section;
  const used=new Set();for(let i=0;i<skinIndices.length;i++)if(skinWeights[i]>.00001)used.add(skeleton.bones[skinIndices[i]]?.name||"UNKNOWN");
  sectionCounts[key]={meshCount:1,visibleTriangles:batch.triangles};sectionBoneUsage[key]=[...used].sort();
  meshCount++;visibleTriangles+=batch.triangles;skinnedVertices+=vertexCount;
  weldedVertices+=Math.max(0,batch.triangles*3-vertexCount);
  return section;
 };
 createSection("body",skinMaterial);
 createSection("neutral-pelvis-base",skinMaterial);
 createSection("legacy-1-shaft",legacyShaftMaterial);
 createSection("legacy-1-glans",legacyGlansMaterial);
 if(!sectionGroups.body||!sectionGroups["neutral-pelvis-base"]||!sectionGroups["legacy-1-shaft"]||!sectionGroups["legacy-1-glans"])throw new Error("Continuous male skin rebuild is missing its body, neutral pelvis, or optional Legacy 1 sections.");
 root.add(group);root.updateMatrixWorld(true);skeleton.update();
 group.traverse(object=>{if(object.isSkinnedMesh)object.bind(skeleton);});
 const bodyMesh=sectionGroups.body.children[0];
 if(bodyMesh.geometry.getAttribute("position").count<3000||bodyMesh.geometry.index.count<3000)throw new Error("Continuous male skin rebuild did not produce enough connected surface geometry.");
 const bodyVertexCount=bodyMesh.geometry.getAttribute("position").count;
 const bodyIndexCount=bodyMesh.geometry.index.count;
 const boundaryTopology={continuousUnifiedSurface:true,bodySkinnedMeshes:1,independentJointShells:0,independentJointCaps:0,weldedVertices,bodyVertexCount,bodyTriangles:bodyIndexCount/3,sharedJointSeamCount:0};
 return{group,sections:sectionGroups,sectionCounts,sectionBoneUsage,receivesShadow:true,boundaryTopology,anchoredEndpointVertices:0,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,excludedHairTriangles,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}
