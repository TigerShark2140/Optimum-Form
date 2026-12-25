// Procedural interchangeable hair, eyes and clothing for the 3D model workspaces.
const EYE_COLOURS={
 blue:0x3f78b8,"ice-blue":0x8fc5e8,green:0x4b986e,hazel:0x98734b,amber:0xc28a37,brown:0x68452f,"dark-brown":0x35251d,grey:0x87939b
};
const HAIR_COLOUR=0x39271f;
const CLOTHING_COLOURS={
 "boxer-briefs":0x202b3a,"athletic-shorts":0x31445a,"compression-shorts":0x202c3c,
 "training-tank":0x385a78,"t-shirt":0x657c91,hoodie:0x293b50,tracksuit:0x263b52
};
const sphere=(THREE,material)=>new THREE.Mesh(new THREE.SphereGeometry(1,28,20),material);
function disposeChildren(group){
 while(group.children.length){
  const child=group.children.pop();child.parent=null;
  child.traverse?.(object=>{if(object.geometry)object.geometry.dispose();if(object.material){for(const material of Array.isArray(object.material)?object.material:[object.material])material?.dispose?.();}});
 }
}
function collectBounds(THREE,root,pattern){
 const box=new THREE.Box3();root.updateMatrixWorld(true);
 root.traverse(object=>{if(object.isMesh&&pattern.test(object.name))box.expandByObject(object);});
 return box;
}
function localPoint(parent,worldPoint){
 parent.updateWorldMatrix(true,false);
 return parent.worldToLocal(worldPoint.clone());
}
function makeTube(THREE,parent,center,size,material,topScale=1,bottomScale=.94){
 const geometry=new THREE.CylinderGeometry(topScale,bottomScale,1,40,1,true);
 const mesh=new THREE.Mesh(geometry,material);
 mesh.scale.set(size.x*.5,size.y*.5,size.z*.5);
 mesh.position.copy(localPoint(parent,center));
 mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function makeLatheGarment(THREE,parent,center,size,material,profile){
 const points=profile.map(([radius,y])=>new THREE.Vector2(radius,y));
 const geometry=new THREE.LatheGeometry(points,48);geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,material);
 mesh.scale.set(size.x*.5,size.y*.5,size.z*.5);
 mesh.position.copy(localPoint(parent,center));mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function headBasis(THREE,group){
 const parent=group.parent||group;parent.updateWorldMatrix(true,false);
 const q=parent.getWorldQuaternion(new THREE.Quaternion());
 return{right:new THREE.Vector3(1,0,0).applyQuaternion(q),up:new THREE.Vector3(0,1,0).applyQuaternion(q),forward:new THREE.Vector3(0,0,1).applyQuaternion(q)};
}
function headWorldPoint(THREE,group,center,basis,x,y,z){
 return center.clone().addScaledVector(basis.right,x).addScaledVector(basis.up,y).addScaledVector(basis.forward,z);
}
function makeHair(THREE,group,headCenter,headSize,style){
 const material=new THREE.MeshStandardMaterial({color:HAIR_COLOUR,roughness:.88,metalness:0}),basis=headBasis(THREE,group);
 const add=(x,y,z,sx,sy,sz)=>{
  const mesh=sphere(THREE,material);mesh.position.copy(localPoint(group,headWorldPoint(THREE,group,headCenter,basis,x,y,z)));mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
 };
 const w=headSize.x,d=headSize.z,h=headSize.y,capY=h*.34;
 const cap=add(0,capY,0,w*.55,h*.24,d*.56);
 if(style==="none"){disposeChildren(group);material.dispose();return;}
 if(style==="close-crop"){cap.scale.y=h*.16;return;}
 if(style==="crew-cut"){cap.scale.set(w*.55,h*.20,d*.56);return;}
 if(style==="side-part"){
  add(-w*.12,capY+h*.08,-d*.04,w*.34,h*.14,d*.36);
  add(w*.28,capY+h*.015,-d*.02,w*.19,h*.09,d*.35);
 }else if(style==="swept-back"){
  add(0,capY+h*.05,-d*.24,w*.48,h*.16,d*.42);
  add(0,capY-h*.06,-d*.42,w*.42,h*.18,d*.28);
 }else if(style==="textured-quiff"){
  add(0,capY+h*.18,d*.12,w*.34,h*.22,d*.34);
  add(-w*.16,capY+h*.08,d*.03,w*.19,h*.13,d*.24);
 }else if(style==="curly-crop"||style==="medium-waves"){
  const count=style==="curly-crop"?24:16;
  for(let i=0;i<count;i++){
   const angle=i/count*Math.PI*2,r=w*(style==="curly-crop"?.34:.43);
   const y=capY+h*(style==="curly-crop"?.18:.10)+(i%3)*h*.012;
   add(Math.cos(angle)*r,y,Math.sin(angle)*d*.36,w*.095,h*(style==="curly-crop"?.085:.12),d*.095);
  }
  if(style==="medium-waves"){
   add(-w*.48,-h*.02,-d*.02,w*.16,h*.58,d*.20);
   add(w*.48,-h*.02,-d*.02,w*.16,h*.58,d*.20);
  }
 }else if(style==="long-straight"){
  add(-w*.48,-h*.42,d*.06,w*.18,h*1.05,d*.20);
  add(w*.48,-h*.42,d*.06,w*.18,h*1.05,d*.20);
  add(-w*.40,-h*.48,-d*.26,w*.16,h*1.10,d*.18);
  add(w*.40,-h*.48,-d*.26,w*.16,h*1.10,d*.18);
  add(0,-h*.38,-d*.43,w*.42,h*.90,d*.16);
 }else if(style==="ponytail"){
  add(0,capY-h*.05,-d*.38,w*.42,h*.28,d*.25);
  add(0,-h*.12,-d*.58,w*.16,h*.70,d*.15);
 }else if(style==="top-bun"){
  add(0,capY+h*.30,-d*.12,w*.22,h*.22,d*.22);
 }
}
function makeEyes(THREE,group,headCenter,headSize,colour){
 const white=new THREE.MeshPhysicalMaterial({color:0xf1eee8,roughness:.28,clearcoat:.25});
 const iris=new THREE.MeshPhysicalMaterial({color:EYE_COLOURS[colour]??EYE_COLOURS.blue,roughness:.32,metalness:.02});
 const pupil=new THREE.MeshPhysicalMaterial({color:0x10141b,roughness:.2}),basis=headBasis(THREE,group);
 const radius=headSize.x*.078,eyeY=-headSize.y*.16,eyeZ=headSize.z*.42;
 const place=(mesh,x,y,z)=>mesh.position.copy(localPoint(group,headWorldPoint(THREE,group,headCenter,basis,x,y,z)));
 for(const side of [-1,1]){
  const x=side*headSize.x*.205;
  const eye=sphere(THREE,white);place(eye,x,eyeY,eyeZ);eye.scale.set(radius*1.28,radius*.86,radius*.82);eye.castShadow=true;group.add(eye);
  const irisMesh=sphere(THREE,iris);place(irisMesh,x,eyeY,eyeZ+radius*.66);irisMesh.scale.set(radius*.52,radius*.52,radius*.22);group.add(irisMesh);
  const pupilMesh=sphere(THREE,pupil);place(pupilMesh,x,eyeY,eyeZ+radius*.82);pupilMesh.scale.set(radius*.23,radius*.23,radius*.11);group.add(pupilMesh);
 }
}
function appendSkinnedClothingRegion(THREE,root,sourceMesh,skeleton,clothingRoot,material,name,filter,bonePredicate=null){
 const geometry=sourceMesh?.geometry,p=geometry?.getAttribute("position"),n=geometry?.getAttribute("normal"),uv=geometry?.getAttribute("uv"),skinIndex=geometry?.getAttribute("skinIndex"),skinWeight=geometry?.getAttribute("skinWeight");
 if(!p||!skinIndex||!skinWeight)return null;
 root.updateMatrixWorld(true);sourceMesh.updateWorldMatrix(true,false);
 const rootInverse=root.matrixWorld.clone().invert(),transform=rootInverse.multiply(sourceMesh.matrixWorld.clone()),normalMatrix=new THREE.Matrix3().getNormalMatrix(transform);
 const sourceIndex=geometry.index,triangleCount=sourceIndex?sourceIndex.count/3:p.count/3;
 const positions=[],normals=[],uvs=[],indices=[],weights=[];
 for(let triangle=0;triangle<triangleCount;triangle++){
  const ids=sourceIndex?[sourceIndex.getX(triangle*3),sourceIndex.getX(triangle*3+1),sourceIndex.getX(triangle*3+2)]:[triangle*3,triangle*3+1,triangle*3+2];
  const worldPoints=ids.map(index=>new THREE.Vector3(p.getX(index),p.getY(index),p.getZ(index)).applyMatrix4(sourceMesh.matrixWorld));
  if(bonePredicate){
   const lowerBodyTriangle=ids.every(index=>{
    let allowed=0,total=0;
    for(let slot=0;slot<4;slot++){
     const boneIndex=Math.round(slot===0?skinIndex.getX(index):slot===1?skinIndex.getY(index):slot===2?skinIndex.getZ(index):skinIndex.getW(index));
     const weight=slot===0?skinWeight.getX(index):slot===1?skinWeight.getY(index):slot===2?skinWeight.getZ(index):skinWeight.getW(index);
     if(weight<=.001)continue;
     total+=weight;
     if(bonePredicate(skeleton?.bones?.[boneIndex],boneIndex))allowed+=weight;
    }
    return total>0&&allowed/total>=.82;
   });
   if(!lowerBodyTriangle)continue;
  }
  const centroid=worldPoints[0].clone().add(worldPoints[1]).add(worldPoints[2]).multiplyScalar(1/3);
  if(filter&&!filter(centroid,worldPoints))continue;
  for(const index of ids){
   const point=new THREE.Vector3(p.getX(index),p.getY(index),p.getZ(index)).applyMatrix4(transform);
   const normal=n?new THREE.Vector3(n.getX(index),n.getY(index),n.getZ(index)).applyMatrix3(normalMatrix).normalize():new THREE.Vector3(0,1,0);
   point.addScaledVector(normal,.009);
   positions.push(point.x,point.y,point.z);normals.push(normal.x,normal.y,normal.z);
   uvs.push(uv?uv.getX(index):0,uv?uv.getY(index):0);
   for(let slot=0;slot<4;slot++){
    const component=slot===0?skinIndex.getX(index):slot===1?skinIndex.getY(index):slot===2?skinIndex.getZ(index):skinIndex.getW(index);
    const weight=slot===0?skinWeight.getX(index):slot===1?skinWeight.getY(index):slot===2?skinWeight.getZ(index):skinWeight.getW(index);
    indices.push(Math.round(component));weights.push(weight);
   }
  }
 }
 if(!positions.length)return null;
 const garmentGeometry=new THREE.BufferGeometry();
 garmentGeometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 garmentGeometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
 garmentGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
 garmentGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(indices,4));
 garmentGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(weights,4));
 garmentGeometry.computeBoundingBox();garmentGeometry.computeBoundingSphere();
 const garment=new THREE.SkinnedMesh(garmentGeometry,material);
 garment.name=name;garment.castShadow=true;garment.receiveShadow=true;garment.frustumCulled=false;
 garment.userData.appearanceLayer=true;garment.userData.skinnedGarment=true;garment.userData.garmentPart=true;garment.userData.surfaceClearanceMeters=.009;garment.userData.triangleCount=positions.length/9;
 clothingRoot.add(garment);root.updateMatrixWorld(true);garment.bind(skeleton);
 return garment;
}
function makePrimitiveClothing(THREE,root,torsoBounds,pelvisBounds,style,sex,clothingRoot,fabric,skeleton){
 if(!["training-tank","t-shirt","hoodie","tracksuit"].includes(style))return;
 const size=torsoBounds.getSize(new THREE.Vector3()),center=torsoBounds.getCenter(new THREE.Vector3());
 const shirtTop=torsoBounds.max.y,shirtBottom=pelvisBounds.isEmpty()?torsoBounds.min.y:pelvisBounds.min.y+.02;
 const height=Math.max(shirtTop-shirtBottom,.42),shirtCenter=center.clone();shirtCenter.y=(shirtTop+shirtBottom)*.5;
 const width=Math.max(size.x*1.65,.34),depth=Math.max(size.z*1.65,.24),radius=width*.5;
 const spineIndex=skeleton?.bones?.findIndex(bone=>/spine/i.test(bone.name))??-1,pelvisIndex=skeleton?.bones?.findIndex(bone=>/root|pelvis/i.test(bone.name))??-1;
 const profile=[[.78,-.50],[.84,-.32],[.82,-.10],[.90,.08],[1.00,.28],[.92,.42],[.38,.50]];
 const bodyGeometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32),bodyPositions=bodyGeometry.getAttribute("position"),bodyIndices=[],bodyWeights=[];
 const leftHipIndex=skeleton?.bones?.findIndex(bone=>/l hips/i.test(bone.name))??-1,rightHipIndex=skeleton?.bones?.findIndex(bone=>/r hips/i.test(bone.name))??-1;
 for(let i=0;i<bodyPositions.count;i++){
  const t=THREE.MathUtils.clamp(bodyPositions.getY(i)+.5,0,1),spineWeight=THREE.MathUtils.smoothstep(t,.24,.76),hipWeight=1-spineWeight,leftShare=THREE.MathUtils.clamp(.5+bodyPositions.getX(i)*.35,.2,.8);
  bodyIndices.push(Math.max(0,spineIndex),Math.max(0,leftHipIndex>=0?leftHipIndex:pelvisIndex),Math.max(0,rightHipIndex>=0?rightHipIndex:pelvisIndex),0);
  bodyWeights.push(spineWeight,hipWeight*leftShare,hipWeight*(1-leftShare),0);
 }
 bodyGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(bodyIndices,4));bodyGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(bodyWeights,4));
 const body=new THREE.SkinnedMesh(bodyGeometry,fabric);body.scale.set(width*.5,height,depth*.5);body.position.copy(localPoint(root,shirtCenter));body.castShadow=true;body.receiveShadow=true;body.frustumCulled=false;clothingRoot.add(body);
 if(skeleton){root.updateMatrixWorld(true);body.bind(skeleton);}
 if(["t-shirt","hoodie","tracksuit"].includes(style)){
  const sexName=sex==="female"?"Female":"Male";
  for(const side of ["l","r"]){
   const arm=root.getObjectByName("humerus_"+side),shoulder=root.getObjectByName(sexName+" "+side+" glenohumeral socket"),elbow=root.getObjectByName(sexName+" "+side+" elbow");
   if(!arm||!shoulder||!elbow)continue;
   const armBox=new THREE.Box3().setFromObject(arm),armSize=armBox.getSize(new THREE.Vector3()),a=shoulder.getWorldPosition(new THREE.Vector3()),b=elbow.getWorldPosition(new THREE.Vector3()),axis=b.clone().sub(a),components=[Math.abs(axis.x),Math.abs(axis.y),Math.abs(axis.z)],dims=[armSize.x,armSize.y,armSize.z],axisIndex=components.indexOf(Math.max(...components)),perp=dims.filter((_,i)=>i!==axisIndex),armLength=Math.max(axis.length(),dims[axisIndex]),armWidth=Math.max(...perp),sleeveRadius=Math.max(armWidth*.72,.022),sleeveLength=armLength*.55;
   const localAxis=root.worldToLocal(b.clone()).sub(root.worldToLocal(a.clone())).normalize(),sleeveCenter=a.clone().addScaledVector(axis,.30);
   const sleeveGeometry=new THREE.CapsuleGeometry(sleeveRadius,Math.max(.01,sleeveLength-2*sleeveRadius),4,16),sleevePositions=sleeveGeometry.getAttribute("position"),shoulderIndex=skeleton?.bones?.findIndex(bone=>new RegExp(side+" shoulders","i").test(bone.name))??-1,elbowIndex=skeleton?.bones?.findIndex(bone=>new RegExp(side+" elbows","i").test(bone.name))??-1,sleeveIndices=[],sleeveWeights=[];
   for(let i=0;i<sleevePositions.count;i++){
    const t=THREE.MathUtils.clamp(.30+sleevePositions.getY(i)/(armLength||1),0,1),elbowWeight=THREE.MathUtils.smoothstep(t,.12,.72);
    sleeveIndices.push(Math.max(0,shoulderIndex),Math.max(0,elbowIndex),0,0);sleeveWeights.push(1-elbowWeight,elbowWeight,0,0);
   }
   sleeveGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(sleeveIndices,4));sleeveGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(sleeveWeights,4));
   const sleeve=new THREE.SkinnedMesh(sleeveGeometry,fabric);sleeve.position.copy(root.worldToLocal(sleeveCenter));sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),localAxis);sleeve.castShadow=true;sleeve.receiveShadow=true;sleeve.frustumCulled=false;clothingRoot.add(sleeve);
   if(skeleton){root.updateMatrixWorld(true);sleeve.bind(skeleton);}
  }
 }
 if(style==="hoodie"){
  const hood=sphere(THREE,fabric);hood.position.copy(localPoint(root,new THREE.Vector3(center.x,torsoBounds.max.y+.025,torsoBounds.min.z-depth*.12)));hood.scale.set(width*.22,height*.15,depth*.22);clothingRoot.add(hood);
 }
}
function makeClothing(THREE,root,torsoBounds,pelvisBounds,style,sex,clothingRoot,skeleton){
 if(style==="none")return;
 const fabric=new THREE.MeshStandardMaterial({color:CLOTHING_COLOURS[style]??0x34485d,roughness:.88,metalness:0,side:THREE.DoubleSide});
 const top=["training-tank","t-shirt","hoodie","tracksuit"].includes(style);
 const sleeves=["t-shirt","hoodie","tracksuit"].includes(style);
 const bottom=["boxer-briefs","athletic-shorts","compression-shorts","long-pants","tracksuit"].includes(style);
 const skinSections=root.userData.maleSkinSections||root.userData.femaleSkinSections||{};
 const torsoSection=skinSections.body||skinSections["torso-head"];
 const configuredBodyMeshes=(torsoSection?.children||[]).filter(object=>object.isSkinnedMesh);
 const nativeBodyMeshes=[];
 root.traverse(object=>{if(object.isSkinnedMesh&&object.userData?.posingBody)nativeBodyMeshes.push(object);});
 // Female base skin is supplied by its native rigged GLB rather than the
 // retired procedural skin sections. Build garments from that exact surface
 // and bind them to the same skeleton so the fabric follows the body weights.
 // Always cut garments from the exact visible posing body when it is available.
 // The older male continuous shell is retained for editing/compatibility but
 // is not the rendered base GLB surface; using it can visibly displace shirts.
 const bodyMeshes=nativeBodyMeshes.length?nativeBodyMeshes:configuredBodyMeshes;
 const garmentSkeleton=bodyMeshes[0]?.skeleton||skeleton;
 if(bodyMeshes.length&&garmentSkeleton&&top){
  const center=torsoBounds.getCenter(new THREE.Vector3()),size=torsoBounds.getSize(new THREE.Vector3());
  const shirtBottom=pelvisBounds.isEmpty()?torsoBounds.min.y:pelvisBounds.min.y+.02,shirtTop=torsoBounds.max.y+.025;
  // The visible native torso mesh can extend slightly beyond the rib/sternum
  // bounds at the collar and upper pectorals. Use a deliberately generous
  // coverage envelope so the garment does not leave triangular skin windows
  // across the upper chest; the garment remains a copy of the same skinned
  // surface and therefore keeps the source rig and silhouette.
  const halfX=Math.max(size.x*1.12,.18),halfZ=Math.max(size.z*1.24,.14);
  for(const mesh of bodyMeshes)appendSkinnedClothingRegion(THREE,root,mesh,garmentSkeleton,clothingRoot,fabric,sex+" fitted torso garment",point=>point.y>=shirtBottom-.015&&point.y<=shirtTop&&Math.abs(point.x-center.x)<=halfX&&Math.abs(point.z-center.z)<=halfZ);
  for(const patch of (skinSections["shoulder-web"]?.children||[]).filter(object=>object.isSkinnedMesh))appendSkinnedClothingRegion(THREE,root,patch,garmentSkeleton,clothingRoot,fabric,sex+" shoulder garment bridge",()=>true);
  if(sleeves){
   const sexName=sex==="female"?"Female":"Male";
   for(const side of ["l","r"]){
    const shoulder=root.getObjectByName(sexName+" "+side+" glenohumeral socket"),elbow=root.getObjectByName(sexName+" "+side+" elbow"),arm=root.getObjectByName("humerus_"+side);
    if(!shoulder||!elbow||!arm)continue;
    const a=shoulder.getWorldPosition(new THREE.Vector3()),b=elbow.getWorldPosition(new THREE.Vector3()),axis=b.clone().sub(a),lengthSq=axis.lengthSq();
    const armBox=new THREE.Box3().setFromObject(arm),armSize=armBox.getSize(new THREE.Vector3()),components=[Math.abs(axis.x),Math.abs(axis.y),Math.abs(axis.z)],dims=[armSize.x,armSize.y,armSize.z],axisIndex=components.indexOf(Math.max(...components)),perp=dims.filter((_,i)=>i!==axisIndex),radius=Math.max(Math.max(...perp)*.85,.025);
    const armSectionMeshes=(skinSections["upper-arm-"+side]?.children||[]).filter(object=>object.isSkinnedMesh);
    if(armSectionMeshes.length){for(const sourceMesh of armSectionMeshes)appendSkinnedClothingRegion(THREE,root,sourceMesh,garmentSkeleton,clothingRoot,fabric,sex+" "+side+" skinned sleeve",()=>true);}
    else for(const sourceMesh of bodyMeshes)appendSkinnedClothingRegion(THREE,root,sourceMesh,garmentSkeleton,clothingRoot,fabric,sex+" "+side+" skinned sleeve",point=>{
     const t=point.clone().sub(a).dot(axis)/(lengthSq||1),closest=a.clone().addScaledVector(axis,t);
     return t>=-.05&&t<=1.05&&point.distanceTo(closest)<=radius;
    });
   }
  }
 }else{
  makePrimitiveClothing(THREE,root,torsoBounds,pelvisBounds,style,sex,clothingRoot,fabric,skeleton);
 }
 // Some female skin rigs expose skinned helper meshes whose triangles do not
 // overlap the fitted torso mask. If that produces an empty garment, fall back
 // to the articulated primitive garment rather than silently showing nothing.
 if(top&&bodyMeshes.length&&garmentSkeleton){
  let fittedTriangles=0;clothingRoot.traverse(object=>{fittedTriangles+=object.userData.triangleCount||0;});
  if(fittedTriangles===0){clothingRoot.clear();makePrimitiveClothing(THREE,root,torsoBounds,pelvisBounds,style,sex,clothingRoot,fabric,garmentSkeleton);}
 }
 if(bottom&&bodyMeshes.length&&garmentSkeleton){
  const box=pelvisBounds.isEmpty()?torsoBounds:pelvisBounds,ps=box.getSize(new THREE.Vector3());
  // Extend the pelvis mask through the front crotch seam so shorts and pants
  // close the exposed skin gap without relying on a world-height slab.
  const pelvisRegion=box.clone().expandByScalar(Math.max(.055,ps.x*.28));
  // Extend the front crotch coverage slightly downward while keeping every
  // garment triangle constrained to the pelvis/leg envelopes.
  pelvisRegion.min.y-=Math.max(.035,ps.y*.16);
  const legRegions=[];
  for(const side of ["l","r"]){
   const thigh=root.getObjectByName("femur_"+side),lower=root.getObjectByName("lower_leg_"+side),foot=root.getObjectByName("foot_"+side);
   if(thigh){
    const thighBox=new THREE.Box3().setFromObject(thigh),thighSize=thighBox.getSize(new THREE.Vector3());
    if(style!=="long-pants")thighBox.min.y=thighBox.max.y-thighSize.y*.58;
    thighBox.expandByScalar(Math.max(.018,ps.x*.12));legRegions.push(thighBox);
   }
   if(style==="long-pants"){
    if(lower)legRegions.push(new THREE.Box3().setFromObject(lower).expandByScalar(Math.max(.018,ps.x*.10)));
    if(foot)legRegions.push(new THREE.Box3().setFromObject(foot).expandByScalar(Math.max(.012,ps.x*.06)));
   }
  }
  // Build bottoms only from pelvis/thigh/lower-leg triangles. A vertical slab
  // alone also catches forearms when the model is posed, so each triangle must
  // lie inside an anatomical lower-body region.
  const garmentLabel=style==="long-pants"?sex+" articulated long pants":sex+" lower-body garment";
  const lowerBodyBone=/(?:skin rig · (?:root|spine|l hips|r hips|l knees|r knees|l ankles|r ankles)|^(?:root|pelvis|spine\d*|upperleg\d*\.[lr]|lowerleg\d*\.[lr]|foot\.[lr]|toe.*)$)/i;
  for(const mesh of bodyMeshes)appendSkinnedClothingRegion(THREE,root,mesh,garmentSkeleton,clothingRoot,fabric,garmentLabel,(_centroid,points)=>points.every(point=>pelvisRegion.containsPoint(point)||legRegions.some(region=>region.containsPoint(point))),bone=>lowerBodyBone.test(bone?.name||""));
 }else if(bottom){
  const box=pelvisBounds.isEmpty()?torsoBounds:pelvisBounds,pc=box.getCenter(new THREE.Vector3()),ps=box.getSize(new THREE.Vector3());
  const waistY=box.max.y-.025,legHeight=Math.max(.13,ps.y*.62),legRadius=Math.max(.055,ps.x*.22);
  const waist=new THREE.Mesh(new THREE.CylinderGeometry(Math.max(.075,ps.x*.48),Math.max(.08,ps.x*.50),Math.max(.055,ps.y*.34),40,1,true),fabric);
  waist.name=sex+" shorts waistband";waist.position.copy(localPoint(root,new THREE.Vector3(pc.x,waistY,pc.z)));waist.castShadow=true;waist.receiveShadow=true;clothingRoot.add(waist);
  for(const side of [-1,1]){
   const leg=new THREE.Mesh(new THREE.CylinderGeometry(legRadius*.92,legRadius,legHeight,32,1,true),fabric);
   leg.name=sex+" shorts leg "+(side<0?"left":"right");
   leg.position.copy(localPoint(root,new THREE.Vector3(pc.x+side*ps.x*.24,waistY-legHeight*.52,pc.z)));
   leg.castShadow=true;leg.receiveShadow=true;clothingRoot.add(leg);
  }
 }
}
function createAppearanceSkeleton(THREE,root,sex){
 const kind=sex==="female"?"Female":"Male",bones=[];
 const definitions=[["root",root],["spine",root.getObjectByName(kind+" spine")],["neck",root.getObjectByName(kind+" neck")]];
 for(const side of ["l","r"]){
  definitions.push([side+" shoulders",root.getObjectByName(kind+" "+side+" glenohumeral socket")],[side+" elbows",root.getObjectByName(kind+" "+side+" elbow")],[side+" wrists",root.getObjectByName(kind+" "+side+" wrist")],[side+" hips",root.getObjectByName(kind+" "+side+" hip")],[side+" knees",root.getObjectByName(kind+" "+side+" knee")],[side+" ankles",root.getObjectByName(kind+" "+side+" ankle")]);
 }
 for(const [name,pivot] of definitions){
  if(!pivot)continue;
  const bone=new THREE.Bone();bone.name=kind+" skin rig · "+name;bone.position.set(0,0,0);bone.quaternion.identity();bone.scale.set(1,1,1);pivot.add(bone);bones.push(bone);
 }
 root.updateMatrixWorld(true);
 const result=new THREE.Skeleton(bones);result.calculateInverses();result.update();
 return result;
}
export function createAppearanceSet(THREE,root,sex,skeleton){
 const appearanceSkeleton=skeleton||root.userData.skinSkeleton||root.userData.appearanceSkeleton||createAppearanceSkeleton(THREE,root,sex);
 root.userData.appearanceSkeleton=appearanceSkeleton;
 const head=root.getObjectByName("skull"),neck=root.getObjectByName(sex==="female"?"Female neck":"Male neck");
 const spine=root.getObjectByName(sex==="female"?"Female spine":"Male spine")||root;
 if(!head||!neck)return{ready:false,apply:()=>{},setVisible:()=>{}};
 const headBounds=new THREE.Box3().setFromObject(head),headSize=headBounds.getSize(new THREE.Vector3()),headCenter=headBounds.getCenter(new THREE.Vector3()),headPivot=appearanceSkeleton?.bones?.find(bone=>/head/i.test(bone.name))||neck;
 const hairRoot=new THREE.Group();hairRoot.name=sex+" appearance · hair";hairRoot.position.copy(localPoint(headPivot,headCenter));headPivot.add(hairRoot);
 const eyeRoot=new THREE.Group();eyeRoot.name=sex+" appearance · eyes";eyeRoot.position.copy(localPoint(headPivot,headCenter));headPivot.add(eyeRoot);
 const clothingRoot=new THREE.Group();clothingRoot.name=sex+" appearance · clothing";clothingRoot.userData.sleeveRoots=[];root.add(clothingRoot);
 const torsoBounds=collectBounds(THREE,root,/^(ribs_|sternum|spine_thoracic|spine_lumbar)/i);
 const pelvisBounds=collectBounds(THREE,root,/^pelvis$/i);
 const state={hair:"none",eyes:null,clothing:[],clothingColor:"#31445a"};
 let appearanceVisible=false,clothingLayerVisible=false;
 function syncClothingVisibility(){clothingRoot.visible=appearanceVisible&&clothingLayerVisible&&state.clothing.length>0;for(const sleeveRoot of clothingRoot.userData.sleeveRoots||[])sleeveRoot.visible=clothingRoot.visible;}
 function apply(next={}){
  if(next.hair!==undefined&&next.hair!==state.hair){state.hair=next.hair;disposeChildren(hairRoot);if(state.hair!=="none")makeHair(THREE,hairRoot,headCenter,headSize,state.hair);}
  if(next.eyes!==undefined&&next.eyes!==state.eyes){state.eyes=next.eyes;disposeChildren(eyeRoot);if(state.eyes!=="none")makeEyes(THREE,eyeRoot,headCenter,headSize,state.eyes);}
  if(next.clothingColor!==undefined)state.clothingColor=next.clothingColor;
  if(next.clothing!==undefined){
   const selected=[...new Set((Array.isArray(next.clothing)?next.clothing:[next.clothing]).filter(value=>value&&value!=="none"))];
   if(JSON.stringify(selected)!==JSON.stringify(state.clothing)){
    state.clothing=selected;disposeChildren(clothingRoot);
    for(const style of selected){
     const itemRoot=new THREE.Group();itemRoot.name=sex+" clothing · "+style;itemRoot.userData.clothingStyle=style;clothingRoot.add(itemRoot);
     makeClothing(THREE,root,torsoBounds,pelvisBounds,style,sex,itemRoot,appearanceSkeleton);
     itemRoot.traverse(object=>{if(object.isMesh&&object.material){for(const material of Array.isArray(object.material)?object.material:[object.material])material.color?.set(state.clothingColor);}});
    }
   }
  }
  if(next.clothingColor!==undefined){
   clothingRoot.traverse(object=>{if(object.isMesh&&object.material){for(const material of Array.isArray(object.material)?object.material:[object.material])material.color?.set(state.clothingColor);}});
  }
  syncClothingVisibility();
  return{...state,clothing:[...state.clothing]};
 }
 function setVisible(visible){appearanceVisible=!!visible;hairRoot.visible=eyeRoot.visible=appearanceVisible;syncClothingVisibility();}
 function setClothingVisible(visible){clothingLayerVisible=!!visible;syncClothingVisibility();}
 // Eyes remain absent until a colour is explicitly selected.
 const boundsInfo=box=>({min:box.min.toArray(),max:box.max.toArray(),size:box.getSize(new THREE.Vector3()).toArray()});
 return{ready:true,apply,setVisible,setClothingVisible,state:()=>({...state,clothing:[...state.clothing]}),roots:{hair:hairRoot,eyes:eyeRoot,clothing:clothingRoot,debug:{torsoBounds:boundsInfo(torsoBounds),pelvisBounds:boundsInfo(pelvisBounds),headSize:headSize.toArray(),headPivotName:headPivot.name,get clothingSkinnedMeshes(){let count=0;clothingRoot.traverse(object=>{if(object.isSkinnedMesh)count++;});return count;},get clothingTriangles(){let count=0;clothingRoot.traverse(object=>{count+=object.userData.triangleCount??(object.isMesh?(object.geometry.index?.count||object.geometry.getAttribute("position")?.count||0)/3:0);});return count;},get clothingBoneUsage(){const used=new Set();clothingRoot.traverse(object=>{if(!object.isSkinnedMesh||!object.skeleton)return;const indices=object.geometry.getAttribute("skinIndex"),weights=object.geometry.getAttribute("skinWeight");if(!indices||!weights)return;for(let vertex=0;vertex<indices.count;vertex++)for(let slot=0;slot<4;slot++)if(weights.getComponent(vertex,slot)>.05){const bone=object.skeleton.bones[indices.getComponent(vertex,slot)];if(bone?.name)used.add(bone.name);}});return[...used].sort();},get clothingParts(){const parts=[];clothingRoot.traverse(object=>{if(object.userData?.garmentPart)parts.push({name:object.name,skinned:object.isSkinnedMesh===true,clearanceMeters:object.userData.surfaceClearanceMeters,triangles:object.userData.triangleCount||0});});return parts;}}}};
}
