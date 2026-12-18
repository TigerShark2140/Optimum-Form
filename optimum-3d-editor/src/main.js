import * as THREE from "../../assets/vendor/three/three.module.js";
import { GLTFLoader } from "../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../assets/vendor/meshoptimizer/meshopt_decoder.mjs";
import { OrbitControls } from "../../assets/vendor/three/examples/jsm/controls/OrbitControls.js";

const canvas=document.querySelector("#model-canvas"),state=document.querySelector("#app-state");
const scene=new THREE.Scene();scene.background=new THREE.Color("#0b1422");
const camera=new THREE.PerspectiveCamera(35,1,.01,30);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"low-power"});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=true;controls.minDistance=.65;controls.maxDistance=6;controls.maxPolarAngle=Math.PI*.94;
scene.add(new THREE.HemisphereLight(0xe3e9f1,0x20232b,2));
const key=new THREE.DirectionalLight(0xffe4d2,2.7);key.position.set(2.8,3.5,3.8);scene.add(key);
const fill=new THREE.DirectionalLight(0x9bb9e5,1.15);fill.position.set(-3.2,1.8,-2.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1.35);rim.position.set(0,2.8,-3.5);scene.add(rim);
const floor=new THREE.GridHelper(2.5,25,0x315273,0x1c2d43);floor.position.y=0;scene.add(floor);
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const root=new THREE.Group();scene.add(root);
const maleRoot=new THREE.Group();maleRoot.name="Male articulated skeleton";root.add(maleRoot);
const femaleRoot=new THREE.Group();femaleRoot.name="Female articulated skeleton";root.add(femaleRoot);femaleRoot.visible=false;
const boneMaterial=new THREE.MeshStandardMaterial({color:0xe1dfd2,roughness:.78,metalness:0,side:THREE.DoubleSide});
function createHoneycombMaterial(){
 const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;
 const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);
 const radius=15,stepX=30,stepY=26;
 ctx.fillStyle="#000";
 for(let row=-2;row<12;row++)for(let col=-2;col<12;col++){
  const x=col*stepX+(row%2)*stepX/2,y=row*stepY;
  ctx.beginPath();
  for(let i=0;i<6;i++){const a=Math.PI/3*i;const px=x+Math.cos(a)*radius,py=y+Math.sin(a)*radius;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}
  ctx.closePath();ctx.fill();
 }
 const texture=new THREE.CanvasTexture(canvas);texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2,2);texture.colorSpace=THREE.NoColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 return new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82,metalness:0,side:THREE.DoubleSide,alphaMap:texture,alphaTest:.48,transparent:false});
}
const skullMaterial=createHoneycombMaterial();
function applySkullHoneycomb(geometry){
 const position=geometry.getAttribute("position"),box=new THREE.Box3().setFromBufferAttribute(position),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
 const radius=Math.max(size.x,size.y,size.z)*.5||1,uv=[];
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-center.x,y=position.getY(i)-center.y,z=position.getZ(i)-center.z;
  const length=Math.sqrt(x*x+y*y+z*z)||1;
  uv.push(Math.atan2(z,x)/(Math.PI*2)+.5,Math.asin(THREE.MathUtils.clamp(y/length,-1,1))/Math.PI+.5);
 }
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
}
let joints={shoulders:[],elbows:[],wrists:[],hips:[],knees:[],ankles:[],spine:[],neck:[]};
const maleJoints=joints;let pivots={all:[]};const malePivots=pivots;
const femaleJoints={shoulders:[],elbows:[],wrists:[],hips:[],knees:[],ankles:[],spine:[],neck:[]};const femalePivots={all:[]};
let bounds=null,ready=false,femaleReady=false;
const $=id=>document.getElementById(id);
function setStatus(message,error=false){state.innerHTML="<i></i>"+message.toUpperCase();state.style.borderColor=error?"#a84d5b":"";state.style.color=error?"#ff9ca8":"";}
function getPartBounds(parts,pattern,side){
 const found=parts.filter(p=>pattern.test(p.name)&&(!side||p.side===side));
 if(!found.length)return null;
 const box=new THREE.Box3();found.forEach(p=>box.union(p.bounds));return box.isEmpty()?null:box;
}
function centerOf(box){return box?box.getCenter(new THREE.Vector3()):new THREE.Vector3(0,0,0)}
function edgePoint(box,edge){if(!box)return new THREE.Vector3();const c=centerOf(box);c.y=edge==="top"?box.max.y:edge==="bottom"?box.min.y:c.y;return c}
function createPivot(parent,worldPosition,name,modelRoot=maleRoot,pivotList=malePivots){const p=new THREE.Group();p.name=name;p.position.copy(worldPosition).sub(parent===modelRoot?new THREE.Vector3():parent.userData.worldPosition);p.userData.worldPosition=worldPosition.clone();parent.add(p);pivotList.all.push(p);return p}
function attachGeometry(parent,worldPivot,positions,normals,name,isSkull=false){
 if(!positions.length)return null;
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions.map((v,i)=>v-worldPivot.getComponent(i%3)),3));
 if(normals.length===positions.length)geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));else geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const skullPart=isSkull||/skull|mandible|hyoid/i.test(name);if(skullPart)applySkullHoneycomb(geometry);const mesh=new THREE.Mesh(geometry,skullPart?skullMaterial:boneMaterial);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function classify(part){
 const n=part.name.toLowerCase(),r=part.region||"";
 if(r==="Upper limb"){
  if(/humerus/.test(n))return"shoulder";
  if(/radius|ulna/.test(n))return"elbow";
  return"wrist";
 }
 if(r==="Lower limb"){
  if(/femur/.test(n))return"hip";
  if(/tibia|fibula|patella/.test(n))return"knee";
  return"ankle";
 }
 if(/skull|mandible|hyoid/.test(n)||r==="Skull")return"neck";
 if(r==="Vertebral column"){
  if(/sacrum|coccyx/.test(n))return"base";
  if(/cervical|atlas|axis/.test(n))return"neck";
  return"spine";
 }
 if(r==="Pectoral girdle"||r==="Thoracic cage"||r==="Thorax")return"spine";
 if(/pelvis|pubis|ilium|ischium/.test(n))return"base";
 return"spine";
}
function splitSourceSkeleton(gltf,catalog){
 const nodeList=[];gltf.scene.traverse(o=>{if(o.userData?.humanBody)nodeList.push(o)});
 if(nodeList.length!==1)throw new Error("Original skeletal layer metadata was not found.");
 const meta=nodeList[0].userData.humanBody;
 if(meta.formatVersion!==1||meta.layer!=="skeleton"||!Array.isArray(meta.parts)||!Array.isArray(meta.boxes))throw new Error("Original skeletal layer metadata is invalid.");
 gltf.scene.updateMatrixWorld(true);
 const buffers=new Map();
 gltf.scene.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry?.attributes?.position)return;
  const pos=mesh.geometry.getAttribute("position"),partAttr=mesh.geometry.getAttribute("_part"),normal=mesh.geometry.getAttribute("normal"),index=mesh.geometry.index;
  if(!partAttr)throw new Error("Original skeleton is missing its anatomical part map.");
  const normalMatrix=new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const count=index?index.count:pos.count;
  for(let t=0;t<count;t+=3){
   const vi=[0,1,2].map(k=>index?index.getX(t+k):t+k);
   const partIndex=Math.round(partAttr.getX(vi[0]));
   if(vi.some(v=>Math.round(partAttr.getX(v))!==partIndex))throw new Error("A bone triangle crosses anatomical part boundaries.");
   const id=meta.parts[partIndex];if(!id)throw new Error("A bone references an unknown anatomical part.");
   let item=buffers.get(id);if(!item){item={positions:[],normals:[],bounds:new THREE.Box3()};buffers.set(id,item);}
   for(const v of vi){
    const point=new THREE.Vector3().fromBufferAttribute(pos,v).applyMatrix4(mesh.matrixWorld);
    item.positions.push(point.x,point.y,point.z);item.bounds.expandByPoint(point);
    if(normal){const norm=new THREE.Vector3().fromBufferAttribute(normal,v).applyMatrix3(normalMatrix).normalize();item.normals.push(norm.x,norm.y,norm.z);}
   }
  }
 });
 const parts=[];
 for(const [id,data] of buffers){
  const info=catalog.get(id)||{id,name:id,region:"",side:"midline",kind:"bone"};
  parts.push({...info,...data});
 }
 if(parts.length<100)throw new Error("The Original skeletal layer loaded fewer than 100 named bone structures ("+parts.length+").");
 return parts;
}
function buildArticulatedRig(parts){
 const byName=new Map(parts.map(p=>[p.name.toLowerCase(),p]));
 const find=(name,side)=>parts.find(p=>p.name.toLowerCase()===((side==="left"?"left ":"right ")+name).toLowerCase());
 const humerus=side=>find("humerus",side),radius=side=>find("radius",side),femur=side=>find("femur",side),tibia=side=>find("tibia",side);
 const spineAnchor=byName.get("fifth lumbar vertebra")||byName.get("fourth lumbar vertebra")||byName.get("sacrum");
 const neckAnchor=byName.get("atlas")||byName.get("seventh cervical vertebra")||byName.get("axis");
 const spineWorld=centerOf(spineAnchor?.bounds),neckWorld=centerOf(neckAnchor?.bounds);
 const spine=createPivot(maleRoot,spineWorld,"Spine pivot",maleRoot,malePivots);joints.spine.push(spine);
 const neck=createPivot(spine,neckWorld,"Neck pivot",maleRoot,malePivots);joints.neck.push(neck);
 const groups=new Map();
 for(const side of ["left","right"]){
  const h=humerus(side),r=radius(side),f=femur(side),t=tibia(side);
  if(!h||!r||!f||!t)throw new Error("The Original model is missing a required "+side+" limb landmark.");
  const shoulderWorld=edgePoint(h?.bounds,"top"),elbowWorld=edgePoint(h?.bounds,"bottom");
  const wristWorld=edgePoint(r?.bounds,"bottom");
  const hipWorld=edgePoint(f?.bounds,"top"),kneeWorld=edgePoint(f?.bounds,"bottom");
  const ankleWorld=edgePoint(t?.bounds,"bottom");
  const shoulder=createPivot(spine,shoulderWorld,side+" shoulder",maleRoot,malePivots);
  const elbow=createPivot(shoulder,elbowWorld,side+" elbow",maleRoot,malePivots);
  const wrist=createPivot(elbow,wristWorld,side+" wrist",maleRoot,malePivots);
  const hip=createPivot(maleRoot,hipWorld,side+" hip",maleRoot,malePivots);
  const knee=createPivot(hip,kneeWorld,side+" knee",maleRoot,malePivots);
  const ankle=createPivot(knee,ankleWorld,side+" ankle",maleRoot,malePivots);
  joints.shoulders.push(shoulder);joints.elbows.push(elbow);joints.wrists.push(wrist);
  joints.hips.push(hip);joints.knees.push(knee);joints.ankles.push(ankle);
  groups.set(side,{shoulder,elbow,wrist,hip,knee,ankle});
 }
 const assigned={spine:spineWorld,neck:neckWorld,base:new THREE.Vector3(),shoulder:{},elbow:{},wrist:{},hip:{},knee:{},ankle:{}};
 for(const side of ["left","right"]){const g=groups.get(side);for(const key of ["shoulder","elbow","wrist","hip","knee","ankle"])assigned[key][side]=g[key].userData.worldPosition;}
 let attached=0;
 for(const part of parts){
  const groupName=classify(part),side=part.side==="left"||part.side==="right"?part.side:null;
  let parent=maleRoot,pivotWorld=new THREE.Vector3();
  if(groupName==="spine"){parent=spine;pivotWorld=spineWorld;}
  else if(groupName==="neck"){parent=neck;pivotWorld=neckWorld;}
  else if(groupName!=="base"&&side){const g=groups.get(side)[groupName];if(g){parent=g;pivotWorld=g.userData.worldPosition;}}
  const mesh=attachGeometry(parent,pivotWorld,part.positions,part.normals,part.name,part.region==="Skull");
  if(mesh)attached++;
 }
 if(attached<100)throw new Error("Only "+attached+" bone meshes could be attached to the rig.");
 return{attached,partCount:parts.length,groups};
}
async function loadModel(){
 try{
  setStatus("Loading Original skeletal model");
  const base=new URL("../../assets/anatomy/",import.meta.url);
  const [gltf,catalogResponse]=await Promise.all([loader.loadAsync(new URL("body-skeleton.glb",base).href),fetch(new URL("catalog.json",base))]);
  if(!catalogResponse.ok)throw new Error("Original anatomy catalogue failed to load ("+catalogResponse.status+").");
  const catalogJson=await catalogResponse.json(),catalog=new Map(catalogJson.parts.map(p=>[p.id,p]));
  setStatus("Preparing articulated bone structures");
  const parts=splitSourceSkeleton(gltf,catalog);
  const stats=buildArticulatedRig(parts);
  bounds=new THREE.Box3().setFromObject(maleRoot);
  frameModel(maleRoot);
  ready=true;setStatus("Male skeleton ready");
  window.__optimum3DEditor={source:"Optimum Form Original · body-skeleton.glb",boneCount:stats.attached,anatomicalParts:stats.partCount,joints:Object.fromEntries(Object.entries(maleJoints).map(([k,v])=>[k,v.length])),jointAngles:()=>Object.fromEntries(Object.entries(maleJoints).map(([k,v])=>[k,v.map(p=>({x:p.rotation.x,y:p.rotation.y,z:p.rotation.z}))])),ready:true};
  await loadFemaleModel();
 }catch(error){console.error("Optimum 3D Editor model failed:",error);setStatus("Model load failed",true);const hint=document.querySelector("#view-hint");if(hint)hint.textContent=error.message||"Could not load the Original skeletal model.";}
}

function frameModel(modelRoot){
 const box=new THREE.Box3().setFromObject(modelRoot),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 controls.target.copy(center);const distance=Math.max(size.y*2.15,2.4);
 camera.position.set(center.x+distance*.32,center.y+size.y*.04,center.z+distance*.95);camera.lookAt(center);controls.update();
}
const femaleBoneKeys=new Set(["spine_cervical","clavicle_l","clavicle_r","foot_l","foot_r","forearm_l","forearm_r","hand_l","hand_r","mandible","patella_l","patella_r","spine_lumbar","pelvis","ribs_l","ribs_r","lower_leg_l","lower_leg_r","scapula_l","scapula_r","skull","sternum","teeth","femur_l","femur_r","spine_thoracic","humerus_l","humerus_r"]);
const femaleAnchors={
 left:{shoulder:new THREE.Vector3(.1563,1.2876,-.0346),elbow:new THREE.Vector3(.1899,1.0517,-.0307),wrist:new THREE.Vector3(.2195,.8405,-.0155),hip:new THREE.Vector3(.096,.8304,-.038),knee:new THREE.Vector3(.1178,.4544,-.0071),ankle:new THREE.Vector3(.129,.0691,-.0252)},
 right:{shoulder:new THREE.Vector3(-.1563,1.2878,-.0346),elbow:new THREE.Vector3(-.1899,1.0519,-.0307),wrist:new THREE.Vector3(-.2194,.8404,-.0155),hip:new THREE.Vector3(-.096,.8305,-.038),knee:new THREE.Vector3(-.1178,.4544,-.007),ankle:new THREE.Vector3(-.129,.0691,-.0252)}
};
function femaleGroupFor(key){
 if(["skull","mandible","teeth","spine_cervical"].includes(key))return"neck";
 if(key.startsWith("spine_")||key.startsWith("ribs_")||key==="sternum")return"spine";
 if(key==="pelvis")return"base";
 if(key.startsWith("clavicle_")||key.startsWith("scapula_")||key.startsWith("humerus_"))return"shoulder";
 if(key.startsWith("forearm_"))return"elbow";
 if(key.startsWith("hand_"))return"wrist";
 if(key.startsWith("femur_"))return"hip";
 if(key.startsWith("lower_leg_")||key.startsWith("patella_"))return"knee";
 if(key.startsWith("foot_"))return"ankle";
 return"base";
}
async function loadFemaleModel(){
 try{
  setStatus("Loading female anatomical skeleton");
  const url="https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-female.glb";
  const gltf=await loader.loadAsync(url);gltf.scene.updateMatrixWorld(true);
  const spineWorld=new THREE.Vector3(0,.94,-.03),neckWorld=new THREE.Vector3(0,1.31,-.03);
  const spine=createPivot(femaleRoot,spineWorld,"Female spine pivot",femaleRoot,femalePivots);femaleJoints.spine.push(spine);
  const neck=createPivot(spine,neckWorld,"Female neck pivot",femaleRoot,femalePivots);femaleJoints.neck.push(neck);
  const groups=new Map();
  for(const side of ["left","right"]){
   const a=femaleAnchors[side];
   const shoulder=createPivot(spine,a.shoulder,side+" female shoulder",femaleRoot,femalePivots);
   const elbow=createPivot(shoulder,a.elbow,side+" female elbow",femaleRoot,femalePivots);
   const wrist=createPivot(elbow,a.wrist,side+" female wrist",femaleRoot,femalePivots);
   const hip=createPivot(femaleRoot,a.hip,side+" female hip",femaleRoot,femalePivots);
   const knee=createPivot(hip,a.knee,side+" female knee",femaleRoot,femalePivots);
   const ankle=createPivot(knee,a.ankle,side+" female ankle",femaleRoot,femalePivots);
   femaleJoints.shoulders.push(shoulder);femaleJoints.elbows.push(elbow);femaleJoints.wrists.push(wrist);
   femaleJoints.hips.push(hip);femaleJoints.knees.push(knee);femaleJoints.ankles.push(ankle);
   groups.set(side,{shoulder,elbow,wrist,hip,knee,ankle});
  }
  let attached=0;const found=new Set();
  gltf.scene.traverse(source=>{
   if(!source.isMesh||!femaleBoneKeys.has(source.name))return;
   const groupName=femaleGroupFor(source.name),side=source.name.endsWith("_l")?"left":source.name.endsWith("_r")?"right":null;
   let parent=femaleRoot,pivotWorld=new THREE.Vector3();
   if(groupName==="spine"){parent=spine;pivotWorld=spineWorld;}
   else if(groupName==="neck"){parent=neck;pivotWorld=neckWorld;}
   else if(groupName!=="base"&&side){const group=groups.get(side);parent=group[groupName];pivotWorld=parent.userData.worldPosition;}
   const geometry=source.geometry.clone();geometry.applyMatrix4(source.matrixWorld);
   geometry.translate(-pivotWorld.x,-pivotWorld.y,-pivotWorld.z);geometry.computeVertexNormals();
   const isSkull=source.name==="skull"||source.name==="mandible";
   if(isSkull)applySkullHoneycomb(geometry);
   const mesh=new THREE.Mesh(geometry,isSkull?skullMaterial:boneMaterial);mesh.name=source.name;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
   attached++;found.add(source.name);
  });
  if(attached<20)throw new Error("Female source provided only "+attached+" skeletal structures; expected at least 20.");
  femaleReady=true;if(document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true")frameModel(femaleRoot);setStatus(document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"Female skeleton ready":"Male skeleton ready");
  window.__optimum3DFemale={source:"Open Anatomy 3D · anatomy-female.glb",boneCount:attached,anatomicalParts:found.size,missing:[...femaleBoneKeys].filter(k=>!found.has(k)),joints:Object.fromEntries(Object.entries(femaleJoints).map(([k,v])=>[k,v.length])),jointAngles:()=>Object.fromEntries(Object.entries(femaleJoints).map(([k,v])=>[k,v.map(p=>({x:p.rotation.x,y:p.rotation.y,z:p.rotation.z}))])),ready:true};
  setStatus("Female skeleton ready");
 }catch(error){console.error("Female skeleton failed:",error);setStatus("Female model load failed",true);const hint=document.querySelector("#view-hint");if(hint)hint.textContent=error.message||"Could not load the female skeleton.";}
}

const jointSelect=$("joint-select"),axisSelect=$("axis-select"),slider=$("angle-slider"),angleValue=$("angle-value");
function applyJoint(){const list=joints[jointSelect.value]||[],axis=axisSelect.value,value=Number(slider.value)*Math.PI/180;list.forEach(p=>{p.rotation[axis]=value;});angleValue.textContent=slider.value+"°";}
function reset(){for(const p of pivots.all)p.rotation.set(0,0,0);slider.value=0;applyJoint();}
function pose(name){
 reset();const set=(key,axis,value,mirror=false)=>joints[key].forEach((p,i)=>{const side=i===0?-1:1;p.rotation[axis]=value*(mirror?side:1);});
 if(name==="tpose")set("shoulders","z",1.48,true);
 if(name==="armsForward"){set("shoulders","x",-.85);set("elbows","x",-.1);}
 if(name==="squat"){set("hips","x",-.48);set("knees","x",1.02);set("ankles","x",-.32);set("shoulders","x",-.2);}
 slider.value=0;angleValue.textContent="0°";
}
jointSelect.addEventListener("change",()=>{slider.value=0;applyJoint()});
axisSelect.addEventListener("change",()=>{slider.value=0;applyJoint()});
slider.addEventListener("input",applyJoint);
document.querySelectorAll("[data-pose]").forEach(b=>b.addEventListener("click",()=>pose(b.dataset.pose)));
$("reset-pose").addEventListener("click",reset);
function resize(){const rect=canvas.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
const observer=new ResizeObserver(resize);observer.observe(canvas);window.addEventListener("resize",resize,{passive:true});
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);}
resize();animate();loadModel();

(()=>{const tabs=[...document.querySelectorAll(".tab")],panel=$("editor-panel"),canvas=$("model-canvas"),label=document.querySelector(".view-label"),hint=$("view-hint"),rigPanel=document.querySelector('.panel[aria-label="Skeleton pose controls"]'),placeholder=$("other-placeholder"),title=$("other-title"),description=$("other-description");const copy={parts:["Parts & apparel workspace","A separate library for creating, organizing and fitting optional parts and clothing. Nothing is attached to either model yet."]};function select(tab){tabs.forEach(t=>t.setAttribute("aria-selected",String(t===tab)));panel.setAttribute("aria-labelledby",tab.id);const section=tab.dataset.section,male=section==="male",female=section==="female";canvas.style.display=section==="parts"?"none":"block";label.style.display=section==="parts"?"none":"";hint.style.display=section==="parts"?"none":"";placeholder.hidden=section!=="parts";rigPanel.hidden=section==="parts";maleRoot.visible=male;femaleRoot.visible=female;if(male||female){joints=male?maleJoints:femaleJoints;pivots=male?malePivots:femalePivots;label.textContent=male?"MALE SKELETON · ARTICULATED RIG":"FEMALE SKELETON · ARTICULATED RIG";if(male&&ready)frameModel(maleRoot);if(female&&femaleReady)frameModel(femaleRoot);setStatus(male?(ready?"Male skeleton ready":"Loading male skeleton"):(femaleReady?"Female skeleton ready":"Loading female skeleton"));}else{const c=copy.parts;title.textContent=c[0];description.textContent=c[1];setStatus("Workspace ready");}}tabs.forEach((tab,i)=>{tab.addEventListener("click",()=>select(tab));tab.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const n=e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;select(tabs[n]);tabs[n].focus();});});})();
