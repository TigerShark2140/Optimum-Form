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
 let sourceTriangles=0,visibleTriangles=0,meshCount=0,skinnedVertices=0;
 // Second pass creates skinned geometry. Each surface vertex receives up to two
 // influences along its anatomical segment, blending at the adjacent joint.
 for(const original of sourceMeshes){
  original.updateWorldMatrix(true,false);
  let geometry=original.geometry.clone();if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part"),attributes=geometry.attributes;
  const kept={};for(const key of Object.keys(attributes)){if(key!=="_part")kept[key]=[];}
  const skinIndices=[],skinWeights=[];
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i),partId=String(parts[partIndex]).split("~")[0];
   if(sensitive.has(partId))continue;
   const mapping=partBoneMap[partId]||{a:rootBoneIndex};
   for(let v=0;v<3;v++){
    const vertex=i+v;
    for(const [key,attribute] of Object.entries(attributes)){
     if(key==="_part")continue;
     for(let c=0;c<attribute.itemSize;c++)kept[key].push(component(attribute,vertex,c));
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
     const start=new THREE.Vector3(...mapping.start),end=new THREE.Vector3(...mapping.end);
     const da=alignedPoint.distanceTo(start),db=alignedPoint.distanceTo(end),sum=da+db;
     const distal=sum>1e-8?THREE.MathUtils.clamp(da/sum,0,1):.5,proximal=1-distal;
     if(mapping.blendBone!==undefined&&mapping.blendCenter&&mapping.blendRadius){
      const distance=alignedPoint.distanceTo(new THREE.Vector3(...mapping.blendCenter));
      const t=THREE.MathUtils.clamp(distance/mapping.blendRadius,0,1),blend=1-t*t*(3-2*t);
      indices=[mapping.a,mapping.b,mapping.blendBone,0];
      weights=[proximal*(1-blend),distal,proximal*blend,0];
     }else{
      indices=[mapping.a,mapping.b,0,0];weights=[proximal,distal,0,0];
     }
    }else if(mapping.b!==undefined&&mapping.b!==mapping.a){
     indices=[mapping.a??rootBoneIndex,mapping.b,0,0];weights=[.5,.5,0,0];
    }
    skinIndices.push(...indices);skinWeights.push(...weights);skinnedVertices++;
   }
   sourceTriangles++;visibleTriangles++;
  }
  if(!kept.position.length){geometry.dispose();continue;}
  const filtered=new THREE.BufferGeometry();
  for(const [key,values] of Object.entries(kept))filtered.setAttribute(key,new THREE.Float32BufferAttribute(values,attributes[key].itemSize));
  filtered.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  filtered.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  if(!filtered.getAttribute("normal"))filtered.computeVertexNormals();
  filtered.computeBoundingBox();filtered.computeBoundingSphere();
  const mesh=new THREE.SkinnedMesh(filtered,skinMaterial);
  mesh.name="Male skinned surface · "+original.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=false;mesh.frustumCulled=false;mesh.userData.skinLayer=true;
  mesh.applyMatrix4(original.matrixWorld);
  group.add(mesh);meshCount++;geometry.dispose();
 }
 if(meshCount<1||visibleTriangles<1000||skinnedVertices<3000)throw new Error("Male skin asset did not contain enough skinned surface geometry.");
 root.add(group);root.updateMatrixWorld(true);skeleton.update();
 for(const mesh of group.children)mesh.bind(skeleton);
 return{group,count:meshCount,meshCount,sourceTriangles,visibleTriangles,skinnedVertices,boneCount:skeleton.bones.length,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale,offset:offset.toArray()};
}
