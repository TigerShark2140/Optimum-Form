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
 const group=new THREE.Group();group.name="Male replaceable continuous skin surface";group.visible=true;
 let sourceTriangles=0,visibleTriangles=0,meshCount=0;\n const excludedPartCounts={};\n const readPartIndex=(attribute,index)=>{const raw=attribute.array[index*attribute.itemSize];return attribute.normalized&&!(attribute.array instanceof Float32Array)&&!(attribute.array instanceof Float64Array)?raw:Math.round(attribute.getX(index));};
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
   if(sensitive.has(String(parts[partIndex]).split("~")[0])){\n    const excludedId=String(parts[partIndex]).split("~")[0];excludedPartCounts[excludedId]=(excludedPartCounts[excludedId]||0)+1;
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
 const bridgeIndex=parts.findIndex(id=>String(id).split("~")[0]==="FMA322817");
 if(bridgeIndex<0)throw new Error("Male skin asset has no external pelvic reference for the neutral closure.");
 // Rebuild only the boundary left by the excluded sensitive surface. This avoids
 // a generic oval overlay and follows the actual opening in the surrounding skin.
 const boundaryEdges=[...excludedEdges.values()].filter(edge=>edge.count===1);
 const adjacency=new Map(),pointsByKey=new Map();
 for(const edge of boundaryEdges){
  const a=pointKey(edge.a),b=pointKey(edge.b);
  if(!adjacency.has(a))adjacency.set(a,[]);if(!adjacency.has(b))adjacency.set(b,[]);
  adjacency.get(a).push(b);adjacency.get(b).push(a);pointsByKey.set(a,edge.a);pointsByKey.set(b,edge.b);
 }
 const unused=new Set(adjacency.keys()),loops=[];
 while(unused.size){
  const first=unused.values().next().value,loop=[first];unused.delete(first);
  let previous=null,current=first,guard=0;
  while(guard++<boundaryEdges.length+4){
   const next=(adjacency.get(current)||[]).find(key=>key!==previous&&(key===first||unused.has(key)));
   if(!next)break;
   if(next===first)break;
   loop.push(next);unused.delete(next);previous=current;current=next;
  }
  if(loop.length>=8&&(adjacency.get(current)||[]).includes(first))loops.push(loop);
 }
 loops.sort((a,b)=>b.length-a.length);
 const outline=loops[0];
 let patchAdded=false;
 if(outline){
 const boundary=outline.map(key=>new THREE.Vector3(...pointsByKey.get(key)));
 const center=boundary.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(1/boundary.length);
 const bounds=new THREE.Box3().setFromPoints(boundary),extent=bounds.getSize(new THREE.Vector3());
 const depthAxis=extent.x<=extent.y&&extent.x<=extent.z?0:extent.y<=extent.z?1:2;
 const bulge=Math.max(Math.min(extent.x,extent.y,extent.z)*.12,.003);
 const inner=boundary.map(p=>p.clone().lerp(center,.38));
 const positionValues=[];
 for(const p of boundary)positionValues.push(p.x,p.y,p.z);
 for(const p of inner){p.setComponent(depthAxis,p.getComponent(depthAxis)+bulge);positionValues.push(p.x,p.y,p.z);}
 const centerPoint=center.clone();centerPoint.setComponent(depthAxis,centerPoint.getComponent(depthAxis)+bulge*1.35);
 const centerIndex=boundary.length*2;positionValues.push(centerPoint.x,centerPoint.y,centerPoint.z);
 const indices=[],n=boundary.length;
 for(let i=0;i<n;i++){const next=(i+1)%n;indices.push(i,next,n+next,i,n+next,n+i);indices.push(n+i,n+next,centerIndex);}
 const patchGeometry=new THREE.BufferGeometry();
 patchGeometry.setAttribute("position",new THREE.Float32BufferAttribute(positionValues,3));patchGeometry.setIndex(indices);patchGeometry.computeVertexNormals();patchGeometry.computeBoundingBox();patchGeometry.computeBoundingSphere();
 const patch=new THREE.Mesh(patchGeometry,skinMaterial);
 patch.name="Male skin · neutral closed pelvis surface";patch.castShadow=true;patch.receiveShadow=true;patch.visible=false;patch.userData.skinLayer=true;group.add(patch);patchAdded=true;
 }
 group.updateMatrixWorld(true);
 const sourceBounds=new THREE.Box3().setFromObject(group);
 const sourceSize=sourceBounds.getSize(new THREE.Vector3()),sourceCenter=sourceBounds.getCenter(new THREE.Vector3());
 const targetSize=targetBounds.getSize(new THREE.Vector3()),targetCenter=targetBounds.getCenter(new THREE.Vector3());
 if(sourceSize.y<=0||targetSize.y<=0)throw new Error("Male skin and skeleton bounds cannot be aligned.");
 const scale=targetSize.y/sourceSize.y;
 group.scale.setScalar(scale);
 group.position.set(targetCenter.x-sourceCenter.x*scale,targetBounds.min.y-sourceBounds.min.y*scale,targetCenter.z-sourceCenter.z*scale);
 root.add(group);root.updateMatrixWorld(true);
 return{group,count:meshCount+(patchAdded?1:0),meshCount,sourceTriangles,visibleTriangles,excludedParts:[...sensitive],excludedPartCounts,sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},scale};
}
