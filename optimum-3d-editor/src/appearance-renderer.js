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
function boundsOf(root,pattern){
 const box=new root.constructor().isObject3D?null:null;
 const result={};
 root.traverse(object=>{
  if(!object.isMesh||!pattern.test(object.name))return;
  object.updateWorldMatrix(true,false);
  const b=new object.geometry.boundingBox?.constructor?.()||null;
  if(!b)return;
  b.setFromObject?.(object);
 });
 return box;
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
function makeHair(THREE,group,headSize,style){
 const material=new THREE.MeshStandardMaterial({color:HAIR_COLOUR,roughness:.88,metalness:0});
 const add=(x,y,z,sx,sy,sz)=>{
  const mesh=sphere(THREE,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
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
  add(-w*.47,-h*.25,-d*.02,w*.17,h*.72,d*.20);
  add(w*.47,-h*.25,-d*.02,w*.17,h*.72,d*.20);
  add(0,-h*.30,-d*.40,w*.43,h*.70,d*.15);
 }else if(style==="ponytail"){
  add(0,capY-h*.05,-d*.38,w*.42,h*.28,d*.25);
  add(0,-h*.12,-d*.58,w*.16,h*.70,d*.15);
 }else if(style==="top-bun"){
  add(0,capY+h*.30,-d*.12,w*.22,h*.22,d*.22);
 }
}
function makeEyes(THREE,group,headSize,colour){
 const white=new THREE.MeshPhysicalMaterial({color:0xf1eee8,roughness:.28,clearcoat:.25});
 const iris=new THREE.MeshPhysicalMaterial({color:EYE_COLOURS[colour]??EYE_COLOURS.blue,roughness:.32,metalness:.02});
 const pupil=new THREE.MeshPhysicalMaterial({color:0x10141b,roughness:.2});
 const radius=headSize.x*.058,eyeY=headSize.y*.055,eyeZ=headSize.z*.43;
 for(const side of [-1,1]){
  const eye=sphere(THREE,white);eye.position.set(side*headSize.x*.205,eyeY,eyeZ);eye.scale.set(radius*1.25,radius*.82,radius*.72);group.add(eye);
  const irisMesh=sphere(THREE,iris);irisMesh.position.set(side*headSize.x*.205,eyeY,eyeZ+radius*.58);irisMesh.scale.set(radius*.49,radius*.49,radius*.20);group.add(irisMesh);
  const pupilMesh=sphere(THREE,pupil);pupilMesh.position.set(side*headSize.x*.205,eyeY,eyeZ+radius*.73);pupilMesh.scale.set(radius*.22,radius*.22,radius*.10);group.add(pupilMesh);
 }
}
function makeClothing(THREE,root,spine,torsoBounds,pelvisBounds,style){
 if(style==="none")return;
 const size=torsoBounds.getSize(new THREE.Vector3()),center=torsoBounds.getCenter(new THREE.Vector3());
 const fabric=new THREE.MeshStandardMaterial({color:CLOTHING_COLOURS[style]??0x34485d,roughness:.9,metalness:0,side:THREE.DoubleSide});
 const top=["training-tank","t-shirt","hoodie","tracksuit"].includes(style);
 const bottom=["boxer-briefs","athletic-shorts","compression-shorts","tracksuit"].includes(style);
 if(top){
  const height=size.y*.82,shirtCenter=center.clone();shirtCenter.y=center.y-size.y*.04;
  makeTube(THREE,spine,shirtCenter,new THREE.Vector3(size.x*1.08,height,size.z*1.16),fabric,style==="hoodie"?1.02:1,.94);
  if(style==="t-shirt"||style==="hoodie"||style==="tracksuit"){
   for(const side of ["l","r"]){
    const arm=root.getObjectByName("humerus_"+side);if(!arm)continue;
    const box=new THREE.Box3().setFromObject(arm),armSize=box.getSize(new THREE.Vector3()),armCenter=box.getCenter(new THREE.Vector3());
    const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(1,.92,1,24,1,true),fabric);
    sleeve.scale.set(armSize.x*.62,armSize.y*.43,armSize.z*.68);
    sleeve.position.copy(localPoint(spine,armCenter));sleeve.castShadow=true;sleeve.receiveShadow=true;spine.add(sleeve);
   }
  }
  if(style==="hoodie"){
   const hood=sphere(THREE,fabric);hood.position.copy(localPoint(spine,new THREE.Vector3(center.x,torsoBounds.max.y+size.y*.05,torsoBounds.min.z-size.z*.12)));hood.scale.set(size.x*.25,size.y*.17,size.z*.24);spine.add(hood);
  }
 }
 if(bottom){
  const box=pelvisBounds.isEmpty()?torsoBounds:pelvisBounds,ps=box.getSize(new THREE.Vector3()),pc=box.getCenter(new THREE.Vector3());
  const height=style==="tracksuit"?ps.y*.9:Math.max(ps.y*.55,.12);
  const shortsCenter=pc.clone();shortsCenter.y=box.min.y+height*.48;
  const garment=new THREE.Mesh(new THREE.CylinderGeometry(1,.96,1,36,1,true),fabric);
  garment.scale.set(ps.x*.62,height*.5,ps.z*.66);
  garment.position.copy(localPoint(spine,shortsCenter));garment.castShadow=true;garment.receiveShadow=true;spine.add(garment);
 }
}
export function createAppearanceSet(THREE,root,sex){
 const head=root.getObjectByName("skull"),neck=root.getObjectByName(sex==="female"?"Female neck":"Male neck");
 const spine=root.getObjectByName(sex==="female"?"Female spine":"Male spine")||root;
 if(!head||!neck)return{ready:false,apply:()=>{},setVisible:()=>{}};
 const headBounds=new THREE.Box3().setFromObject(head),headSize=headBounds.getSize(new THREE.Vector3()),headCenter=headBounds.getCenter(new THREE.Vector3());
 const hairRoot=new THREE.Group();hairRoot.name=sex+" appearance · hair";hairRoot.position.copy(localPoint(neck,headCenter));neck.add(hairRoot);
 const eyeRoot=new THREE.Group();eyeRoot.name=sex+" appearance · eyes";eyeRoot.position.copy(localPoint(neck,headCenter));neck.add(eyeRoot);
 const clothingRoot=new THREE.Group();clothingRoot.name=sex+" appearance · clothing";spine.add(clothingRoot);
 const torsoBounds=collectBounds(THREE,root,/^(ribs_|sternum|spine_lumbar)/i);
 const pelvisBounds=collectBounds(THREE,root,/^pelvis$/i);
 const state={hair:"none",eyes:"blue",clothing:"none"};
 function apply(next={}){
  if(next.hair!==undefined&&next.hair!==state.hair){state.hair=next.hair;disposeChildren(hairRoot);if(state.hair!=="none")makeHair(THREE,hairRoot,headSize,state.hair);}
  if(next.eyes!==undefined&&next.eyes!==state.eyes){state.eyes=next.eyes;disposeChildren(eyeRoot);makeEyes(THREE,eyeRoot,headSize,state.eyes);}
  if(next.clothing!==undefined&&next.clothing!==state.clothing){state.clothing=next.clothing;disposeChildren(clothingRoot);makeClothing(THREE,root,clothingRoot,torsoBounds,pelvisBounds,state.clothing);}
  return{...state};
 }
 function setVisible(visible){hairRoot.visible=eyeRoot.visible=clothingRoot.visible=!!visible;}
 apply({eyes:"blue"});
 return{ready:true,apply,setVisible,state:()=>({...state}),roots:{hair:hairRoot,eyes:eyeRoot,clothing:clothingRoot}};
}
