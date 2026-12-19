// Replaceable male outer skin imported from the curated BodyParts3D surface.
// Sensitive external-genital skin and pubic hair are excluded by anatomical part ID.
// The neutral pelvic bridge closes the surface without adding genital anatomy.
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
 const group=new THREE.Group();group.name="Male replaceable continuous skin surface";group.visible=false;group.userData.skinLayer=true;
 let sourceTriangles=0,visibleTriangles=0,meshCount=0;
 source.traverse(original=>{
  if(!original.isMesh||!original.geometry?.attributes?.position)return;
  let geometry=original.geometry.clone();
  if(geometry.index)geometry=geometry.toNonIndexed();
  const position=geometry.getAttribute("position"),part=geometry.getAttribute("_part");
  if(!position||!part||position.count%3!==0)throw new Error("Male skin mesh is missing its triangle part map.");
  const attributes=geometry.attributes;
  const kept={};for(const key of Object.keys(attributes))kept[key]=[];
  for(let i=0;i<position.count;i+=3){
   const partIndex=Math.round(part.getX(i));
   if(partIndex<0||partIndex>=parts.length)throw new Error("Male skin mesh references an unknown anatomical part.");
   if(sensitive.has(String(parts[partIndex]).split("~")[0]))continue;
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
  const mesh=new THREE.Mesh(filtered,skinMaterial);mesh.name="Male skin surface · "+original.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.skinLayer=true;
  original.updateWorldMatrix(true,false);
  mesh.applyMatrix4(original.matrixWorld);
  group.add(mesh);meshCount++;geometry.dispose();
 });
 if(meshCount<1||visibleTriangles<1000)throw new Error("Male skin asset did not contain enough visible surface geometry.");
 const bridgeIndex=parts.findIndex(id=>String(id).split("~")[0]==="FMA322817");
 if(bridgeIndex<0)throw new Error("Male skin asset has no external pelvic reference bounds for the neutral closure.");
 const box=boxes[bridgeIndex];
 if(!Array.isArray(box)||box.length!==6)throw new Error("Male skin pelvic reference bounds are invalid.");
 const min=new THREE.Vector3(box[0],box[1],box[2]),max=new THREE.Vector3(box[3],box[4],box[5]);
 const size=max.clone().sub(min),center=min.clone().add(max).multiplyScalar(.5);
 if(size.x<=0||size.y<=0||size.z<=0)throw new Error("Male skin pelvic reference bounds are empty.");
 const bridgeGeometry=new THREE.SphereGeometry(1,64,40);
 // The source asset's hidden genital region leaves an opening in the front
 // surface. Use a very shallow, smoothly edged continuity surface rather than
 // a raised ellipsoid; front-facing normals prevent a dark oval from appearing
 // solely because the closure has a different lighting direction.
 const bridgeNormals=bridgeGeometry.getAttribute("normal");
 for(let i=0;i<bridgeNormals.count;i++)bridgeNormals.setXYZ(i,0,0,1);
 bridgeNormals.needsUpdate=true;
 const bridge=new THREE.Mesh(bridgeGeometry,skinMaterial);
 bridge.name="Male skin · neutral closed pelvis surface";
 bridge.position.copy(center);bridge.scale.set(size.x*.72,size.y*.72,Math.max(size.z*.015,.002));
 bridge.castShadow=true;bridge.receiveShadow=true;bridge.userData.skinLayer=true;group.add(bridge);
 group.updateMatrixWorld(true);
 const sourceBounds=new THREE.Box3().setFromObject(group);
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),sourceCenter=sourceBounds.getCenter(new THREE.Vector3());
 const targetSize=targetBounds.getSize(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 if(sourceSize.y<=0||targetSize.y<=0)throw new Error("Male skin and skeleton bounds cannot be aligned.");
 const scale=targetSize.y/sourceSize.y;
 group.scale.setScalar(scale);
 group.position.set(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 root.add(group);root.updateMatrixWorld(true);
 return{group,count:meshCount+2,meshCount,sourceTriangles,visibleTriangles,excludedParts:[...sensitive],sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale};
}
