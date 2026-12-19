// Replaceable male outer skin imported from the curated BodyParts3D surface.
// Sensitive external-genital skin and pubic hair are excluded by anatomical part ID.
// The retained native pelvic surface is the neutral base; no synthetic bridge is added.
export async function buildMaleSkin({THREE,loader,url,targetBounds,root}){
 const gltf=await loader.loadAsync(url);
 const source=gltf.scene;
 source.updateMatrixWorld(true);
 const metadata=[];
 source.traverse(object=>{if(object.userData?.humanBody)metadata.push(object.userData.humanBody);});
 if(metadata.length!==1)throw new Error("Male skin asset metadata is missing or duplicated.");
 const meta=metadata[0],parts=meta.parts,boxes=meta.boxes;
 if(meta.formatVersion!==1||meta.layer!=="skin"||!Array.isArray(parts)||!Array.isArray(boxes)||parts.length!==boxes.length)throw new Error("Male skin asset has an unsupported part catalogue.");
 const sensitive=new Set(["FMA322817","FMA54319"]);
 const skinMaterial=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.76,metalness:0,clearcoat:.035,clearcoatRoughness:.9,side:THREE.DoubleSide});
 const group=new THREE.Group();group.name="Male replaceable continuous skin surface";group.visible=true;
 let sourceTriangles=0,visibleTriangles=0,meshCount=0;
 const excludedPartCounts={};
 const readPartIndex=(attribute,index)=>{const raw=attribute.array[index*attribute.itemSize];return attribute.normalized&&!(attribute.array instanceof Float32Array)&&!(attribute.array instanceof Float64Array)?raw:Math.round(attribute.getX(index));};
 const excludedEdges=new Map();
 const pointKey=p=>p.map(v=>Math.round(v*100000)).join(",");
 const recordExcludedEdge=(a,b)=>{const ka=pointKey(a),kb=pointKey(b),key=ka<kb?ka+"|"+kb:kb+"|"+ka;const entry=excludedEdges.get(key)||{count:0,a,b};entry.count++;excludedEdges.set(key,entry);};
 source.traverse(original=>{
  if(!original.isMesh||!original.geometry?.attributes?.position)return;
  let geometry=original.geometry.clone();
  if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part");
  if(!position||!part||position.count%3!==0)throw new Error("Male skin mesh is missing its triangle part map.");
  const attributes=geometry.attributes;
  const kept={};for(const key of Object.keys(attributes))kept[key]=[];
  for(let i=0;i<position.count;i+=3){
   const partIndex=readPartIndex(part,i);
   if(partIndex<0||partIndex>=parts.length)throw new Error("Male skin mesh references an unknown anatomical part.");
   if(sensitive.has(String(parts[partIndex]).split("~")[0])){
    const excludedId=String(parts[partIndex]).split("~")[0];excludedPartCounts[excludedId]=(excludedPartCounts[excludedId]||0)+1;
    original.updateWorldMatrix(true,false);
    for(let vertex=0;vertex<3;vertex++){
     const point=new THREE.Vector3(position.getX(i+vertex),position.getY(i+vertex),position.getZ(i+vertex)).applyMatrix4(original.matrixWorld);
     const nextVertex=(vertex+1)%3;
     const nextPoint=new THREE.Vector3(position.getX(i+nextVertex),position.getY(i+nextVertex),position.getZ(i+nextVertex)).applyMatrix4(original.matrixWorld);
     recordExcludedEdge(point.toArray(),nextPoint.toArray());
    }
    continue;
   }
   sourceTriangles++;visibleTriangles++;
   for(let vertex=0;vertex<3;vertex++)for(const [key,attribute] of Object.entries(attributes)){
    for(let component=0;component<attribute.itemSize;component++)kept[key].push(component===0?attribute.getX(i+vertex):component===1?attribute.getY(i+vertex):component===2?attribute.getZ(i+vertex):attribute.getW(i+vertex));
   }
  }
  if(!kept.position.length){geometry.dispose();return;}
  const filtered=new THREE.BufferGeometry();
  for(const [key,values] of Object.entries(kept))filtered.setAttribute(key,new THREE.Float32BufferAttribute(values,attributes[key].itemSize));
  if(!filtered.getAttribute("normal"))filtered.computeVertexNormals();
  filtered.computeBoundingBox();filtered.computeBoundingSphere();
  const mesh=new THREE.Mesh(filtered,skinMaterial);mesh.name="Male skin surface · "+original.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=false;mesh.userData.skinLayer=true;
  original.updateWorldMatrix(true,false);
  mesh.applyMatrix4(original.matrixWorld);
  group.add(mesh);meshCount++;geometry.dispose();
 });
 if(meshCount<1||visibleTriangles<1000)throw new Error("Male skin asset did not contain enough visible surface geometry.");
 // Do not synthesize a raised patch over the groin. The excluded external-genital
 // surface is removed; the surrounding native pelvic skin remains the neutral base.
 const excludedTriangleTotal=Object.values(excludedPartCounts).reduce((sum,count)=>sum+count,0);
 if(!excludedTriangleTotal)throw new Error("Sensitive male external-anatomy triangles were not found in the skin mesh.");
 group.updateMatrixWorld(true);
 const sourceBounds=new THREE.Box3().setFromObject(group);
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),sourceCenter=sourceBounds.getCenter(new THREE.Vector3());
 const targetSize=targetBounds.getSize(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 if(sourceSize.y<=0||targetSize.y<=0)throw new Error("Male skin and skeleton bounds cannot be aligned.");
 const scale=targetSize.y/sourceSize.y;
 group.scale.setScalar(scale);
 group.position.set(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 root.add(group);root.updateMatrixWorld(true);
 return{group,count:meshCount,meshCount,sourceTriangles,visibleTriangles,excludedParts:[...sensitive],excludedPartCounts,excludedTriangleTotal,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale};
}
