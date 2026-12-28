import { buildMaleSkin } from "./male-skin-continuous.js?v=42";
import { buildBodyRigRetargetPlan } from "./body-rig-retarget.js?v=1";
import { remapNativeSkinIndices } from "./native-skin-rig-retarget.js?v=2";
import { weldAssemblyMeshes } from "./boolean-union.js";
import { buildExternalAnatomy } from "./external-anatomy.js?v=18";
import { createAppearanceSet } from "./appearance-renderer.js?v=29";
import { loadPosingBody, setPosingBodyJoint, resetPosingBodyJoint } from "./posing-body-loader.js?v=24";
import { createSkinWeightTransferIndex } from "./female-skin-weight-transfer.js?v=5";
import { classifySkinnedBodyFaces, regionForBone } from "./skinned-body-regions.js";
import { MODEL_CREATOR_BODY_COMPONENTS, buildSkinnedBodyComponentGeometry } from "./model-creator-body-components.js?v=12";
import { createSkinnedBodyOverlayVariant } from "./skinned-body-overlay.js?v=1";
import { loadSTLPart } from "./stl-part-loader.js?v=1";
import { createSkeletonManager, inspectSkinnedScene } from "./skeleton-manager.js?v=1";
import * as THREE from "../../assets/vendor/three/three.module.js";
import { GLTFLoader } from "../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "../../assets/vendor/three/examples/jsm/controls/OrbitControls.js";

const $=selector=>document.querySelector(selector);
const canvas=$("#model-canvas"),state=$("#app-state");
const reducedGraphics=!!(window.matchMedia?.("(pointer: coarse)")?.matches||(navigator.deviceMemory&&navigator.deviceMemory<=4));
const scene=new THREE.Scene();scene.background=new THREE.Color("#0b1422");
const camera=new THREE.PerspectiveCamera(35,1,.01,30);
let renderer=null,graphicsError=null;
try{
 try{
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"low-power"});
 }catch(firstError){
  console.warn("Retrying 3D graphics without antialiasing:",firstError);
  renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false});
 }
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,reducedGraphics?1:1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;renderer.shadowMap.enabled=!reducedGraphics;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();graphicsError=new Error("The device interrupted the 3D graphics context.");setStatus("3D graphics interrupted",true);$("#view-hint").textContent="The 3D graphics context was interrupted. Reload this editor to restore the skeleton.";});
 canvas.addEventListener("webglcontextrestored",()=>window.location.reload());
}catch(error){
 graphicsError=error;
 console.error("3D graphics initialization failed:",error);
 setStatus("3D graphics unavailable",true);
 $("#view-hint").textContent="3D graphics could not start on this device. Try closing other 3D tabs and reload this editor.";
}
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=true;controls.minDistance=.035;controls.maxDistance=6;controls.maxPolarAngle=Math.PI*.94;
scene.add(new THREE.HemisphereLight(0xe3e9f1,0x20232b,2));
const key=new THREE.DirectionalLight(0xffe4d2,2.7);key.position.set(2.8,3.5,3.8);key.castShadow=!reducedGraphics;key.shadow.mapSize.set(1024,1024);key.shadow.bias=-0.00015;scene.add(key);
const fill=new THREE.DirectionalLight(0x9bb9e5,1.15);fill.position.set(-3.2,1.8,-2.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1.35);rim.position.set(0,2.8,-3.5);scene.add(rim);
scene.add(new THREE.GridHelper(2.5,25,0x315273,0x1c2d43));
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const maleRoot=new THREE.Group();maleRoot.name="New male articulated skeleton";scene.add(maleRoot);
const femaleRoot=new THREE.Group();femaleRoot.name="New female articulated skeleton";femaleRoot.visible=false;scene.add(femaleRoot);
// Keep model-specific outer-surface layers independent. The male skin is
// loaded as a separate SkinnedMesh group bound to its articulated pivot rig;
// the female skin placeholder remains empty until its own surface is ready.
const maleSkinRoot=new THREE.Group();maleSkinRoot.name="Male replaceable skin layer";maleRoot.add(maleSkinRoot);
const femaleSkinRoot=new THREE.Group();femaleSkinRoot.name="Female replaceable skin layer";femaleRoot.add(femaleSkinRoot);
let femaleSkinLayer=null;
let malePosingBody=null,femalePosingBody=null;
let maleOverlayVariant=null,femaleOverlayVariant=null;
let femaleBodyModelId="base-female-v1";
let maleBodyModelId="base-male-v1";
function ensureMaleOverlayVariant(){
 if(!malePosingBody)throw new Error("The approved Male base skin is not ready.");
 const sources=(malePosingBody.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);
 if(!sources.length)throw new Error("The approved Male base skin has no articulated source meshes.");
 if(!maleOverlayVariant)maleOverlayVariant=createSkinnedBodyOverlayVariant({THREE,sourceMeshes:sources,kind:"male"});
 return maleOverlayVariant;
}
function ensureFemaleOverlayVariant(){
 if(!femalePosingBody)throw new Error("The approved Female base skin is not ready.");
 const sources=(femalePosingBody.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);
 if(!sources.length)throw new Error("The approved Female base skin has no articulated source meshes.");
 if(!femaleOverlayVariant)femaleOverlayVariant=createSkinnedBodyOverlayVariant({THREE,sourceMeshes:sources,kind:"female"});
 return femaleOverlayVariant;
}
function syncOverlayEditableCopies(variant){
 if(!variant)return;
 const state=variant.state();
 for(const [region,meshes] of Object.entries(variant.regions)){
  const enabled=region==="limbs"||(region==="head"?state.headVisible:state.torsoVisible);
  for(const source of meshes){const copy=modelEditCopies.get(source);if(copy)copy.visible=state.active&&enabled;}
 }
}
function syncBaseEditableCopies(body,active){
 const sources=(body==="female"?femalePosingBody:malePosingBody)?.visibleMeshes||[];
 for(const source of sources){const copy=modelEditCopies.get(source);if(copy)copy.visible=!!active;}
}
const femaleStaticModels=new Map();
const maleStaticModels=new Map();
const skeletonManager=createSkeletonManager();
window.__optimum3DSkeletonManager={
 list:kind=>skeletonManager.list(kind).map(({id,label,kind,boneCount,meshCount,usedBoneIndices})=>({id,label,kind,boneCount,meshCount,usedBoneIndices:[...usedBoneIndices]})),
 get:id=>skeletonManager.get(id)||null
};
function auditCandidateMaterials(meshes){
 return(meshes||[]).map(mesh=>{
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material],geometry=mesh.geometry;
  return{meshName:mesh.name||"unnamed mesh",vertices:geometry?.getAttribute?.("position")?.count||0,uvVertices:geometry?.getAttribute?.("uv")?.count||0,groups:(geometry?.groups||[]).map(group=>({start:group.start,count:group.count,materialIndex:group.materialIndex})),materials:materials.filter(Boolean).map(material=>{
   const image=material.map?.image||material.map?.source?.data||null;
   return{name:material.name||"",type:material.type||"",color:material.color?.getHexString?.()||null,roughness:material.roughness??null,metalness:material.metalness??null,vertexColors:!!material.vertexColors,hasMap:!!material.map,mapSize:image?{width:image.width||image.videoWidth||null,height:image.height||image.videoHeight||null}:null,hasNormalMap:!!material.normalMap,hasRoughnessMap:!!material.roughnessMap,hasMetalnessMap:!!material.metalnessMap,transparent:!!material.transparent,alphaTest:material.alphaTest||0};
  })};
 });
}
function auditCandidateMeshBounds(meshes){
 return meshes.map(mesh=>{
  const geometry=mesh.geometry;
  if(geometry&&!geometry.boundingBox)geometry.computeBoundingBox?.();
  const box=geometry?.boundingBox;
  const localSize=box?box.getSize(new THREE.Vector3()):new THREE.Vector3();
  const worldBox=new THREE.Box3().setFromObject(mesh),worldSize=worldBox.getSize(new THREE.Vector3());
  return{name:mesh.name||"unnamed mesh",type:mesh.isSkinnedMesh?"skinned":"static",vertices:geometry?.getAttribute?.("position")?.count||0,localBounds:box?{min:box.min.toArray(),max:box.max.toArray(),size:localSize.toArray()}:null,worldBounds:{min:worldBox.min.toArray(),max:worldBox.max.toArray(),size:worldSize.toArray()}};
 });
}
function auditCandidateSkinInfluences(meshes){
 const bones=new Map(),point=new THREE.Vector3();
 for(const mesh of meshes||[]){
  if(!mesh.isSkinnedMesh||!mesh.skeleton)continue;
  const position=mesh.geometry.getAttribute("position"),indices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
  if(!position||!indices||!weights)continue;
  mesh.updateWorldMatrix(true,false);
  for(let vertex=0;vertex<position.count;vertex++){
   point.fromBufferAttribute(position,vertex).applyMatrix4(mesh.matrixWorld);
   for(let slot=0;slot<4;slot++){
    const boneIndex=Math.round(slot===0?indices.getX(vertex):slot===1?indices.getY(vertex):slot===2?indices.getZ(vertex):indices.getW(vertex));
    const weight=slot===0?weights.getX(vertex):slot===1?weights.getY(vertex):slot===2?weights.getZ(vertex):weights.getW(vertex);
    if(!(weight>.025))continue;
    const bone=mesh.skeleton.bones[boneIndex];if(!bone)continue;
    let item=bones.get(boneIndex);
    if(!item){item={index:boneIndex,name:bone.name||"bone-"+boneIndex,vertices:0,weightTotal:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};bones.set(boneIndex,item);}
    item.vertices++;item.weightTotal+=weight;
    for(let axis=0;axis<3;axis++){const value=point.getComponent(axis);item.min[axis]=Math.min(item.min[axis],value);item.max[axis]=Math.max(item.max[axis],value);}
   }
  }
 }
 return[...bones.values()].sort((a,b)=>a.index-b.index).map(item=>({...item,averageWeight:item.vertices?item.weightTotal/item.vertices:0,bounds:{min:item.min,max:item.max}}));
}
function auditCandidateSkinRegions(meshes){
 return(meshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton).map(mesh=>{
  const position=mesh.geometry.getAttribute("position"),skinIndex=mesh.geometry.getAttribute("skinIndex"),skinWeight=mesh.geometry.getAttribute("skinWeight");
  if(!position||!skinIndex||!skinWeight)return{meshName:mesh.name,error:"Missing position or skin-weight attributes"};
  const result=classifySkinnedBodyFaces({boneNames:mesh.skeleton.bones.map(bone=>bone.name),skinIndices:skinIndex.array,skinWeights:skinWeight.array,vertexCount:position.count,triangleIndices:mesh.geometry.index?.array||null});
  return{meshName:mesh.name,totalVertices:result.totalVertices,totalFaces:result.totalFaces,faceCounts:result.faceCounts,vertexCounts:result.vertexCounts,boundaryFaceCount:result.boundaryFaceCount,boundaryFaceRatio:result.totalFaces?result.boundaryFaceCount/result.totalFaces:0};
 });
}
function auditCandidateRegionSurfaceFit(baseMeshes,overlayMeshes){
 const collect=meshes=>{
  const regions={head:[],torso:[]};
  for(const mesh of meshes||[]){
   if(!mesh.isSkinnedMesh||!mesh.skeleton)continue;
   const position=mesh.geometry.getAttribute("position"),skinIndex=mesh.geometry.getAttribute("skinIndex"),skinWeight=mesh.geometry.getAttribute("skinWeight");
   if(!position||!skinIndex||!skinWeight)continue;
   mesh.updateWorldMatrix(true,false);mesh.skeleton.update();
   for(let vertex=0;vertex<position.count;vertex++){
    const scores={head:0,torso:0,limbs:0};
    for(let slot=0;slot<4;slot++){
     const offset=vertex*4+slot,boneIndex=Math.round(skinIndex.array[offset]),weight=skinWeight.array[offset];
     if(weight>0)scores[regionForBone(mesh.skeleton.bones[boneIndex]?.name)]+=weight;
    }
    const region=Object.keys(scores).reduce((best,key)=>scores[key]>scores[best]?key:best,"head");
    if(region==="limbs")continue;
    const local=mesh.getVertexPosition?mesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex);
    const world=mesh.localToWorld(local);regions[region].push(world.x,world.y,world.z);
   }
  }
  return regions;
 };
 const base=collect(baseMeshes),overlay=collect(overlayMeshes),result={};
 for(const region of ["head","torso"]){
  const sourcePositions=new Float32Array(overlay[region]),targetPositions=new Float32Array(base[region]),sourceCount=sourcePositions.length/3,targetCount=targetPositions.length/3;
  if(sourceCount<4||!targetCount){result[region]={sourceVertices:sourceCount,targetVertices:targetCount,comparable:false};continue;}
  const sourceIndices=new Uint16Array(sourceCount*4),sourceWeights=new Float32Array(sourceCount*4);
  for(let vertex=0;vertex<sourceCount;vertex++)sourceWeights[vertex*4]=1;
  const transfer=createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights});
  const distances=transfer(targetPositions);
  result[region]={sourceVertices:sourceCount,targetVertices:targetCount,averageNearestDistanceMm:distances.averageDistance*1000,maxNearestDistanceMm:distances.maxDistance*1000};
 }
 return result;
}
function auditCandidateRegionSeams(baseMeshes,overlayMeshes){
 const collect=meshes=>{
  const points=[],seenPoints=new Set(),regionIndex={head:0,torso:1,limbs:2};
  for(const mesh of meshes||[]){
   if(!mesh.isSkinnedMesh||!mesh.skeleton)continue;
   const geometry=mesh.geometry,position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
   if(!position||!skinIndex||!skinWeight)continue;
   const faceIndices=geometry.index?.array||null,faceCount=(faceIndices?.length||position.count)/3;
   const classified=classifySkinnedBodyFaces({boneNames:mesh.skeleton.bones.map(bone=>bone.name),skinIndices:skinIndex.array,skinWeights:skinWeight.array,vertexCount:position.count,triangleIndices:faceIndices});
   const faceRegion=new Uint8Array(faceCount),vertexRegion=new Uint8Array(position.count);
   for(const region of ["head","torso","limbs"])for(const face of classified.faceGroups[region])faceRegion[face]=regionIndex[region];
   for(let vertex=0;vertex<position.count;vertex++){
    const scores=[0,0,0];
    for(let slot=0;slot<4;slot++){
     const offset=vertex*4+slot,boneIndex=Math.round(skinIndex.array[offset]),weight=skinWeight.array[offset];
     if(!(weight>0))continue;
     const region=regionIndex[regionForBone(mesh.skeleton.bones[boneIndex]?.name)];
     scores[region]+=weight;
    }
    const total=scores[0]+scores[1]+scores[2];
    vertexRegion[vertex]=total>1e-8?scores.indexOf(Math.max(...scores)):regionIndex.limbs;
   }
   const boundaryVertices=new Set(),vertexAt=(face,corner)=>faceIndices?faceIndices[face*3+corner]:face*3+corner;
   for(let face=0;face<faceCount;face++){
    const a=vertexAt(face,0),b=vertexAt(face,1),c=vertexAt(face,2),ra=vertexRegion[a],rb=vertexRegion[b],rc=vertexRegion[c],group=faceRegion[face];
    if((ra!==rb||rb!==rc||group!==ra)&&(ra===2||rb===2||rc===2||group===2)){boundaryVertices.add(a);boundaryVertices.add(b);boundaryVertices.add(c);}
   }
   mesh.updateWorldMatrix(true,false);mesh.skeleton.update();
   for(const index of boundaryVertices){
    const local=mesh.getVertexPosition?mesh.getVertexPosition(index,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,index);
    const world=mesh.localToWorld(local),key=[world.x,world.y,world.z].map(value=>Math.round(value*10000)).join(",");
    if(!seenPoints.has(key)){seenPoints.add(key);points.push(world.toArray());}
   }
  }
  const stride=Math.max(1,Math.ceil(points.length/300));
  return points.filter((_,index)=>index%stride===0);
 };
 const base=collect(baseMeshes),overlay=collect(overlayMeshes);
 if(!base.length||!overlay.length)return{baseBoundarySamples:base.length,overlayBoundarySamples:overlay.length,comparable:false};
 const directed=(from,to)=>{
  const distances=from.map(point=>{
   let nearest=Infinity;
   for(const candidate of to){const dx=point[0]-candidate[0],dy=point[1]-candidate[1],dz=point[2]-candidate[2],distance=Math.hypot(dx,dy,dz);if(distance<nearest)nearest=distance;}
   return nearest*1000;
  }).sort((a,b)=>a-b);
  return{averageMm:distances.reduce((sum,value)=>sum+value,0)/distances.length,p95Mm:distances[Math.min(distances.length-1,Math.floor(distances.length*.95))],maxMm:distances[distances.length-1]};
 };
 return{baseBoundarySamples:base.length,overlayBoundarySamples:overlay.length,baseToOverlay:directed(base,overlay),overlayToBase:directed(overlay,base),comparable:true};
}

function registerCandidateNativeRigs({id,label,kind,scene}){
 const audit=inspectSkinnedScene({id,label,kind,scene});
 const profiles=[];
 if(audit.valid)for(const rig of audit.rigs){
  profiles.push(skeletonManager.register({id:rig.id,label:label+" · Native Rig "+(profiles.length+1),kind,bones:rig.boneNames,usedBoneIndices:rig.usedBoneIndices,meshCount:rig.meshCount,sourceRigId:rig.id}));
 }
 return{audit,profiles};
}
function createAlternateMalePoseRig(root,visibleMeshes){
 const skinnedSource=visibleMeshes.find(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);
 const bones=skinnedSource?.skeleton?.bones?.length?[...skinnedSource.skeleton.bones]:[];
 if(!bones.length)root.traverse(object=>{if(object.isBone)bones.push(object);});
 const cleanName=bone=>String(bone.name||"").replace(/^mixamorig[:_]?/i,"").replace(/_\d+$/,"").toLowerCase();
 const sideRank=bone=>{const name=cleanName(bone);return /left|l$/.test(name)?0:/right|r$/.test(name)?1:2;};
 const sorted=items=>items.sort((a,b)=>sideRank(a)-sideRank(b));
 const byPattern=pattern=>sorted(bones.filter(bone=>pattern.test(cleanName(bone))));
 const shoulders=byPattern(/^(?:shoulder(?:01)?[lr]?)$/);
 if(!shoulders.length)shoulders.push(...byPattern(/^(?:leftarm|rightarm|upperarm(?:01)?[lr]?)$/));
 const joints={
  shoulders,
  elbows:byPattern(/^(?:forearm[lr]?|lowerarm(?:01)?[lr]?)$/),
  wrists:byPattern(/^(?:hand[lr]?|wrist[lr]?)$/),
  hips:byPattern(/^(?:upleg[lr]?|upperleg(?:01)?[lr]?)$/),
  knees:byPattern(/^(?:lowerleg(?:01)?[lr]?|calf[lr]?|shin[lr]?|knee[lr]?)$/),
  ankles:byPattern(/^(?:foot[lr]?|ankle[lr]?)$/),
  spine:byPattern(/spine/),
  neck:byPattern(/neck/)
 };
 return{bones,joints,rest:new Map(bones.map(bone=>[bone,bone.quaternion.clone()])),restParentWorld:new Map(bones.map(bone=>[bone,bone.parent?.getWorldQuaternion(new THREE.Quaternion())||new THREE.Quaternion()]))};
}
function resetAlternateMalePose(){
 const rig=maleStaticModels.get(maleBodyModelId)?.poseRig;if(!rig)return;
 for(const bone of rig.bones)bone.quaternion.copy(rig.rest.get(bone));
}
function setAlternateMaleJoint(key,axis,value,mirror=false){
 const rig=maleStaticModels.get(maleBodyModelId)?.poseRig;if(!rig)return;
 const list=rig.joints[key]||[],worldAxis=new THREE.Vector3(axis==="x"?1:0,axis==="y"?1:0,axis==="z"?1:0);
 list.forEach((bone,index)=>{
  const base=rig.rest.get(bone);if(!base)return;
  const signed=value*(mirror?(index%2===0?-1:1):1),parentWorld=rig.restParentWorld.get(bone)||new THREE.Quaternion(),localAxis=worldAxis.clone().applyQuaternion(parentWorld.clone().invert()).normalize();
  bone.quaternion.copy(base).premultiply(new THREE.Quaternion().setFromAxisAngle(localAxis,signed));
 });
}
function applyAlternateMalePose(name){
 if(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")return;
 resetAlternateMalePose();
 const set=(key,axis,value,mirror=false)=>setAlternateMaleJoint(key,axis,value,mirror);
 if(name==="tpose")set("shoulders","z",-.52,true);
 if(name==="xpose"){set("shoulders","z",-1.57,true);set("hips","z",.78,true);}
 if(name==="armsForward"){set("shoulders","x",-.85);set("elbows","x",-.1);}
 if(name==="squat"){set("hips","x",-.48);set("knees","x",1.02);set("ankles","x",-.32);set("shoulders","x",-.2);}
 const model=maleStaticModels.get(maleBodyModelId);model?.scene?.updateMatrixWorld(true);
}
const externalAnatomyRoot=new THREE.Group();externalAnatomyRoot.name="Interchangeable external anatomy mount";externalAnatomyRoot.visible=false;maleRoot.add(externalAnatomyRoot);
const femalePartsRoot=new THREE.Group();femalePartsRoot.name="Female standalone STL parts";femalePartsRoot.visible=false;scene.add(femalePartsRoot);
const legacyAnatomyRoot=new THREE.Group();legacyAnatomyRoot.name="Legacy 1 · removable male anatomy component";legacyAnatomyRoot.visible=false;legacyAnatomyRoot.userData.integratedSkinLayer=true;maleRoot.add(legacyAnatomyRoot);
let externalAnatomyAttached=false;
buildExternalAnatomy(THREE,externalAnatomyRoot,"rest-medium");
let activeLayer="skin";
let partsBoneView=false,partsHideMain=true,partsLegacyRemoved=false,partsTool="select",partsBrushRadius=.012,selectedPartMesh=null;
let rotateObjectMode=false,rotateObjectDrag=null;
const selectMoveButton=$("#control-select-move"),eraserToggleButton=$("#control-eraser-toggle");
const controlCentreBrush=$("#control-centre-brush"),controlCentreBrushValue=$("#control-centre-brush-value");
function getActiveControlCentreBrush(){
 if(activeSection==="parts"){
  if(partsTool==="paint")return $("#parts-paint-brush");
  if(partsTool==="erase")return eraserBrush;
 }else if((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"){
  if(modelEditTool==="paint")return $("#parts-paint-brush");
  if(modelEditTool==="erase")return $("#model-eraser-brush");
 }
 return null;
}
function syncControlCentreBrush(){
 if(!controlCentreBrush)return;
 const target=getActiveControlCentreBrush(),label=$("#control-centre-brush-label");
 controlCentreBrush.disabled=!target;
 if(target){
  controlCentreBrush.min=target.min||"0.003";controlCentreBrush.max=target.max||"0.060";controlCentreBrush.step=target.step||"0.001";
  controlCentreBrush.value=target.value;
  if(label)label.textContent=(activeSection==="parts"?partsTool:modelEditTool)==="paint"?"Paint brush size":"Eraser brush size";
  if(controlCentreBrushValue)controlCentreBrushValue.textContent=(Number(target.value)*1000).toFixed(0)+" mm";
 }else{
  if(label)label.textContent="Brush size · select Paint or Eraser";
  if(controlCentreBrushValue)controlCentreBrushValue.textContent="—";
 }
}
controlCentreBrush?.addEventListener("input",()=>{
 const target=getActiveControlCentreBrush();if(!target)return;
 target.value=controlCentreBrush.value;
 target.dispatchEvent(new Event("input",{bubbles:true}));
 if(controlCentreBrushValue)controlCentreBrushValue.textContent=(Number(target.value)*1000).toFixed(0)+" mm";
});
function syncControlCentreModes(){
 const supported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");
 const tool=activeSection==="parts"?partsTool:modelEditTool;
 if(selectMoveButton){selectMoveButton.disabled=!supported;selectMoveButton.setAttribute("aria-pressed",String(supported&&tool==="move"));selectMoveButton.textContent=tool==="move"?"Move Item: On":"Select Item / Move";}
 if(eraserToggleButton){eraserToggleButton.disabled=!supported;const on=supported&&tool==="erase";eraserToggleButton.setAttribute("aria-pressed",String(on));eraserToggleButton.textContent=on?"Eraser: On":"Eraser: Off";}
 const paintButton=$("#control-paint-toggle");if(paintButton){const paintSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const paintOn=paintSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="paint";paintButton.disabled=!paintSupported;paintButton.setAttribute("aria-pressed",String(paintOn));paintButton.textContent=paintOn?"Paint Brush: On":"Paint Brush: Off";paintButton.title=paintSupported?"Toggle surface painting":"Open Parts & Apparel and select a Male or Female body to paint skin";}
 const paintTriangleButton=$("#control-paint-triangle");if(paintTriangleButton){const paintSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const paintOn=paintSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="paint-face";paintTriangleButton.disabled=!paintSupported;paintTriangleButton.setAttribute("aria-pressed",String(paintOn));paintTriangleButton.textContent=paintOn?"Paint Triangle: On":"Paint Triangle: Off";}
 const deleteTriangleButton=$("#control-delete-triangle");if(deleteTriangleButton){const deleteSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const deleteOn=deleteSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="delete-face";deleteTriangleButton.disabled=!deleteSupported;deleteTriangleButton.setAttribute("aria-pressed",String(deleteOn));deleteTriangleButton.textContent=deleteOn?"Delete Triangle: On":"Delete Triangle: Off";deleteTriangleButton.title=deleteSupported?"Tap one mesh triangle to remove only that face":"Open a Male or Female Skin layer, or Parts & Apparel, to delete triangles";}
 syncControlCentreBrush();
}
function setControlCentreTool(tool){
 if(tool==="erase"){eraserRotateView=false;controls.enableRotate=false;if(rotateViewButton){rotateViewButton.textContent="Rotate View: Off";rotateViewButton.setAttribute("aria-pressed","false");}}
 if(activeSection==="parts"){
  partsTool=tool;
  if(partsToolSelect){partsToolSelect.value=tool;partsToolSelect.dispatchEvent(new Event("change",{bubbles:true}));}
  else canvas.style.cursor=tool==="move"?"grab":tool==="erase"?"crosshair":"pointer";
 }else if((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"){
  if(tool==="erase"){
   $("#model-eraser-activate")?.click();
   eraserRotateView=false;controls.enableRotate=false;
   if(rotateViewButton){rotateViewButton.textContent="Rotate View: Off";rotateViewButton.setAttribute("aria-pressed","false");}
  }else{
   $("#model-eraser-deactivate")?.click();
   modelEditTool=tool;
   const picker=$("#model-edit-tool");if(picker)picker.value=tool;
   canvas.style.cursor=tool==="move"?"grab":tool==="paint"||tool==="paint-face"||tool==="delete-face"?"crosshair":"pointer";
   const status=$("#model-edit-status");if(status)status.textContent=tool==="move"?"Move active. Tap a component, then drag it in the viewer.":tool==="paint"?"Paint active. Brush over the skin surface using the selected skin tone.":tool==="paint-face"?"Single-triangle paint active. Tap one triangle to apply the selected colour.":tool==="delete-face"?"Single-triangle delete active. Tap one triangle to remove only that face.":"Tap a skin component to select it.";
  }
 }
 syncControlCentreModes();
}
selectMoveButton?.addEventListener("click",()=>setControlCentreTool((activeSection==="parts"?partsTool:modelEditTool)==="move"?"select":"move"));
$("#control-paint-toggle")?.addEventListener("click",()=>{if(activeSection==="parts")setControlCentreTool(partsTool==="paint"?"select":"paint");else if((activeSection==="male"||activeSection==="female")&&activeLayer==="skin")setControlCentreTool(modelEditTool==="paint"?"select":"paint");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to paint.";return;}});
$("#control-paint-triangle")?.addEventListener("click",()=>{const current=activeSection==="parts"?partsTool:modelEditTool;if(activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"))setControlCentreTool(current==="paint-face"?"select":"paint-face");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to paint one triangle.";return;}});
$("#control-paint-colour")?.addEventListener("input",event=>{event.target.dataset.userSelected="true";const status=$("#control-centre-status");if(status)status.textContent="Paint colour selected: "+event.target.value.toUpperCase()+". Choose Paint Triangle or Paint Brush, then tap or brush the model.";});
$("#control-delete-triangle")?.addEventListener("click",()=>{const current=activeSection==="parts"?partsTool:modelEditTool;if(activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"))setControlCentreTool(current==="delete-face"?"select":"delete-face");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to delete a triangle.";return;}});
$("#control-save-new")?.addEventListener("click",()=>{if(activeSection==="male"||activeSection==="female"){const name=$("#model-save-name");if(!(name?.value||"").trim()){name?.focus();name?.scrollIntoView({behavior:"smooth",block:"center"});$("#control-centre-status").textContent="Enter a model name, then tap Save New Part / Model again.";return;}$("#model-save")?.click();return;}if(activeSection==="parts"){const partName=$("#parts-new-part-name"),versionName=$("#parts-save-name");if(partName?.value.trim())$("#parts-save-new-part")?.click();else if(versionName?.value.trim())$("#parts-save")?.click();else{partName?.focus();partName?.scrollIntoView({behavior:"smooth",block:"center"});$("#control-centre-status").textContent="Enter a name for the new part or saved version first.";}}else{$("#control-centre-status").textContent="Choose a Male/Female model or Parts & Apparel item to save.";}});
eraserToggleButton?.addEventListener("click",()=>{
 const current=activeSection==="parts"?partsTool:modelEditTool;
 if(current==="erase"){
  if(activeSection==="parts"){partsTool="select";partsToolSelect&&(partsToolSelect.value="select",partsToolSelect.dispatchEvent(new Event("change",{bubbles:true})));}
  else $("#model-eraser-deactivate")?.click();
 }else setControlCentreTool("erase");
 syncControlCentreModes();
});

function controlCentreUndo(){
 const state=eraserUndoStack.pop();if(!state){const status=$("#control-centre-status");if(status)status.textContent="There are no erased-area changes to undo.";return;}
 eraserRedoStack.push(captureEraserState(state.mesh,!!state.geometry));restoreEraserState(state);
 const status=$("#control-centre-status");if(status)status.textContent="Last erased-area change undone.";
}
function controlCentreRedo(){
 const state=eraserRedoStack.pop();if(!state){const status=$("#control-centre-status");if(status)status.textContent="There are no erased-area changes to redo.";return;}
 eraserUndoStack.push(captureEraserState(state.mesh,!!state.geometry));restoreEraserState(state);
 const status=$("#control-centre-status");if(status)status.textContent="Erased-area change restored.";
}
function controlCentreReset(){
 const editableMeshes=getCurrentEditableMeshes();
 const mesh=editableMeshes.includes(selectedPartMesh)?selectedPartMesh:editableMeshes[0];
 if(!mesh){const status=$("#control-centre-status");if(status)status.textContent="Select a model or component before resetting erased areas.";return;}
 ensurePartsBase(mesh);eraserUndoStack.push(captureEraserState(mesh));eraserRedoStack=[];
 mesh.userData.partsErasedFaces.clear();mesh.userData.partsHiddenFaces.clear();
 rebuildPartsGeometry(mesh);selectPartsMesh(mesh);
 const status=$("#control-centre-status");if(status)status.textContent="All erased and hidden areas restored for the selected component.";
}
function controlCentreResetPaint(){
 const meshes=getCurrentEditableMeshes();let changed=0;
 for(const mesh of meshes){
  const base=mesh.userData.partsBaseGeometry,baseColor=base?.getAttribute("color"),baseMask=mesh.userData.partsBasePaintMask;
  if(!baseColor||!baseMask||!baseMask.some(value=>value))continue;
  eraserUndoStack.push(captureEraserState(mesh,true));if(eraserUndoStack.length>40)eraserUndoStack.shift();eraserRedoStack=[];
  const tone=new THREE.Color(mesh.userData.paintBaseTone||"#c9917c");
  for(let i=0;i<baseMask.length;i++)if(baseMask[i]){baseColor.array[i*3]=Math.round(tone.r*255);baseColor.array[i*3+1]=Math.round(tone.g*255);baseColor.array[i*3+2]=Math.round(tone.b*255);}
  baseColor.needsUpdate=true;baseMask.fill(0);delete mesh.userData.lastPaintTone;rebuildPartsGeometry(mesh);changed++;
 }
 const status=$("#control-centre-status");if(status)status.textContent=changed?"Reset painted triangles on "+changed+" editable mesh component(s). Undo restores the previous colours.":"There are no painted triangles to reset.";
}
$("#control-reset-paint")?.addEventListener("click",controlCentreResetPaint);
$("#control-undo")?.addEventListener("click",controlCentreUndo);
$("#control-redo")?.addEventListener("click",controlCentreRedo);
$("#control-reset-erased")?.addEventListener("click",controlCentreReset);
eraserBrush?.addEventListener("input",()=>{partsBrush.value=eraserBrush.value;$("#eraser-brush-value").textContent=(Number(eraserBrush.value)*1000).toFixed(0)+" mm";$("#parts-brush-value").textContent=$("#eraser-brush-value").textContent;});
eraserModeSelect?.addEventListener("change",()=>{eraserMode=eraserModeSelect.value;partsTool="erase";if(partsToolSelect)partsToolSelect.value="erase";canvas.style.cursor="crosshair";$("#eraser-status").textContent=eraserMode==="hide"?"Hide mode: brush strokes temporarily hide surface areas; Reset restores them.":"Remove mode: brush strokes permanently remove triangles from this working copy; Undo can restore them.";});
// The default Remove option must activate the brush immediately; otherwise users must toggle modes once before the first stroke.
if(eraserModeSelect){eraserMode=eraserModeSelect.value||"remove";partsTool="erase";canvas.style.cursor="crosshair";$("#eraser-status").textContent=eraserMode==="hide"?"Hide mode: brush strokes temporarily hide surface areas; Reset restores them.":"Remove mode: brush strokes permanently remove triangles from this working copy; Undo can restore them."; }
$("#eraser-symmetry")?.addEventListener("change",e=>{eraserSymmetry=e.target.checked;});
$("#eraser-soft-edges")?.addEventListener("change",e=>{eraserSoftEdges=e.target.checked;});
$("#eraser-wireframe")?.addEventListener("change",e=>{eraserWireframe=e.target.checked;getPartsMeshes().forEach(mesh=>{const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];mats.forEach(mat=>{if(mat)mat.wireframe=eraserWireframe;});});});


partsComponentSelect?.addEventListener("change",()=>{const meshes=getPartsMeshes();selectPartsMesh(meshes[Number(partsComponentSelect.value)]||null);});
populateCombineSelect();populateCreatedParts();populateBodyComponents();const refreshSavedPartFilters=()=>{populateCreatedParts();populateBodyComponents();};partsCreatedCategoryFilter?.addEventListener("change",refreshSavedPartFilters);partsCreatedSexFilter?.addEventListener("change",refreshSavedPartFilters);
$("#parts-duplicate")?.addEventListener("click",duplicateSelectedPart);
$("#parts-connect")?.addEventListener("click",connectSelectedParts);
$("#parts-remove-from-assembly")?.addEventListener("click",removeSelectedFromAssembly);
$("#parts-save-new-part")?.addEventListener("click",saveCombinedPart);
partsWeldButton?.addEventListener("click",weldSelectedAssembly);
$("#control-weld-mesh")?.addEventListener("click",()=>{
 if(activeSection!=="parts")$("#parts-tab")?.click();
 partsWeldButton?.click();
});
$("#parts-load-created-part")?.addEventListener("click",loadCreatedPart);
$("#parts-save-body-component")?.addEventListener("click",saveSelectedBodyComponent);
$("#parts-load-body-component")?.addEventListener("click",loadSelectedBodyComponent);
partsOverallScale?.addEventListener("input",()=>{const root=getPartsRoot();if(!root)return;root.scale.setScalar(Number(partsOverallScale.value));$("#parts-overall-scale-value").textContent=root.scale.x.toFixed(2)+"×";});
partsTransformInputs.forEach(input=>input.addEventListener("input",()=>{
 if(!selectedPartMesh)return;const type=input.dataset.partTransform,axis=input.dataset.axis,value=Number(input.value);
 if(type==="position")selectedPartMesh.position[axis]=value;
 if(type==="rotation")selectedPartMesh.rotation[axis]=THREE.MathUtils.degToRad(value);
 if(type==="scale")selectedPartMesh.scale[axis]=value;
 const output=$("#"+input.id+"-value");if(output)output.textContent=type==="rotation"?Math.round(value)+"°":value.toFixed(3);
}));
modelTransformInputs.forEach(input=>input.addEventListener("input",()=>{
 if(!selectedPartMesh)return;const type=input.dataset.modelTransform,axis=input.dataset.axis,value=Number(input.value);
 if(type==="position")selectedPartMesh.position[axis]=value;
 if(type==="rotation")selectedPartMesh.rotation[axis]=THREE.MathUtils.degToRad(value);
 if(type==="scale")selectedPartMesh.scale.setScalar(value);
 selectedPartMesh.updateMatrixWorld(true);const output=$("#"+input.id+"-value");if(output)output.textContent=type==="rotation"?Math.round(value)+"°":type==="scale"?value.toFixed(2)+"×":value.toFixed(3);
}));
modelEditComponent?.addEventListener("change",()=>{const mesh=getCurrentEditableMeshes()[Number(modelEditComponent.value)];if(mesh)selectPartsMesh(mesh);});
$("#model-edit-tool")?.addEventListener("change",event=>{modelEditTool=event.target.value;canvas.style.cursor=modelEditTool==="move"?"grab":"default";const status=$("#model-edit-status");if(status)status.textContent=modelEditTool==="move"?"Drag a selected component to reposition it.":"Tap a skin component to select it.";syncControlCentreModes();} );
$("#model-edit-reset")?.addEventListener("click",()=>{if(!selectedPartMesh)return;const rest=selectedPartMesh.userData.modelEditRestTransform;if(rest){selectedPartMesh.position.copy(rest.position);selectedPartMesh.rotation.copy(rest.rotation);selectedPartMesh.scale.copy(rest.scale);selectedPartMesh.updateMatrixWorld(true);syncPartTransformControls();$("#model-edit-status").textContent="Selected component restored to its original transform.";} });
$("#model-edit-select")?.addEventListener("click",()=>{modelEditTool="select";const tool=$("#model-edit-tool");if(tool)tool.value="select";canvas.style.cursor="default";$("#model-edit-status").textContent="Tap the model surface to select a component.";} );
$("#model-eraser-mode")?.addEventListener("change",event=>{eraserMode=event.target.value;const status=$("#model-eraser-status");if(status)status.textContent=eraserMode==="hide"?"Hide mode selected. Activate the eraser and brush over the surface.":"Remove mode selected. Activate the eraser and brush over the surface.";} );
$("#model-eraser-brush")?.addEventListener("input",event=>{const value=Number(event.target.value);$("#model-eraser-brush-value").textContent=(value*1000).toFixed(0)+" mm";});
$("#model-eraser-symmetry")?.addEventListener("change",event=>{eraserSymmetry=event.target.checked;});
$("#model-eraser-soft-edges")?.addEventListener("change",event=>{eraserSoftEdges=event.target.checked;});
$("#model-eraser-activate")?.addEventListener("click",()=>{if(!getCurrentEditableMeshes().length){$("#model-eraser-status").textContent="Choose the Skin layer first. No skin mesh is available to erase.";return;}modelEditTool="erase";eraserMode=$("#model-eraser-mode").value;eraserSymmetry=$("#model-eraser-symmetry").checked;eraserSoftEdges=$("#model-eraser-soft-edges").checked;canvas.style.cursor="crosshair";$("#model-eraser-status").textContent="Eraser active. Brush over the model surface; switch to Editing to select or move components.";syncControlCentreModes();} );
$("#model-eraser-deactivate")?.addEventListener("click",()=>{modelEditTool="select";const tool=$("#model-edit-tool");if(tool)tool.value="select";canvas.style.cursor="default";$("#model-eraser-status").textContent="Eraser finished. Your surface changes remain in the current model preview.";syncControlCentreModes();} );
function syncPartsViewButtons(){
 if(partsRemoveMainButton){partsRemoveMainButton.setAttribute("aria-pressed",String(partsHideMain));partsRemoveMainButton.textContent=partsHideMain?"Restore main model":"Remove main model";}
 if(partsSkeletonButton){partsSkeletonButton.setAttribute("aria-pressed",String(partsBoneView));partsSkeletonButton.textContent=partsBoneView?"Hide parts skeleton":"Parts skeleton";}
}


partsJointAngle?.addEventListener("input",()=>{
 const list=maleJoints[partsJointSelect.value]||[],axis=partsJointAxis.value,value=THREE.MathUtils.degToRad(Number(partsJointAngle.value));
 list.forEach(pivot=>pivot.rotation[axis]=value);$("#parts-joint-angle-value").textContent=partsJointAngle.value+"°";
});
partsJointSelect?.addEventListener("change",()=>{partsJointAngle.value=0;partsJointAngle.dispatchEvent(new Event("input"));});
partsJointAxis?.addEventListener("change",()=>{partsJointAngle.value=0;partsJointAngle.dispatchEvent(new Event("input"));});
$("#parts-save")?.addEventListener("click",savePartsVersion);
$("#parts-load")?.addEventListener("click",loadPartsVersion);
populatePartsSaves();
window.__optimumPartsEditor={
 state:()=>{const root=getPartsRoot(),meshes=getPartsMeshes(root);root?.updateWorldMatrix(true,false);const bodyEditState=isMainBodyPartsTarget()?(()=>{const sources=partsTargetSelect.value==="male-body"?(maleBodyModelId==="base-male-v1"?(malePosingBody?.visibleMeshes||[]):maleBodyModelId==="male-overlay-v1"?(maleOverlayVariant?.visibleMeshes()||[]):(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[])):femaleBodyModelId==="base-female-v1"?(femalePosingBody?.visibleMeshes||[]):femaleBodyModelId==="female-overlay-v1"?(femaleOverlayVariant?.visibleMeshes()||[]):(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]),copies=sources.filter(source=>modelEditCopies.has(source));return{sourceMeshes:sources.length,copyMeshes:copies.length,geometryIndependent:copies.every(source=>source.geometry!==modelEditCopies.get(source).geometry),skeletonShared:copies.every(source=>source.skeleton===modelEditCopies.get(source).skeleton),originalsHidden:copies.every(source=>source.visible===false),paintedMeshes:copies.filter(source=>modelEditCopies.get(source)?.userData?.paintMask).length,paintedVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.userData?.paintMask?.reduce((total,value)=>total+value,0)||0),0),paintTone:copies.map(source=>modelEditCopies.get(source)?.userData?.lastPaintTone).find(Boolean)||null};})():null;return{target:partsTargetSelect?.value||null,tool:partsTool,meshCount:meshes.length,maleModelVisible:!!maleRoot.visible,femaleModelVisible:!!femaleRoot.visible,femalePartsRootVisible:!!femalePartsRoot.visible,bodyEditState,extractedMeshes:meshes.filter(mesh=>mesh.userData?.extractedSurface||mesh.userData?.restoredBodyComponentName).map(mesh=>({name:mesh.name,skinned:mesh.isSkinnedMesh===true,boneCount:mesh.skeleton?.bones?.length||0,vertices:mesh.geometry?.getAttribute("position")?.count||0,worldSample:(()=>{const position=mesh.geometry?.getAttribute("position");if(!position)return[];mesh.updateWorldMatrix(true,false);mesh.skeleton?.update();const sampleCount=Math.min(64,position.count),indices=Array.from({length:sampleCount},(_,i)=>sampleCount===1?0:Math.round(i*(position.count-1)/(sampleCount-1)));return indices.map(index=>mesh.localToWorld(mesh.getVertexPosition?mesh.getVertexPosition(index,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,index)).toArray());})(),boneSample:(()=>{mesh.skeleton?.update();return(mesh.skeleton?.bones||[]).map((bone,index)=>({name:bone.name,index,position:bone.getWorldPosition(new THREE.Vector3()).toArray()})).filter(bone=>/shoulder|humer|upper.?arm|clavicle/i.test(bone.name)).slice(0,12);})()})),poseState:window.__optimum3DPoseState||null,selectedName:selectedPartMesh?.name||null,selectedScale:selectedPartMesh?.scale?.toArray?.()||null,selectedPosition:selectedPartMesh?.position?.toArray?.()||null,eraserDebug:window.__optimumEraserDebug||null,erasedFaces:selectedPartMesh?[...(selectedPartMesh.userData.partsErasedFaces||[])].length:0,rootScale:root?.scale?.toArray?.()||null,rootWorldPosition:root?.getWorldPosition?.(new THREE.Vector3()).toArray()||null,selectedWorldCenter:(()=>{if(!selectedPartMesh)return null;selectedPartMesh.updateWorldMatrix(true,false);if(!selectedPartMesh.geometry.boundingBox)selectedPartMesh.geometry.computeBoundingBox();const center=selectedPartMesh.geometry.boundingBox?.getCenter(new THREE.Vector3())||new THREE.Vector3();return selectedPartMesh.localToWorld(center).toArray();})(),boneView:partsBoneView,hideMain:partsHideMain,neutralBaseVisible:false,visibleSkeleton:(()=>{const names=[];maleRoot.traverse(o=>{if(o.userData?.skeletonLayer&&o.visible)names.push(o.name);});return names;})(),visibleSkin:(()=>{let count=0;maleRoot.traverse(o=>{if(o.userData?.skinLayer&&o.visible&&!o.userData?.legacyAnatomyPart)count++;});return count;})(),legacySource:maleRoot.userData.legacyAverageSource||null,legacyVisible:legacyAnatomyRoot.visible,legacyEffectivelyVisible:(()=>{for(let node=legacyAnatomyRoot;node;node=node.parent)if(!node.visible)return false;return true;})(),externalVisible:externalAnatomyRoot.visible,legacySkinnedCount:getPartsMeshes(legacyAnatomyRoot).filter(mesh=>mesh.isSkinnedMesh).length,legacyMaterials:getPartsMeshes(legacyAnatomyRoot).map(mesh=>{const material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;return{name:mesh.name,skinned:mesh.isSkinnedMesh===true,type:material?.type||null,color:material?.color?.getHexString?.()||null,emissive:material?.emissive?.getHexString?.()||null,emissiveIntensity:material?.emissiveIntensity??0,hasBaseMap:!!material?.map,depthTest:material?.depthTest,castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow};})};},
 pickPoint:(region="default")=>{if(!selectedPartMesh)return null;const geometry=selectedPartMesh.geometry,position=geometry.getAttribute("position"),index=geometry.getIndex();selectedPartMesh.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);const rect=canvas.getBoundingClientRect(),raycaster=new THREE.Raycaster(),faceCount=(index?.count||position.count)/3,stride=Math.max(1,Math.floor(faceCount/1200));const readVertex=vertex=>selectedPartMesh.getVertexPosition?selectedPartMesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex);let candidates=[];const box=geometry.boundingBox||geometry.computeBoundingBox()||geometry.boundingBox;if(region==="shoulder"&&box){const size=box.getSize(new THREE.Vector3()),target=selectedPartMesh.localToWorld(new THREE.Vector3(box.min.x+size.x*.72,box.min.y+size.y*.86,box.min.z+size.z*.82));for(let face=0;face<faceCount;face+=stride){const a=index?index.getX(face*3):face*3,b=index?index.getX(face*3+1):face*3+1,c=index?index.getX(face*3+2):face*3+2,point=readVertex(a).add(readVertex(b)).add(readVertex(c)).multiplyScalar(1/3);selectedPartMesh.localToWorld(point);if(point.z<target.z-size.z*.18)continue;candidates.push({face,point,distance:point.distanceToSquared(target)});}candidates.sort((a,b)=>a.distance-b.distance);}else{for(let face=0;face<faceCount;face+=stride){const a=index?index.getX(face*3):face*3,b=index?index.getX(face*3+1):face*3+1,c=index?index.getX(face*3+2):face*3+2,point=readVertex(a).add(readVertex(b)).add(readVertex(c)).multiplyScalar(1/3);selectedPartMesh.localToWorld(point);candidates.push({face,point,distance:face});}}for(const candidate of candidates){const ndc=candidate.point.clone().project(camera),x=rect.left+(ndc.x+1)*rect.width/2,y=rect.top+(1-ndc.y)*rect.height/2;if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)continue;raycaster.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),camera);if(raycaster.intersectObject(selectedPartMesh,false).length)return{x,y,hit:true,face:candidate.face,region};}return null;},
 stlPartState:()=>{const target=partsTargetSelect?.value||null,root=target?.startsWith("stl-female-")?femalePartsRoot:externalAnatomyRoot,mesh=root.children.find(object=>object.userData?.stlPart);return{target,loaded:!!mesh,visible:!!mesh?.visible,sourceFormat:mesh?.userData?.sourceFormat||null,triangleCount:mesh?.userData?.triangleCount||0,name:mesh?.name||null,sex:mesh?.userData?.stlSex||null,folder:mesh?.userData?.stlFolder||null,scale:mesh?.scale?.toArray?.()||null};},
 femaleSTLBindingState:()=>{const mesh=femalePartsRoot.children.find(object=>object.isSkinnedMesh),sources=(femalePosingBody?.visibleMeshes||[]).filter(object=>object.isSkinnedMesh),source=sources.sort((a,b)=>b.geometry.getAttribute("position").count-a.geometry.getAttribute("position").count)[0];return{loaded:!!mesh,skinBound:!!mesh?.userData?.skinBound,sharesApprovedRig:!!mesh?.skeleton&&mesh.skeleton===source?.skeleton,boneCount:mesh?.skeleton?.bones?.length||0,vertexCount:mesh?.geometry?.getAttribute("position")?.count||0,skinIndexCount:mesh?.geometry?.getAttribute("skinIndex")?.count||0,transfer:mesh?.userData?.skinTransfer||null,pending:pendingFemaleAnatomy,bindingError:femaleSTLBindingError};},
};

function resize(){const rect=canvas.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height);renderer?.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
const observer=new ResizeObserver(resize);observer.observe(canvas);window.addEventListener("resize",resize,{passive:true});
window.__optimumRendererDebug={available:!!renderer,error:graphicsError?.message||null,calls:0,triangles:0,canvasWidth:canvas.width,canvasHeight:canvas.height};
let lastRenderTime=0;
function animate(timestamp=0){requestAnimationFrame(animate);if(reducedGraphics&&timestamp-lastRenderTime<33)return;lastRenderTime=timestamp;controls.update();if(renderer){try{renderer.render(scene,camera);}catch(error){graphicsError=error;renderer=null;console.error("3D render failed:",error);setStatus("3D graphics unavailable",true);$("#view-hint").textContent=error?.message||String(error);}}window.__optimumRendererDebug={available:!!renderer,error:graphicsError?.message||null,calls:renderer?.info?.render?.calls||0,triangles:renderer?.info?.render?.triangles||0,canvasWidth:canvas.width,canvasHeight:canvas.height};}
resize();animate();void loadMaleModel();
(()=>{
 const tabs=[...document.querySelectorAll(".tab")],panel=$("#editor-panel"),label=$("#view-label"),hint=$("#view-hint"),rigPanel=document.querySelector('.panel[aria-label="Skeleton pose controls"]'),placeholder=$("#other-placeholder"),title=$("#other-title"),description=$("#other-description");
 const copy={parts:["External anatomy · parts & apparel","Choose a replaceable male external-anatomy assembly. The selected preset uses the same dedicated pelvic mount so sizes can be exchanged without changing the base model."]};

  // Staging scene composer: each staged model is a detached, independently
  // skinned clone. Geometry is shared read-only to keep iPhone memory use down.
  const stagingPanel=document.createElement("aside");
  stagingPanel.id="staging-panel";stagingPanel.className="panel";stagingPanel.setAttribute("aria-label","Staging scene controls");stagingPanel.hidden=true;
  stagingPanel.innerHTML=`
   <h3>STAGING · SCENE COMPOSER</h3>
   <div class="group"><strong>Add a model</strong><label class="note" for="stage-model-choice">Model to add</label><select id="stage-model-choice"><option value="male">Current male model</option><option value="female">Current female model</option></select><button class="action primary" id="stage-add-model" type="button">Add model to scene</button><p class="note">Choose the model/skin on its Male or Female tab first. Saved models can be staged when their body skin is loaded in the editor.</p></div>
   <div class="group"><strong>Add a saved part</strong><label class="note" for="stage-part-choice">Created part</label><select id="stage-part-choice"><option value="">No saved parts yet</option></select><button class="action" id="stage-add-part" type="button">Add part to scene</button><p class="note">Adds a saved welded part as its own movable object. Parts do not use the model pose controls.</p></div>
   <div class="group"><strong>Scene models</strong><label class="note" for="stage-model-list">Select a model</label><select id="stage-model-list"><option value="">No models in scene</option></select><div class="button-row"><button class="action" id="stage-remove-model" type="button">Remove selected</button><button class="action" id="stage-frame-scene" type="button">Frame scene</button></div></div>
   <div class="group"><strong>Move selected model</strong><div class="placement-grid"><label class="placement-control">Left / right <output id="stage-x-value">0.00</output><input id="stage-x" type="range" min="-2.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Forward / back <output id="stage-z-value">0.00</output><input id="stage-z" type="range" min="-2.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Height <output id="stage-y-value">0.00</output><input id="stage-y" type="range" min="-0.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Scale <output id="stage-scale-value">1.00</output><input id="stage-scale" type="range" min="0.5" max="1.8" step="0.01" value="1"></label></div><p class="note">You can also touch and drag a model in the viewing window to reposition it.</p></div>
   <div class="group"><strong>Selected model pose</strong><label class="note" for="stage-joint">Joint group</label><select id="stage-joint"><option value="shoulders">Shoulders · both</option><option value="elbows">Elbows · both</option><option value="wrists">Wrists · both</option><option value="hips">Hips · both</option><option value="knees">Knees · both</option><option value="ankles">Ankles · both</option><option value="spine">Spine</option><option value="neck">Neck</option><option value="pelvis">Pelvis</option></select><label class="note" for="stage-axis">Rotation axis</label><select id="stage-axis"><option value="x">X · flex / extend</option><option value="y">Y · turn</option><option value="z">Z · side movement</option></select><input id="stage-angle" type="range" min="-100" max="100" value="0" step="1"><div class="range-row"><span>-100°</span><strong id="stage-angle-value">0°</strong><span>+100°</span></div><div class="button-row"><button class="action" id="stage-neutral-pose" type="button">Neutral pose</button><button class="action" id="stage-copy-pose" type="button">Copy editor pose</button></div></div>
   <div class="group"><strong>Save / load scene</strong><label class="note" for="stage-scene-name">Scene name</label><input id="stage-scene-name" type="text" maxlength="48" placeholder="Name this scene"><button class="action primary" id="stage-save-scene" type="button">Save scene on this device</button><label class="note" for="stage-scene-list">Saved scenes</label><select id="stage-scene-list"><option value="">No saved scenes yet</option></select><button class="action" id="stage-load-scene" type="button">Load selected scene</button><p class="stage-status" id="stage-status" role="status" aria-live="polite">Add male and female models to start building a scene.</p></div>`;
  panel.append(stagingPanel);
  const stageItems=[];let stageSelected=null,stageDrag=null,stageBox=null;
  const stagePartChoice=document.getElementById("stage-part-choice");
  const stageCreatedParts=()=>{try{const rows=JSON.parse(localStorage.getItem("optimum-3d-editor-created-parts-v1")||"[]");return Array.isArray(rows)?rows.filter(row=>Array.isArray(row.geometry?.positions)&&row.geometry.positions.length>=9&&row.geometry.positions.length%9===0):[];}catch(_){return[];}};
  const stageRefreshParts=()=>{const previous=stagePartChoice.value;stagePartChoice.innerHTML="";const rows=stageCreatedParts();const empty=document.createElement("option");empty.value="";empty.textContent=rows.length?"Choose a created part":"No saved parts yet";stagePartChoice.append(empty);rows.forEach((part,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=(part.name||"Unnamed part")+" · "+(part.category||"Body Parts");stagePartChoice.append(option);});if([...stagePartChoice.options].some(option=>option.value===previous))stagePartChoice.value=previous;};
  const stageProfilesKey="optimum-3d-editor-model-profiles-v1",stageScenesKey="optimum-3d-editor-scenes-v1";
  // One-time cleanup: remove saved profiles/scenes that depend on retired model presets.
  const retiredMaleModels=new Set(["free-rigged-male-v1","male-body-v1","male-overlay-v1"]);
  const retiredFemaleModels=new Set(["female-anatomy-highpoly-v1","sexy-girl-v1","female-overlay-v1"]);
  const retiredModel=(sex,id)=>sex==="female"?retiredFemaleModels.has(id):retiredMaleModels.has(id);
  try{
   const savedProfiles=JSON.parse(localStorage.getItem(stageProfilesKey)||"[]");
   if(Array.isArray(savedProfiles))localStorage.setItem(stageProfilesKey,JSON.stringify(savedProfiles.filter(profile=>!retiredModel(profile?.section,profile?.bodyModelId))));
   const savedScenes=JSON.parse(localStorage.getItem(stageScenesKey)||"[]");
   if(Array.isArray(savedScenes)){
    const cleaned=savedScenes.map(scene=>({...scene,items:(scene.items||[]).filter(item=>!retiredModel(item?.sex,item?.modelId))})).filter(scene=>scene.items.length>0);
    localStorage.setItem(stageScenesKey,JSON.stringify(cleaned));
   }
  }catch(error){console.warn("Retired model data cleanup could not complete:",error);}

  const stageStatus=document.getElementById("stage-status");
  const stageProfiles=()=>{try{const value=JSON.parse(localStorage.getItem(stageProfilesKey)||"[]");return Array.isArray(value)?value:[];}catch(_){return[];}};
  const stageScenes=()=>{try{const value=JSON.parse(localStorage.getItem(stageScenesKey)||"[]");return Array.isArray(value)?value:[];}catch(_){return[];}};
  const stageMapClone=source=>{
   const clone=source.clone(true),sourceNodes=[],cloneNodes=[];
   source.traverse(node=>sourceNodes.push(node));clone.traverse(node=>cloneNodes.push(node));
   const map=new Map(sourceNodes.map((node,index)=>[node,cloneNodes[index]]));
   sourceNodes.forEach((node,index)=>{const copy=cloneNodes[index];if(node.isSkinnedMesh&&node.skeleton){const bones=node.skeleton.bones.map(bone=>map.get(bone)).filter(Boolean);if(bones.length===node.skeleton.bones.length){const skeleton=new THREE.Skeleton(bones,node.skeleton.boneInverses.map(matrix=>matrix.clone()));copy.bind(skeleton,node.bindMatrix.clone());copy.bindMode=node.bindMode;}}});
   return{root:clone,map};
  };
  const stageCurrentRoot=sex=>sex==="female"?femaleRoot:maleRoot;
  const stageCurrentId=sex=>sex==="female"?femaleBodyModelId:maleBodyModelId;
  const stagePivots=sex=>sex==="female"?femalePivots:malePivots;
  const stageSelect=document.getElementById("stage-model-list");
  const stageControls={x:document.getElementById("stage-x"),y:document.getElementById("stage-y"),z:document.getElementById("stage-z"),scale:document.getElementById("stage-scale")};
  const stageOutputs={x:document.getElementById("stage-x-value"),y:document.getElementById("stage-y-value"),z:document.getElementById("stage-z-value"),scale:document.getElementById("stage-scale-value")};
  const stageRefresh=()=>{
   stageSelect.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=stageItems.length?"Choose a scene model":"No models in scene";stageSelect.append(empty);
   stageItems.forEach((item,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=(item.sex==="female"?"Female · ":"Male · ")+item.name;stageSelect.append(option);});
   if(stageSelected){stageSelect.value=String(stageItems.indexOf(stageSelected));}else stageSelect.value="";
   stageSyncControls();
  };
  const stageSyncControls=()=>{
   const item=stageSelected,disabled=!item;
   Object.values(stageControls).forEach(input=>input.disabled=disabled);
   for(const key of ["x","y","z","scale"]){const value=item?(key==="scale"?item.root.scale.x:item.root.position[key]):(key==="scale"?1:0);stageControls[key].value=String(value);stageOutputs[key].textContent=Number(value).toFixed(2);}
   const poseDisabled=disabled||item.kind==="part";
   document.getElementById("stage-angle").disabled=poseDisabled;
   document.getElementById("stage-joint").disabled=poseDisabled;document.getElementById("stage-axis").disabled=poseDisabled;
   document.getElementById("stage-neutral-pose").disabled=poseDisabled;document.getElementById("stage-copy-pose").disabled=poseDisabled;
  };
  const stageSelectItem=item=>{stageSelected=item||null;stageItems.forEach(entry=>entry.root.traverse(node=>{if(node.material&&node.material.emissive&&node.userData.stageOriginalEmissive!==undefined)node.material.emissive.setHex(node.userData.stageOriginalEmissive);}));if(stageBox){scene.remove(stageBox);stageBox.geometry.dispose();stageBox.material.dispose();stageBox=null;}if(item){stageBox=new THREE.BoxHelper(item.root,0x65b4ff);scene.add(stageBox);}stageRefresh();};
  const stageApplyProfile=(item,profile)=>{
   if(!profile)return;
   const jointRotations=new Map((profile.joints||[]).map(row=>[row.name,row.rotation]));
   const pivots=stagePivots(item.sex).all;
   pivots.forEach(source=>{const target=item.map.get(source),rotation=jointRotations.get(source.name);if(target&&rotation)target.rotation.fromArray(rotation);});
   const bodyRotations=new Map((profile.bodyJoints||[]).map(row=>[row.name,row.rotation]));
   item.root.traverse(node=>{if(node.isBone&&bodyRotations.has(node.name)){const rotation=bodyRotations.get(node.name);resetPosingBodyJoint(node);setPosingBodyJoint(THREE,node,"x",Number(rotation[0])||0);setPosingBodyJoint(THREE,node,"y",Number(rotation[1])||0);setPosingBodyJoint(THREE,node,"z",Number(rotation[2])||0);}});
  };
  const stageAddPart=(record)=>{
   if(!record?.geometry?.positions?.length){stageStatus.textContent="That saved part has no usable welded geometry.";return;}
   if(stageItems.length>=12){stageStatus.textContent="A scene is limited to twelve total objects for iPhone performance.";return;}
   const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(record.geometry.positions,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const root=new THREE.Group();root.name=record.name||"Saved part";root.userData.stagePart=true;
   const material=new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72,metalness:.02});
   const mesh=new THREE.Mesh(geometry,material);mesh.name=root.name;mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
   root.position.set((stageItems.length%2===0?-.48:.48),0,Math.floor(stageItems.length/2)*.08);scene.add(root);
   const item={root,map:new Map(),sex:null,kind:"part",name:root.name,partRef:{name:record.name,category:record.category||"body-parts",target:record.target}};
   stageItems.push(item);stageSelectItem(item);stageFrame();stageStatus.textContent="Added saved part “"+item.name+"” as an independent scene object. Move and scale it with the selected-object controls.";
  };
  const stageAdd=async(sex,profile=null)=>{
   if(stageItems.filter(item=>item.kind!=="part").length>=4){stageStatus.textContent="For iPhone performance, a scene is limited to four full models at once.";return;}
   let ready=sex==="female"?femaleReady:maleReady;
   if(!ready){const loaded=sex==="female"?await loadFemaleModel():await loadMaleModel();ready=sex==="female"?femaleReady:maleReady;if(!loaded||!ready){stageStatus.textContent="The "+sex+" model could not be loaded.";return;}}
   if(sex==="male"&&!maleSkinReady&&!await loadMaleSkin()){stageStatus.textContent="The male skin could not be loaded.";return;}
   const source=stageCurrentRoot(sex);
   if(profile?.bodyModelId&&profile.bodyModelId!==stageCurrentId(sex)){stageStatus.textContent="Loading the saved "+sex+" body skin…";const loaded=sex==="female"?await setFemaleBodyModel(profile.bodyModelId):await setMaleBodyModel(profile.bodyModelId);if(!loaded){stageStatus.textContent="The saved model skin could not be loaded. Check the "+sex+" editor tab for its load error.";return;}}
   const {root,map}=stageMapClone(source);root.visible=true;
    const modelId=stageCurrentId(sex),baseId=sex==="female"?"base-female-v1":"base-male-v1",posingBody=sex==="female"?femalePosingBody:malePosingBody,posingScene=posingBody?.scene,posingClone=posingScene?map.get(posingScene):null,staticModels=sex==="female"?femaleStaticModels:maleStaticModels,staticModel=staticModels.get(modelId),staticClone=staticModel?.scene?map.get(staticModel.scene):null;
    root.traverse(node=>{if(node.userData?.skinLayer)node.visible=false;if(node.userData?.skeletonLayer)node.visible=false;});
    if(posingClone)posingClone.visible=modelId===baseId;
    for(const [id,model] of staticModels){const copy=model.scene?map.get(model.scene):null;if(copy)copy.visible=id===modelId;}
    const selectedMeshes=modelId===baseId?(posingBody?.visibleMeshes||[]):(staticModel?.visibleMeshes||[]);selectedMeshes.forEach(mesh=>{const copy=map.get(mesh);if(copy)copy.visible=true;});
    const appearance=sex==="female"?femaleAppearance:maleAppearance;if(appearance?.roots){for(const key of ["hair","eyes","clothing"]){const appearanceClone=map.get(appearance.roots[key]);if(appearanceClone)appearanceClone.visible=true;}}
    root.position.set((stageItems.length%2===0?-.48:.48),0,Math.floor(stageItems.length/2)*.08);root.userData.stageModel=true;scene.add(root);
   const neutralRotations=new Map();stagePivots(sex).all.forEach(pivot=>{const target=map.get(pivot);if(target)neutralRotations.set(pivot,target.rotation.clone());});
    const neutralBones=new Map();root.traverse(node=>{if(node.isBone)neutralBones.set(node,node.rotation.clone());});
    const item={root,map,sex,name:profile?.name||((sex==="female"?"Female":"Male")+" model"),modelId:stageCurrentId(sex),profileName:profile?.name||null,neutralRotations,neutralBones};
   stageItems.push(item);if(profile)stageApplyProfile(item,profile);stageSelectItem(item);stageFrame();stageStatus.textContent="Added "+item.name+". Touch and drag it to position it; pose controls affect only the selected copy.";
  };
  const stageFrame=()=>{
   if(!stageItems.length)return;const bounds=new THREE.Box3();stageItems.forEach(item=>bounds.expandByObject(item.root));const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),span=Math.max(size.x,size.y,size.z,1);
   controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(span*.62,span*.48,span*2.45));camera.lookAt(center);controls.minDistance=.035;controls.maxDistance=12;controls.update();
  };
  const stageChoice=document.getElementById("stage-model-choice");
  const stageRefreshChoices=()=>{const previous=stageChoice.value;stageChoice.innerHTML='<option value="male">Current male model</option><option value="female">Current female model</option>';stageProfiles().forEach((profile,index)=>{const option=document.createElement("option");option.value="profile:"+index;option.textContent=(profile.section==="female"?"Saved female · ":"Saved male · ")+profile.name;stageChoice.append(option);});if([...stageChoice.options].some(option=>option.value===previous))stageChoice.value=previous;};
  stageRefreshChoices();
  document.getElementById("stage-add-model").addEventListener("click",async()=>{const value=stageChoice.value;if(value.startsWith("profile:")){const profile=stageProfiles()[Number(value.slice(8))];if(!profile){stageStatus.textContent="That saved model could not be found on this device.";return;}await stageAdd(profile.section==="female"?"female":"male",profile);}else await stageAdd(value);});
  document.getElementById("stage-add-part").addEventListener("click",()=>{const record=stageCreatedParts()[Number(stagePartChoice.value)];if(!record){stageStatus.textContent="Choose a saved created part first.";return;}stageAddPart(record);});
  stageSelect.addEventListener("change",()=>stageSelectItem(stageItems[Number(stageSelect.value)]||null));
  document.getElementById("stage-remove-model").addEventListener("click",()=>{if(!stageSelected)return;const index=stageItems.indexOf(stageSelected);scene.remove(stageSelected.root);stageItems.splice(index,1);stageSelectItem(stageItems[Math.max(0,index-1)]||null);stageStatus.textContent="Selected model removed from the scene.";});
  document.getElementById("stage-frame-scene").addEventListener("click",stageFrame);
  Object.entries(stageControls).forEach(([key,input])=>input.addEventListener("input",()=>{if(!stageSelected)return;const value=Number(input.value);if(key==="scale")stageSelected.root.scale.setScalar(value);else stageSelected.root.position[key]=value;stageOutputs[key].textContent=value.toFixed(2);if(stageBox)stageBox.update();}));
  const stageApplyJoint=()=>{if(!stageSelected||stageSelected.kind==="part")return;const group=document.getElementById("stage-joint").value,axis=document.getElementById("stage-axis").value,value=THREE.MathUtils.degToRad(Number(document.getElementById("stage-angle").value));const source=stagePivots(stageSelected.sex),body=stageSelected.sex==="female"?femalePosingBody:malePosingBody,pivotTargets=(source[group]||[]).map(pivot=>stageSelected.map.get(pivot)).filter(Boolean),bodyTargets=(body?.joints?.[group]||[]).map(joint=>stageSelected.map.get(joint)).filter(Boolean);pivotTargets.forEach(pivot=>pivot.rotation[axis]=value);bodyTargets.forEach(joint=>setPosingBodyJoint(THREE,joint,axis,value));document.getElementById("stage-angle-value").textContent=document.getElementById("stage-angle").value+"°";if(stageBox)stageBox.update();};
  document.getElementById("stage-angle").addEventListener("input",stageApplyJoint);
  document.getElementById("stage-joint").addEventListener("change",()=>{document.getElementById("stage-angle").value=0;stageApplyJoint();});
  document.getElementById("stage-axis").addEventListener("change",()=>{document.getElementById("stage-angle").value=0;stageApplyJoint();});
  document.getElementById("stage-neutral-pose").addEventListener("click",()=>{if(!stageSelected||stageSelected.kind==="part")return;stagePivots(stageSelected.sex).all.forEach(source=>{const target=stageSelected.map.get(source),rotation=stageSelected.neutralRotations.get(source);if(target&&rotation)target.rotation.copy(rotation);});stageSelected.neutralBones.forEach((rotation,node)=>node.rotation.copy(rotation));document.getElementById("stage-angle").value=0;stageApplyJoint();});
  document.getElementById("stage-copy-pose").addEventListener("click",()=>{if(!stageSelected||stageSelected.kind==="part")return;const source=stagePivots(stageSelected.sex),body=stageSelected.sex==="female"?femalePosingBody:malePosingBody;source.all.forEach(pivot=>{const target=stageSelected.map.get(pivot);if(target)target.rotation.copy(pivot.rotation);});for(const bone of body?.all||[]){const target=stageSelected.map.get(bone);if(target)target.rotation.copy(bone.rotation);}stageStatus.textContent="Copied the current "+stageSelected.sex+" editor pose into this staged model only.";});
  const stageSceneList=document.getElementById("stage-scene-list");
  const stageRefreshScenes=()=>{const rows=stageScenes();stageSceneList.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=rows.length?"Choose a saved scene":"No saved scenes yet";stageSceneList.append(empty);rows.forEach((row,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=row.name;stageSceneList.append(option);});};
  document.getElementById("stage-save-scene").addEventListener("click",()=>{const name=document.getElementById("stage-scene-name").value.trim();if(!name){stageStatus.textContent="Enter a scene name before saving.";return;}if(!stageItems.length){stageStatus.textContent="Add at least one model before saving a scene.";return;}const rows=stageScenes(),sceneData={name,items:stageItems.map(item=>item.kind==="part"?({kind:"part",name:item.name,partRef:item.partRef,position:item.root.position.toArray(),rotation:item.root.rotation.toArray(),scale:item.root.scale.toArray()}):({kind:"model",sex:item.sex,name:item.name,modelId:item.modelId,profileName:item.profileName,position:item.root.position.toArray(),rotation:item.root.rotation.toArray(),scale:item.root.scale.toArray(),pivots:stagePivots(item.sex).all.map(source=>({name:source.name,rotation:item.map.get(source)?.rotation.toArray()||[0,0,0]})),bodyJoints:(item.sex==="female"?femalePosingBody:malePosingBody)?.all?.map(source=>({name:source.name,rotation:item.map.get(source)?.rotation.toArray()||[0,0,0]}))||[]})),savedAt:new Date().toISOString()};const index=rows.findIndex(row=>row.name.toLowerCase()===name.toLowerCase());if(index>=0)rows[index]=sceneData;else rows.push(sceneData);try{localStorage.setItem(stageScenesKey,JSON.stringify(rows));stageRefreshScenes();stageSceneList.value=String(index>=0?index:rows.length-1);stageStatus.textContent="Scene saved on this device. Nothing was uploaded to a server.";}catch(error){stageStatus.textContent="Could not save scene: "+(error?.message||String(error));}});
  document.getElementById("stage-load-scene").addEventListener("click",async()=>{const saved=stageScenes()[Number(stageSceneList.value)];if(!saved)return;stageItems.forEach(item=>scene.remove(item.root));stageItems.length=0;stageSelectItem(null);const pending=saved.items.slice(0,12);for(const data of pending){if(data.kind==="part"&&data.partRef){const partRecord=stageCreatedParts().find(part=>part.name===data.partRef.name&&(part.category||"body-parts")===data.partRef.category&&part.target===data.partRef.target);if(!partRecord){stageStatus.textContent="A saved part used by this scene is no longer in the Created Parts library: "+data.partRef.name;continue;}stageAddPart(partRecord);const partItem=stageItems[stageItems.length-1];if(partItem?.kind==="part"){partItem.root.position.fromArray(data.position||[0,0,0]);partItem.root.rotation.fromArray(data.rotation||[0,0,0]);partItem.root.scale.fromArray(data.scale||[1,1,1]);}continue;}if(stageItems.filter(item=>item.kind!=="part").length>=4)break;const savedProfile=stageProfiles().find(profile=>profile.section===data.sex&&profile.name===data.profileName);await stageAdd(data.sex,savedProfile||{name:data.name,bodyModelId:data.modelId});const item=stageItems[stageItems.length-1];if(!item||item.kind==="part"||item.name!==data.name)continue;item.profileName=data.profileName;item.root.position.fromArray(data.position||[0,0,0]);item.root.rotation.fromArray(data.rotation||[0,0,0]);item.root.scale.fromArray(data.scale||[1,1,1]);const rotations=new Map((data.pivots||[]).map(row=>[row.name,row.rotation]));stagePivots(item.sex).all.forEach(source=>{const target=item.map.get(source),rotation=rotations.get(source.name);if(target&&rotation)target.rotation.fromArray(rotation);});const bodyRows=new Map((data.bodyJoints||[]).map(row=>[row.name,row.rotation]));(item.sex==="female"?femalePosingBody:malePosingBody)?.all?.forEach(source=>{const target=item.map.get(source),rotation=bodyRows.get(source.name);if(target&&rotation)target.rotation.fromArray(rotation);});}stageFrame();stageStatus.textContent="Scene loaded from this device.";});
  stageRefreshScenes();stageRefreshParts();window.addEventListener("optimum-created-parts-updated",stageRefreshParts);document.getElementById("staging-tab").addEventListener("click",stageRefreshParts);
  const stageRaycaster=new THREE.Raycaster(),stagePointer=new THREE.Vector2(),stageFloor=new THREE.Plane(new THREE.Vector3(0,1,0),0),stageHit=new THREE.Vector3();
  canvas.addEventListener("pointerdown",event=>{if(activeSection!=="staging"||!stageItems.length)return;const rect=canvas.getBoundingClientRect();stagePointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);camera.updateMatrixWorld(true);stageRaycaster.setFromCamera(stagePointer,camera);const hits=stageRaycaster.intersectObjects(stageItems.map(item=>item.root),true);if(!hits.length)return;const item=stageItems.find(entry=>entry.root===hits[0].object||entry.root.getObjectById(hits[0].object.id));if(!item)return;stageSelectItem(item);if(stageRaycaster.ray.intersectPlane(stageFloor,stageHit)){stageDrag={item,offset:item.root.position.clone().sub(stageHit),pointerId:event.pointerId};controls.enabled=false;canvas.setPointerCapture?.(event.pointerId);event.preventDefault();}}, {passive:false});
  canvas.addEventListener("pointermove",event=>{if(!stageDrag||activeSection!=="staging")return;const rect=canvas.getBoundingClientRect();stagePointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);stageRaycaster.setFromCamera(stagePointer,camera);if(stageRaycaster.ray.intersectPlane(stageFloor,stageHit)){stageDrag.item.root.position.x=stageHit.x+stageDrag.offset.x;stageDrag.item.root.position.z=stageHit.z+stageDrag.offset.z;stageSyncControls();if(stageBox)stageBox.update();}event.preventDefault();},{passive:false});
  const stageEndDrag=()=>{if(stageDrag){stageDrag=null;controls.enabled=true;}};canvas.addEventListener("pointerup",stageEndDrag);canvas.addEventListener("pointercancel",stageEndDrag);
  window.__optimum3DStaging={selectedRoot:()=>stageSelected?.root||null,refresh:()=>{if(stageBox)stageBox.update();stageSyncControls();},state:()=>{const models=stageItems.map(item=>{const bones=new Set();let skinnedMeshes=0;item.root.traverse(node=>{if(node.isSkinnedMesh&&node.skeleton){skinnedMeshes++;node.skeleton.bones.forEach(bone=>bones.add(bone));}});return{sex:item.sex,name:item.name,modelId:item.modelId,skinnedMeshes,bones};});let independentRigs=true;for(let a=0;a<models.length;a++)for(let b=a+1;b<models.length;b++)for(const bone of models[a].bones)if(models[b].bones.has(bone))independentRigs=false;return{count:stageItems.length,independentRigs,models:models.map(({bones,...model})=>model)};}};

 const maleBodyModelSelect=document.getElementById("male-body-model");
const femaleBodyModelSelect=document.getElementById("female-body-model");
const maleOverlayHeadToggle=document.getElementById("male-overlay-head"),maleOverlayTorsoToggle=document.getElementById("male-overlay-torso");
const femaleOverlayHeadToggle=document.getElementById("female-overlay-head"),femaleOverlayTorsoToggle=document.getElementById("female-overlay-torso");
function syncBodyModelSelectors(){
 const male=document.getElementById("male-body-model-selector");
 const female=document.getElementById("female-body-model-selector");
 if(male)male.hidden=!(activeSection==="male"&&activeLayer==="skin");
 if(female)female.hidden=!(activeSection==="female"&&activeLayer==="skin");
 const maleOverlay=document.getElementById("male-overlay-controls"),femaleOverlay=document.getElementById("female-overlay-controls");
 if(maleOverlay)maleOverlay.hidden=!(activeSection==="male"&&activeLayer==="skin"&&maleBodyModelId==="male-overlay-v1");
 if(femaleOverlay)femaleOverlay.hidden=!(activeSection==="female"&&activeLayer==="skin"&&femaleBodyModelId==="female-overlay-v1");
}

maleBodyModelSelect?.addEventListener("change",()=>{void setMaleBodyModel(maleBodyModelSelect.value);});
maleOverlayHeadToggle?.addEventListener("change",()=>{maleOverlayVariant?.setRegionVisible("head",maleOverlayHeadToggle.checked);syncOverlayEditableCopies(maleOverlayVariant);});
maleOverlayTorsoToggle?.addEventListener("change",()=>{maleOverlayVariant?.setRegionVisible("torso",maleOverlayTorsoToggle.checked);syncOverlayEditableCopies(maleOverlayVariant);});
femaleOverlayHeadToggle?.addEventListener("change",()=>{femaleOverlayVariant?.setRegionVisible("head",femaleOverlayHeadToggle.checked);syncOverlayEditableCopies(femaleOverlayVariant);});
femaleOverlayTorsoToggle?.addEventListener("change",()=>{femaleOverlayVariant?.setRegionVisible("torso",femaleOverlayTorsoToggle.checked);syncOverlayEditableCopies(femaleOverlayVariant);});
function retargetNativeMaleSkinToApprovedRig(meshes,approvedSkeleton){
 if(!approvedSkeleton?.bones?.length||!meshes.length)return null;
 const prepared=[];
 for(const mesh of meshes){
  if(!mesh.isSkinnedMesh||!mesh.skeleton)return null;
  const index=mesh.geometry.getAttribute("skinIndex"),weight=mesh.geometry.getAttribute("skinWeight");
  if(!index||!weight||index.itemSize!==4||weight.itemSize!==4||index.count!==weight.count)return null;
  let remapped;try{remapped=remapNativeSkinIndices({sourceIndices:index.array,sourceWeights:weight.array,sourceBoneNames:mesh.skeleton.bones.map(bone=>bone.name),targetBoneNames:approvedSkeleton.bones.map(bone=>bone.name),vertexCount:index.count});}catch(error){console.warn("Native Male skin retarget rejected:",error);return null;}
  if(!remapped.compatible)return null;
  prepared.push({mesh,skinIndex:remapped.skinIndex,usedBoneCount:remapped.usedBoneIndices.length,mappedBoneCount:remapped.mappedBoneCount});
 }
 for(const item of prepared){item.mesh.geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(item.skinIndex,4));item.mesh.bind(approvedSkeleton,item.mesh.matrixWorld.clone());item.mesh.userData.approvedMaleRigRetargeted=true;}
 return{meshCount:prepared.length,boneCount:approvedSkeleton.bones.length,meshes:prepared.map(item=>({name:item.mesh.name,usedBoneCount:item.usedBoneCount,mappedBoneCount:item.mappedBoneCount}))};
}
const maleStaticModelSources={
 "male-figure-study-v1":{file:"male_figure_study__base_mesh.glb",label:"Male Figure Study"},
 "male-anatomy-figure-v1":{file:"male_anatomy_figure.glb",label:"Male Anatomy Figure"},
 "male-muscle-detail-v1":{file:"male_base_mesh_with_muscle_detail.glb",label:"Male Muscle Detail"},
 "male-by-william-v1":{file:"male_by_william.glb",label:"Male by William"}
};
async function loadStaticMaleModel(id){
 if(maleStaticModels.has(id))return maleStaticModels.get(id);
 const source=maleStaticModelSources[id];if(!source)throw new Error("Unknown male model option.");
 window.__optimum3DMale=window.__optimum3DMale||{};window.__optimum3DMale.lastLoadProgress={id,stage:"loading-asset"};
 const gltf=await loader.loadAsync(new URL("./"+source.file,import.meta.url).href);
 const root=gltf.scene;root.name=source.label+" · Rig transfer pending";window.__optimum3DMale.lastLoadProgress={id,stage:"asset-loaded"};
 const visibleMeshes=[],hiddenMeshes=[];
 const maleExcluded=/underwear|briefs|boxers|clothing|garment|shorts|pants|pubic[\s_-]*hair|scalp[\s_-]*hair|hair|eyebrow|tongue|teeth|eye|short02/i;
 root.traverse(object=>{
  if(!object.isMesh)return;
  const materials=Array.isArray(object.material)?object.material:[object.material];
  const labels=[object.name,...materials.map(material=>material?.name||"")].join(" ");
  if(maleExcluded.test(labels)||object.name==="Object_88"){object.visible=false;hiddenMeshes.push(object.name||"unnamed mesh");return;}
  object.castShadow=true;object.receiveShadow=true;object.frustumCulled=false;
  materials.forEach(material=>{if(material){material.roughness=.72;material.metalness=0;material.side=THREE.DoubleSide;}});
  if(!materials.length||!materials.some(material=>material?.map||material?.color)){
   object.material=new THREE.MeshStandardMaterial({color:0xc9917c,roughness:.72,side:THREE.DoubleSide});
  }
  object.userData.skinLayer=true;object.userData.posingBody=true;visibleMeshes.push(object);
 });
 const nativeRigRegistration=registerCandidateNativeRigs({id,label:source.label,kind:"male",scene:root});
 window.__optimum3DMale.lastLoadProgress={id,stage:"native-rig-audit",meshCount:visibleMeshes.length};
 window.__optimum3DMale=window.__optimum3DMale||{};
 window.__optimum3DMale.lastCandidateAudit={id,label:source.label,nativeRigAudit:nativeRigRegistration.audit,visibleMeshNames:visibleMeshes.map(mesh=>mesh.name||"unnamed mesh"),hiddenMeshNames:[...hiddenMeshes]};
 if(!visibleMeshes.length){
  const detail=id==="male-muscle-detail-v1"
   ?" The only identified mesh is excluded as an eye component (material: Merged_eye_form1_Flat); this asset is not a complete body skin. Keep it out of the skin selector and assess it separately as a possible eye/face part after geometry inspection."
   :" The model has no remaining visible body-surface meshes after accessory filtering.";
  throw new Error(source.label+" contains no usable skin meshes."+detail);
 }
 // The Male by William GLB body mesh is already Y-up (its source vertex bounds
 // place height on Y and depth on Z); do not rotate the scene before normalization.
 const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 // Alternate male GLBs may also use non-metre source units; normalize their body envelope safely.
 if(![size.x,size.y,size.z].every(Number.isFinite)||size.x<.002||size.y<.005||size.z<.002)throw new Error(source.label+" has invalid body dimensions (bounds "+size.x.toFixed(4)+" × "+size.y.toFixed(4)+" × "+size.z.toFixed(4)+"; visible meshes "+visibleMeshes.length+").");
 const scale=1.7/size.y;root.scale.setScalar(scale);root.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 root.visible=false;maleRoot.add(root);root.updateMatrixWorld(true);
 const poseRig=createAlternateMalePoseRig(root,visibleMeshes);
 const nativeSkinnedMeshes=visibleMeshes.filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);
 const approvedMaleSkeleton=malePosingBody?.visibleMeshes?.find(mesh=>mesh.isSkinnedMesh&&mesh.skeleton)?.skeleton||null;
 const nativeRig=!!poseRig.bones.length&&!!poseRig.joints.shoulders.length&&nativeSkinnedMeshes.length>0&&!!approvedMaleSkeleton&&nativeSkinnedMeshes.every(mesh=>mesh.skeleton.bones.length===approvedMaleSkeleton.bones.length&&mesh.skeleton.bones.every((bone,index)=>bone===approvedMaleSkeleton.bones[index]));
 const nativeRetarget=!nativeRig&&approvedMaleSkeleton?retargetNativeMaleSkinToApprovedRig(visibleMeshes,approvedMaleSkeleton):null;
 let rigTransfer;
 if(nativeRig){
  // Preserve a supplied rig only when it is already the approved Male rig.
  // Otherwise transfer its neutral-pose surface onto the approved skeleton so
  // Model Creator and the posing controls operate on one consistent bone set.
  rigTransfer={articulated:true,meshCount:visibleMeshes.length,vertexCount:visibleMeshes.reduce((sum,mesh)=>sum+(mesh.geometry.getAttribute("position")?.count||0),0),boneCount:poseRig.bones.length,sourceRig:"approved-male-native",transferMode:"preserved-approved-skin-weights"};
  root.name=source.label+" · Approved Native Rig Articulated";
 }else if(nativeRetarget){
  // Some supplied models carry excellent native weights but exporter-suffixed
  // bone names. Remap those weighted indices onto the approved Male skeleton
  // instead of spatially transferring them from a different body surface.
  rigTransfer={articulated:true,meshCount:visibleMeshes.length,vertexCount:visibleMeshes.reduce((sum,mesh)=>sum+(mesh.geometry.getAttribute("position")?.count||0),0),boneCount:approvedMaleSkeleton.bones.length,sourceRig:"approved-male-native-retarget",transferMode:"native-skin-weights-remapped",retarget:nativeRetarget};
  root.userData.approvedMaleNativeRetarget=nativeRetarget;root.name=source.label+" · Native Weights Retargeted to Approved Male Rig";
 }else{
  // Unrigged body studies reuse the approved Male skeleton, matching the
  // same safe skin-weight transfer path used by the alternate Female models.
  window.__optimum3DMale.lastLoadProgress={id,stage:"starting-weight-transfer",meshCount:visibleMeshes.length};
  try{rigTransfer=await bindAlternateMaleSkin(root,visibleMeshes);window.__optimum3DMale.lastLoadProgress={id,stage:"weight-transfer-complete",meshCount:visibleMeshes.length};}
  catch(error){maleRoot.remove(root);throw new Error(source.label+" could not be attached to the approved Male rig: "+(error?.message||String(error)));}
  root.name=source.label+" · Shared Male Rig Articulated";
 }
 root.userData.nonArticulated=false;
 const result={id,label:source.label,source:source.file,scene:root,visibleMeshes,hiddenMeshes,height:size.y*scale,sourceHeight:size.y,normalizationScale:scale,articulated:true,rigTransfer,poseRig:nativeRig?poseRig:null,nativeRig:nativeRig||!!nativeRetarget,nativeRigRetargeted:!!nativeRetarget,nativeRigAudit:nativeRigRegistration.audit,nativeRigProfiles:nativeRigRegistration.profiles.map(profile=>profile.id)};
 maleStaticModels.set(id,result);window.__optimum3DMale.lastLoadProgress={id,stage:"complete",meshCount:visibleMeshes.length,transferMode:rigTransfer.transferMode||"spatial"};return result;
}
function syncMaleBodyVisibilityLegacy(){
 const skinVisible=activeSection==="male"&&activeLayer==="skin",baseOrOverlay=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1";
 if(malePosingBody)malePosingBody.scene.visible=skinVisible&&baseOrOverlay;
 maleOverlayVariant?.setVisible(skinVisible&&maleBodyModelId==="male-overlay-v1");syncOverlayEditableCopies(maleOverlayVariant);syncBaseEditableCopies("male",skinVisible&&maleBodyModelId==="base-male-v1");
 if(maleAppearance){const accessoryVisible=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1";maleAppearance.roots.hair.visible=activeSection==="male"&&accessoryVisible;maleAppearance.roots.eyes.visible=activeSection==="male"&&accessoryVisible;maleAppearance.setClothingVisible(activeSection==="male"&&(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")&&activeLayer==="skin");}
 for(const [id,model] of maleStaticModels)model.scene.visible=skinVisible&&id===maleBodyModelId;
}
async function setMaleBodyModel(id){
 if(id==="male-overlay-v1"||id==="free-rigged-male-v1"||id==="male-body-v1")return false;if(id!=="base-male-v1"&&!maleStaticModelSources[id])return false;
 if(!maleSkinReady){const ready=await loadMaleSkin();if(!ready)return false;}
 window.__optimum3DMale=window.__optimum3DMale||{};
 window.__optimum3DMale.lastLoadError=null;
 window.__optimum3DMale.lastLoadErrorId=null;
 window.__optimum3DMale.lastLoadProgress={id,stage:"starting"};
 try{
  if(id==="male-overlay-v1"){const variant=ensureMaleOverlayVariant();variant.setRegionVisible("head",maleOverlayHeadToggle?.checked!==false);variant.setRegionVisible("torso",maleOverlayTorsoToggle?.checked!==false);}else if(id!=="base-male-v1"){if(activeSection==="male")setStatus("Preparing Male model · loading skin…");await loadStaticMaleModel(id);}
  maleBodyModelId=id;if(maleBodyModelSelect)maleBodyModelSelect.value=id;
  if(maleStaticModels.get(id)?.poseRig)applyAlternateMalePose(activePoses.male);
  syncMaleBodyVisibility();syncBodyModelSelectors();syncPartsMainModelSelector();if(activeSection==="parts")applyPartsVisibility();selectedPartMesh=null;syncModelEditComponentOptions();
  if(activeSection==="male"&&activeLayer==="skin"){
   $("#view-label").textContent="MALE SKIN · ARTICULATED OUTER SHELL";
   setStatus("Articulated male body selected");
  }
  const model=maleStaticModels.get(id);
  window.__optimum3DMale=window.__optimum3DMale||{};
  window.__optimum3DMale.bodyModelState=()=>{
   const overlay=maleBodyModelId==="male-overlay-v1"?maleOverlayVariant:null,meshes=overlay?.visibleMeshes()||model?.visibleMeshes||malePosingBody?.visibleMeshes||[];
   return{id:maleBodyModelId,articulated:true,source:model?.source||(overlay?"approved-male-base-skin-overlay":"male-base-mesh-base_male.glb"),visible:model?.scene?.visible??!!malePosingBody?.scene?.visible,meshCount:meshes.length,rigTransfer:model?.rigTransfer||null,nativeRigAudit:model?.nativeRigAudit||null,overlayVariant:overlay?.state()||null,poseRig:model?.poseRig?{jointNames:Object.fromEntries(Object.entries(model.poseRig.joints).map(([key,list])=>[key,list.map(bone=>bone.name)]))}:null,meshBoundsAudit:model?auditCandidateMeshBounds(model.visibleMeshes):auditCandidateMeshBounds(meshes),materialAudit:auditCandidateMaterials(meshes),skinInfluenceAudit:auditCandidateSkinInfluences(meshes),skinRegionAudit:auditCandidateSkinRegions(meshes),regionSeamAudit:()=>model?auditCandidateRegionSeams(malePosingBody?.visibleMeshes||[],model.visibleMeshes):null,regionSurfaceFitAudit:()=>model?auditCandidateRegionSurfaceFit(malePosingBody?.visibleMeshes||[],model.visibleMeshes):null,hiddenMeshNames:model?.hiddenMeshes||[],visibleMeshNames:meshes.map(mesh=>mesh.name),height:model?.height||malePosingBody?.bounds?.max?.[1]||null};
  };
  window.__optimum3DMale.bodyDeformationProbe=()=>{const selected=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody:maleStaticModels.get(maleBodyModelId),meshes=maleBodyModelId==="male-overlay-v1"?(maleOverlayVariant?.visibleMeshes()||[]):selected?.visibleMeshes||[],root=selected?.scene;if(!meshes.length||!root)return{points:[],vertices:0,boneCount:0};root.updateMatrixWorld(true);const points=[];let vertices=0,boneCount=0;for(const mesh of meshes){mesh.skeleton?.update();const position=mesh.geometry.getAttribute("position");vertices+=position.count;boneCount=Math.max(boneCount,mesh.skeleton?.bones?.length||0);for(let i=0;i<position.count;i++)points.push(mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).toArray());}return{points,vertices,boneCount,modelId:maleBodyModelId};};
  return true;
 }catch(error){
  window.__optimum3DMale=window.__optimum3DMale||{};
  window.__optimum3DMale.lastLoadError=error?.stack||error?.message||String(error);
  window.__optimum3DMale.lastLoadErrorId=id;
  console.error("Male model load failed:",error);if(maleBodyModelSelect)maleBodyModelSelect.value=maleBodyModelId;
  setStatus("Male model failed to load",true);$("#view-hint").textContent=error?.message||String(error);return false;
 }
}
const femaleStaticModelSources={
 "free-base-female-v1":{file:"free_base_body_female_nude.glb",label:"Free Base Body Female"},
 "realistic-female-v1":{file:"realistic_female_body.glb",label:"Realistic Female Body"}
};
// The approved master rig is stable across alternate-model selections. Keep its
// neutral-pose spatial index so each newly selected body does not rebuild it.
const skinWeightTransferIndexes=new WeakMap();
async function bindAlternateBodySkin(root,visibleMeshes,masterRoot,masterBody,kind){
 if(!masterBody)throw new Error("The approved "+kind+" master rig is not ready.");
 const sourceMeshes=masterBody.visibleMeshes.filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);
 if(!sourceMeshes.length)throw new Error("The approved body skin has no skinned source meshes.");
 const skeleton=sourceMeshes[0].skeleton;
 if(!skeleton?.bones?.length||skeleton.bones.length<100)throw new Error("The approved "+kind+" master skeleton is incomplete.");
 for(const mesh of sourceMeshes)if(mesh.skeleton.bones.length!==skeleton.bones.length||mesh.skeleton.bones.some((bone,index)=>bone!==skeleton.bones[index]))throw new Error("The approved body skin meshes do not share one compatible skeleton.");
 const savedPose=masterBody.all.map(bone=>({bone,delta:{...(bone.userData.optimumDelta||{x:0,y:0,z:0})}}));
 // High-density unweighted exports can exceed 190k vertices. Use a lighter
 // spatial index for those models while retaining the full-resolution target
 // mesh and the standard denser index for ordinary alternate bodies.
 const targetVertexCount=visibleMeshes.reduce((sum,mesh)=>sum+(mesh.geometry.getAttribute("position")?.count||0),0);
 const indexBudget=targetVertexCount>=100000?8000:24000;
 let transferCache=skinWeightTransferIndexes.get(masterBody);
 if(!transferCache){transferCache=new Map();skinWeightTransferIndexes.set(masterBody,transferCache);}
 let transferWeights=transferCache.get(indexBudget)||null;
 try{
  savedPose.forEach(({bone})=>resetPosingBodyJoint(bone));
  masterRoot.updateWorldMatrix(true,true);masterBody.scene.updateWorldMatrix(true,true);root.updateWorldMatrix(true,true);
  const boundsInRigSpace=(object,meshes=null)=>{
   const worldBounds=new THREE.Box3();
   if(meshes?.length){for(const mesh of meshes)worldBounds.union(new THREE.Box3().setFromObject(mesh));}
   else worldBounds.setFromObject(object);
   const points=[];
   for(const x of [worldBounds.min.x,worldBounds.max.x])for(const y of [worldBounds.min.y,worldBounds.max.y])for(const z of [worldBounds.min.z,worldBounds.max.z])points.push(masterRoot.worldToLocal(new THREE.Vector3(x,y,z)));
   return new THREE.Box3().setFromPoints(points);
  };
  const masterBounds=boundsInRigSpace(masterBody.scene),alternateBounds=boundsInRigSpace(root,visibleMeshes);
  const masterCenter=masterBounds.getCenter(new THREE.Vector3()),alternateCenter=alternateBounds.getCenter(new THREE.Vector3());
  // Keep the source model's proportions intact. Full-body envelope fitting is
  // pose-sensitive (especially for arms-out exports), so align only centre and floor.
  root.position.add(new THREE.Vector3(masterCenter.x-alternateCenter.x,masterBounds.min.y-alternateBounds.min.y,masterCenter.z-alternateCenter.z));
  root.updateWorldMatrix(true,true);
  if(!transferWeights){
   if(kind==="male")window.__optimum3DMale.lastLoadProgress={id:root.name,stage:"building-source-index"};
   const sourceVertexCount=sourceMeshes.reduce((sum,mesh)=>sum+(mesh.geometry.getAttribute("position")?.count||0),0);
   const sourcePositions=new Float32Array(sourceVertexCount*3),sourceIndices=new Uint16Array(sourceVertexCount*4),sourceWeights=new Float32Array(sourceVertexCount*4);
   let sourceOffset=0;
   for(const mesh of sourceMeshes){
    const position=mesh.geometry.getAttribute("position"),indices=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
    if(!position||!indices||!weights||indices.itemSize!==4||weights.itemSize!==4)throw new Error("The approved body skin is missing four-influence vertex weights.");
    mesh.updateWorldMatrix(true,false);mesh.skeleton.update();const toRoot=masterRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld),point=new THREE.Vector3();
    for(let vertex=0;vertex<position.count;vertex++){
     mesh.getVertexPosition(vertex,point).applyMatrix4(toRoot);
     sourcePositions[sourceOffset*3]=point.x;sourcePositions[sourceOffset*3+1]=point.y;sourcePositions[sourceOffset*3+2]=point.z;
     for(let slot=0;slot<4;slot++){const read=slot===0?"getX":slot===1?"getY":slot===2?"getZ":"getW";sourceIndices[sourceOffset*4+slot]=indices[read](vertex);sourceWeights[sourceOffset*4+slot]=weights[read](vertex);}
     sourceOffset++;if(sourceOffset%512===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
   }
   if(!sourceOffset)throw new Error("No source vertices were available for skin weight transfer.");
   if(activeSection===kind)setStatus("Preparing "+(kind==="female"?"Female":"Male")+" model · building rig index…");
   await new Promise(resolve=>setTimeout(resolve,0));
   transferWeights=createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,maxIndexedSourceVertices:indexBudget});
   transferCache.set(indexBudget,transferWeights);
   if(kind==="male")window.__optimum3DMale.lastLoadProgress={id:root.name,stage:"source-index-ready",sourceVertices:sourceVertexCount,indexedVertices:indexBudget};
  }
  root.updateWorldMatrix(true,true);masterRoot.updateWorldMatrix(true,true);
  let transferredVertices=0,convertedMeshes=0,maxTransferDistance=0,totalTransferDistance=0;
  for(let meshIndex=0;meshIndex<visibleMeshes.length;meshIndex++){
   const mesh=visibleMeshes[meshIndex],position=mesh.geometry.getAttribute("position");
   if(kind==="male")window.__optimum3DMale.lastLoadProgress={id:root.name,stage:"transferring-target-mesh",meshIndex,meshName:mesh.name,vertices:position?.count||0};
   if(!position)throw new Error("An alternate body mesh has no position data.");
   mesh.updateWorldMatrix(true,false);mesh.skeleton?.update();const toRoot=masterRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld),targetPositions=new Float32Array(position.count*3),point=new THREE.Vector3();
   for(let vertex=0;vertex<position.count;vertex++){
    if(mesh.isSkinnedMesh)mesh.getVertexPosition(vertex,point);else point.fromBufferAttribute(position,vertex);
    point.applyMatrix4(toRoot);targetPositions[vertex*3]=point.x;targetPositions[vertex*3+1]=point.y;targetPositions[vertex*3+2]=point.z;
    if((vertex+1)%512===0)await new Promise(resolve=>setTimeout(resolve,0));
   }
   const transfer=await transferWeights.async(targetPositions,{chunkSize:1024,onProgress:progress=>{if(activeSection===kind)setStatus("Preparing "+(kind==="female"?"Female":"Male")+" model · "+Math.round(progress*100)+"%");}});
   maxTransferDistance=Math.max(maxTransferDistance,transfer.maxDistance);totalTransferDistance+=transfer.averageDistance*position.count;if(transfer.maxDistance>.3)throw new Error("Alternate body mesh "+mesh.name+" is too far from the master rig for safe automatic alignment (maximum match "+transfer.maxDistance.toFixed(3)+" m; average "+transfer.averageDistance.toFixed(3)+" m).");
   mesh.geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(transfer.skinIndex,4));
   mesh.geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(transfer.skinWeight,4));
   const parent=mesh.parent;if(!parent)throw new Error("An alternate body mesh is detached from its model.");
   const skinned=new THREE.SkinnedMesh(mesh.geometry,mesh.material);
   skinned.name=mesh.name;skinned.position.copy(mesh.position);skinned.quaternion.copy(mesh.quaternion);skinned.scale.copy(mesh.scale);
   skinned.matrix.copy(mesh.matrix);skinned.matrixAutoUpdate=mesh.matrixAutoUpdate;skinned.userData={...mesh.userData,skinLayer:true,posingBody:true,nonArticulated:false,transferredSkinWeights:true};
   skinned.castShadow=true;skinned.receiveShadow=true;skinned.frustumCulled=false;
   parent.add(skinned);parent.remove(mesh);skinned.updateMatrixWorld(true);skinned.bind(skeleton);skinned.normalizeSkinWeights();skinned.updateMatrixWorld(true);
   visibleMeshes[meshIndex]=skinned;transferredVertices+=position.count;convertedMeshes++;
   if(kind==="male")window.__optimum3DMale.lastLoadProgress={id:root.name,stage:"target-mesh-complete",meshIndex,convertedMeshes,transferredVertices};
  }
  root.updateWorldMatrix(true,true);
  return{articulated:true,meshCount:convertedMeshes,vertexCount:transferredVertices,boneCount:skeleton.bones.length,sourceRig:kind,maxTransferDistance,averageTransferDistance:transferredVertices?totalTransferDistance/transferredVertices:0};
 }finally{
  for(const {bone,delta} of savedPose){resetPosingBodyJoint(bone);setPosingBodyJoint(THREE,bone,"x",delta.x||0);setPosingBodyJoint(THREE,bone,"y",delta.y||0);setPosingBodyJoint(THREE,bone,"z",delta.z||0);}
  masterBody.scene.updateWorldMatrix(true,true);
 }
}
function bindAlternateFemaleSkin(root,visibleMeshes){return bindAlternateBodySkin(root,visibleMeshes,femaleRoot,femalePosingBody,"female");}
function bindAlternateMaleSkin(root,visibleMeshes){return bindAlternateBodySkin(root,visibleMeshes,maleRoot,malePosingBody,"male");}

async function loadStaticFemaleModel(id){
 if(femaleStaticModels.has(id))return femaleStaticModels.get(id);
 const source=femaleStaticModelSources[id];if(!source)throw new Error("Unknown female model option.");
 const gltf=await loader.loadAsync(new URL("./"+source.file,import.meta.url).href);
 const root=gltf.scene;root.name=source.label+" · Non-articulated";root.userData.nonArticulated=true;
 const visibleMeshes=[],hiddenMeshes=[];
 // Exclude hair and garments, but do not hide the pubic skin surface itself.
 const excluded=/pubic[\s_-]*hair|underwear|panty|panties|bra|lingerie|clothing|garment|shorts|hair/i;
 root.traverse(object=>{
  if(!object.isMesh)return;
  const materials=Array.isArray(object.material)?object.material:[object.material];
  const labels=[object.name,...materials.map(material=>material?.name||"")].join(" ");
  if(excluded.test(labels)){object.visible=false;hiddenMeshes.push(object.name||"unnamed mesh");return;}
  object.castShadow=true;object.receiveShadow=true;object.frustumCulled=false;
  materials.forEach(material=>{if(material){material.roughness=.74;material.metalness=0;material.side=THREE.DoubleSide;}});
  if(!materials.length||!materials.some(material=>material?.map||material?.color)){
   object.material=new THREE.MeshStandardMaterial({color:0xd9a18d,roughness:.74,side:THREE.DoubleSide});
  }
  object.userData.skinLayer=true;object.userData.nonArticulated=true;visibleMeshes.push(object);
 });
 const nativeRigRegistration=registerCandidateNativeRigs({id,label:source.label,kind:"female",scene:root});
 window.__optimum3DFemale=window.__optimum3DFemale||{};
 window.__optimum3DFemale.lastCandidateAudit={id,label:source.label,nativeRigAudit:nativeRigRegistration.audit,visibleMeshNames:visibleMeshes.map(mesh=>mesh.name||"unnamed mesh"),hiddenMeshNames:[...hiddenMeshes]};
 if(!visibleMeshes.length)throw new Error(source.label+" did not contain a usable body surface after excluding clothing and hair meshes.");
 root.updateMatrixWorld(true);
 const meshBoundsAudit=auditCandidateMeshBounds(visibleMeshes);
 // Measure candidate geometry in model-root space. Some downloaded GLBs bake
 // a tiny unit conversion into the scene root; world-space bounds then report
 // centimetres for a full-height model. Removing only the root transform keeps
 // child transforms intact and gives normalization a stable source envelope.
 const inverseRoot=root.matrixWorld.clone().invert();
 const bounds=new THREE.Box3();
 for(const mesh of visibleMeshes){
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  if(mesh.geometry.boundingBox){
   const meshInRoot=inverseRoot.clone().multiply(mesh.matrixWorld);
   bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(meshInRoot));
  }
 }
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 window.__optimum3DFemale=window.__optimum3DFemale||{};window.__optimum3DFemale.lastBoundsAudit={id,label:source.label,worldBounds:{min:bounds.min.toArray(),max:bounds.max.toArray(),size:size.toArray()},meshBoundsAudit,nativeRigAudit:nativeRigRegistration.audit};
 // Some female GLBs store valid body geometry in centimetre-scale node transforms.
 // Normalize the measured root-space envelope while rejecting degenerate geometry.
 if(![size.x,size.y,size.z].every(Number.isFinite)||size.x<.002||size.y<.005||size.z<.002)throw new Error(source.label+" has invalid body dimensions (bounds "+size.x.toFixed(4)+" × "+size.y.toFixed(4)+" × "+size.z.toFixed(4)+"; visible meshes "+visibleMeshes.length+").");
 const scale=1.7/size.y;window.__optimum3DFemale.lastBoundsAudit.normalizationScale=scale;root.scale.setScalar(scale);root.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);root.updateMatrixWorld(true);root.visible=false;
 femaleRoot.add(root);
 let rigTransfer;
 try{setStatus("Preparing "+source.label+" for iPhone…");rigTransfer=await bindAlternateFemaleSkin(root,visibleMeshes);root.name=source.label+" · Articulated";root.userData.nonArticulated=false;}catch(error){femaleRoot.remove(root);throw new Error(source.label+" could not be attached to the approved female rig: "+(error?.message||String(error)));}
 const result={id,label:source.label,source:source.file,scene:root,visibleMeshes,hiddenMeshes,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},height:size.y*scale,sourceHeight:size.y,normalizationScale:scale,articulated:true,rigTransfer,nativeRigAudit:nativeRigRegistration.audit,nativeRigProfiles:nativeRigRegistration.profiles.map(profile=>profile.id)};
 femaleStaticModels.set(id,result);return result;
}
function syncFemaleBodyVisibility(){
 const skinVisible=activeSection==="female"&&activeLayer==="skin",baseOrOverlay=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1";
 if(femalePosingBody)femalePosingBody.scene.visible=skinVisible&&baseOrOverlay;
 femaleOverlayVariant?.setVisible(skinVisible&&femaleBodyModelId==="female-overlay-v1");syncOverlayEditableCopies(femaleOverlayVariant);syncBaseEditableCopies("female",skinVisible&&femaleBodyModelId==="base-female-v1");
 for(const [id,model] of femaleStaticModels)model.scene.visible=skinVisible&&id===femaleBodyModelId;
 if(femaleAppearance){
  const accessoryVisible=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1";
  femaleAppearance.roots.hair.visible=activeSection==="female"&&accessoryVisible;
  femaleAppearance.roots.eyes.visible=activeSection==="female"&&accessoryVisible;
  femaleAppearance.setClothingVisible(activeSection==="female"&&(femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")&&activeLayer==="skin");
 }
}
function syncFemaleRigControls(){
 const disabled=activeSection==="female"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.get(femaleBodyModelId)?.articulated;
 document.querySelectorAll('[data-pose],#joint-select,#axis-select,#angle-slider,#reset-pose,#female-breast-size,#female-breast-lift,#female-breast-spacing').forEach(control=>{control.disabled=disabled;});
 const note=$("#female-model-articulation-note");
 if(note)note.textContent=disabled?"This model has no compatible transferred rig; pose controls are unavailable.":"Pose, joint and breast controls operate on the selected articulated female model.";
}
async function setFemaleBodyModel(id){
 if(id==="female-overlay-v1"||id==="female-anatomy-highpoly-v1"||id==="sexy-girl-v1")return false;if(id!=="base-female-v1"&&!femaleStaticModelSources[id])return false;
 if(!femaleReady){const ready=await loadFemaleModel();if(!ready)return false;}
 try{
  if(id==="female-overlay-v1"){const variant=ensureFemaleOverlayVariant();variant.setRegionVisible("head",femaleOverlayHeadToggle?.checked!==false);variant.setRegionVisible("torso",femaleOverlayTorsoToggle?.checked!==false);}else if(id!=="base-female-v1")await loadStaticFemaleModel(id);
  femaleBodyModelId=id;if(femaleBodyModelSelect)femaleBodyModelSelect.value=id;
  syncFemaleBodyVisibility();syncFemaleRigControls();syncBodyModelSelectors();syncPartsMainModelSelector();if(activeSection==="parts")applyPartsVisibility();
  selectedPartMesh=null;syncModelEditComponentOptions();
  const articulated=id==="base-female-v1"||id==="female-overlay-v1"||!!femaleStaticModels.get(id)?.articulated;
  if(activeSection==="female"&&activeLayer==="skin"){
   $("#view-label").textContent=articulated?"FEMALE SKIN · ARTICULATED OUTER SHELL":"FEMALE SKIN · NON-ARTICULATED MODEL";
   setStatus(articulated?"Articulated female body selected":"Non-articulated female body loaded");
  }
  const model=femaleStaticModels.get(id);
  if(window.__optimum3DFemale)window.__optimum3DFemale.bodyModelState=()=>{
   const overlay=femaleBodyModelId==="female-overlay-v1"?femaleOverlayVariant:null,meshes=overlay?.visibleMeshes()||model?.visibleMeshes||femalePosingBody?.visibleMeshes||[];
   return{id:femaleBodyModelId,articulated:femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"||!!femaleStaticModels.get(femaleBodyModelId)?.articulated,source:model?.source||(overlay?"approved-female-base-skin-overlay":"female-base-mesh-base_female.glb"),visible:model?.scene?.visible??!!femalePosingBody?.scene?.visible,meshCount:meshes.length,rigTransfer:model?.rigTransfer||null,nativeRigAudit:model?.nativeRigAudit||null,overlayVariant:overlay?.state()||null,meshBoundsAudit:model?auditCandidateMeshBounds(model.visibleMeshes):auditCandidateMeshBounds(meshes),materialAudit:auditCandidateMaterials(meshes),skinInfluenceAudit:auditCandidateSkinInfluences(meshes),skinRegionAudit:auditCandidateSkinRegions(meshes),regionSeamAudit:()=>model?auditCandidateRegionSeams(femalePosingBody?.visibleMeshes||[],model.visibleMeshes):null,regionSurfaceFitAudit:()=>model?auditCandidateRegionSurfaceFit(femalePosingBody?.visibleMeshes||[],model.visibleMeshes):null,hiddenMeshNames:model?.hiddenMeshes||[],visibleMeshNames:meshes.map(mesh=>mesh.name),height:model?.height||femalePosingBody?.bounds?.max?.[1]||null};
  };
  return true;
 }catch(error){
  window.__optimum3DFemale=window.__optimum3DFemale||{};
  window.__optimum3DFemale.lastLoadError=error?.stack||error?.message||String(error);
  window.__optimum3DFemale.lastLoadErrorId=id;
  console.error("Female model load failed:",error);if(femaleBodyModelSelect)femaleBodyModelSelect.value=femaleBodyModelId;
  setStatus("Female model failed to load",true);$("#female-model-articulation-note").textContent=error?.message||String(error);return false;
 }
}
femaleBodyModelSelect?.addEventListener("change",()=>{void setFemaleBodyModel(femaleBodyModelSelect.value);});
let modelCreatorComponentMeshes=new Map(),modelCreatorComponentSources=[],modelCreatorComponentKey=null,selectedModelCreatorComponent="head-neck",modelCreatorComponentWidths=new Map(),suppressModelCreatorAutoBuild=false;
const modelCreatorPartSourceInfo=new WeakMap();
const creatorComponentLabels={"head-neck":"Head & Neck","upper-torso":"Upper Torso","lower-torso":"Lower Torso","left-arm":"Left Arm","right-arm":"Right Arm","left-leg":"Left Leg","right-leg":"Right Leg","left-foot":"Left Foot","right-foot":"Right Foot"};
function clearModelCreatorComponentMeshes(restoreSources=true){
 for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){mesh.removeFromParent();mesh.geometry?.dispose();}
 if(restoreSources)for(const source of modelCreatorComponentSources)if(source?.parent)source.visible=true;
 modelCreatorComponentMeshes=new Map();modelCreatorComponentSources=[];modelCreatorComponentKey=null;modelCreatorComponentWidths=new Map();
 const width=document.querySelector("#creator-component-width"),widthValue=document.querySelector("#creator-component-width-value"),widthReset=document.querySelector("#creator-component-width-reset");if(width){width.value="100";width.disabled=true;}if(widthValue)widthValue.textContent="100%";if(widthReset)widthReset.disabled=true;
 const select=document.querySelector("#creator-component-select");
 if(select){select.innerHTML='<option value="">Split the selected model first</option>';select.disabled=true;}
}
function hideModelCreatorComponentMeshes(){
 for(const source of modelCreatorComponentSources)if(source?.parent)source.visible=true;
 for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes)mesh.visible=false;
 const select=document.querySelector("#creator-component-select");if(select)select.disabled=true;
 syncModelCreatorWidthControl();
}
function syncModelCreatorWidthControl(){
 const width=document.querySelector("#creator-component-width"),value=document.querySelector("#creator-component-width-value"),reset=document.querySelector("#creator-component-width-reset");
 const available=activeLayer==="skin"&&modelCreatorComponentMeshes.has(selectedModelCreatorComponent),factor=modelCreatorComponentWidths.get(selectedModelCreatorComponent)||1;
 if(width){width.value=String(Math.round(factor*100));width.disabled=!available;}
 if(value)value.textContent=Math.round(factor*100)+"%";
 if(reset)reset.disabled=!available;
}
function modelCreatorWidthAxes(component){return component.endsWith("-arm")?["y","z"]:component.endsWith("-foot")?["x","y"]:["x","z"];}
function setModelCreatorPositionComponent(position,vertex,axis,value){if(axis==="x")position.setX(vertex,value);else if(axis==="y")position.setY(vertex,value);else position.setZ(vertex,value);}
function captureModelCreatorBasePositions(source){
 const position=source?.geometry?.getAttribute("position");if(!position)return null;
 const base=new Float32Array(position.count*3);
 for(let vertex=0;vertex<position.count;vertex++){base[vertex*3]=position.getX(vertex);base[vertex*3+1]=position.getY(vertex);base[vertex*3+2]=position.getZ(vertex);}
 return base;
}
function restoreModelCreatorSplitPositions(split,base){
 const position=split?.geometry?.getAttribute("position"),indices=split?.sourceVertexIndices||[];
 if(!position||!base||indices.length!==position.count)return false;
 for(let vertex=0;vertex<indices.length;vertex++){const sourceIndex=indices[vertex],offset=sourceIndex*3;position.setXYZ(vertex,base[offset],base[offset+1],base[offset+2]);}
 position.needsUpdate=true;split.geometry.computeVertexNormals();split.geometry.computeBoundingBox();split.geometry.computeBoundingSphere();return true;
}
function applyModelCreatorComponentWidth(component,factor){
 const meshes=modelCreatorComponentMeshes.get(component)||[],axes=modelCreatorWidthAxes(component);
 for(const mesh of meshes){
  const position=mesh.geometry.getAttribute("position"),base=mesh.userData.modelCreatorBasePositions,center=mesh.userData.modelCreatorWidthCenter;
  if(!position||!base||!center)continue;
  for(let vertex=0;vertex<position.count;vertex++)for(const axis of axes){const axisIndex=axis==="x"?0:axis==="y"?1:2,baseIndex=vertex*3+axisIndex;setModelCreatorPositionComponent(position,vertex,axis,center[axisIndex]+(base[baseIndex]-center[axisIndex])*factor);}
  position.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
  const sourceInfo=modelCreatorPartSourceInfo.get(mesh),source=sourceInfo?.source,sourcePosition=source?.geometry?.getAttribute("position"),sourceBase=source?.userData?.modelCreatorBasePositions,sourceIndices=sourceInfo?.uniqueSourceVertexIndices||[];
  if(sourcePosition&&sourceBase&&center.length===3){
   for(const sourceIndex of sourceIndices)for(const axis of axes){const axisIndex=axis==="x"?0:axis==="y"?1:2,baseIndex=sourceIndex*3+axisIndex;setModelCreatorPositionComponent(sourcePosition,sourceIndex,axis,center[axisIndex]+(sourceBase[baseIndex]-center[axisIndex])*factor);}
   sourcePosition.needsUpdate=true;source.geometry.computeVertexNormals();source.geometry.computeBoundingBox();source.geometry.computeBoundingSphere();
   source.userData.modelCreatorComponentWidths||={};source.userData.modelCreatorComponentWidths[component]=factor;
  }
 }
 modelCreatorComponentWidths.set(component,factor);syncModelCreatorWidthControl();
}
function applySavedModelCreatorWidthsToSourceMeshes(profile){
 const widths=profile?.bodyComponentWidths||{};
 if(!Object.keys(widths).length)return false;
 const sources=getCurrentEditableMeshes().filter(mesh=>mesh?.isSkinnedMesh&&mesh.skeleton);
 if(!sources.length)return false;
 for(const source of sources){
  const position=source.geometry.getAttribute("position");
  if(!source.userData.modelCreatorBasePositions||source.userData.modelCreatorBasePositions.length!==position.count*3)source.userData.modelCreatorBasePositions=captureModelCreatorBasePositions(source);
  const base=source.userData.modelCreatorBasePositions,boneNames=source.skeleton.bones.map(bone=>bone.name),records=[],owners=new Map();
  source.userData.modelCreatorComponentWidths={...widths};
  for(const component of MODEL_CREATOR_BODY_COMPONENTS){
   const split=buildSkinnedBodyComponentGeometry(source.geometry,boneNames,component);
   if(!split.faceCount){split.geometry.dispose();continue;}
   restoreModelCreatorSplitPositions(split,base);
   const center=split.geometry.boundingBox.getCenter(new THREE.Vector3()).toArray(),indices=split.sourceVertexIndices||[];
   for(const index of indices)owners.set(index,(owners.get(index)||0)+1);
   records.push({component,center,indices});split.geometry.dispose();
  }
  for(const record of records){
   const factor=Number(widths[record.component]);const safeFactor=Number.isFinite(factor)&&factor>0?factor:1,axes=modelCreatorWidthAxes(record.component);
   for(const sourceIndex of record.indices){
    if(owners.get(sourceIndex)!==1)continue;
    for(const axis of axes){const axisIndex=axis==="x"?0:axis==="y"?1:2,baseIndex=sourceIndex*3+axisIndex;setModelCreatorPositionComponent(position,sourceIndex,axis,record.center[axisIndex]+(base[baseIndex]-record.center[axisIndex])*safeFactor);}
   }
  }
  position.needsUpdate=true;source.geometry.computeVertexNormals();source.geometry.computeBoundingBox();source.geometry.computeBoundingSphere();
 }
 return true;
}
function getModelCreatorSelectedSkinMeshes(){
 let meshes=[];
 if(activeSection==="female"){
  if(femaleBodyModelId==="female-overlay-v1")meshes=femaleOverlayVariant?.visibleMeshes?.()||[];
  else meshes=femaleBodyModelId==="base-female-v1"?(femalePosingBody?.visibleMeshes||[]):(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]);
 }else if(maleBodyModelId==="male-overlay-v1")meshes=maleOverlayVariant?.visibleMeshes?.()||[];
 else meshes=maleBodyModelId==="base-male-v1"?(malePosingBody?.visibleMeshes||[]):(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[]);
 // Decorative surface overlays (for example the separate vaginal-slit colour
 // detail) are intentionally static and stay attached to the model. Model
 // Creator splits only articulated skin meshes, so validate that same set.
 return meshes.filter(mesh=>mesh?.isSkinnedMesh&&mesh.skeleton);
}
function validateModelCreatorSkinCompatibility(){
 const sex=activeSection==="female"?"female":"male",masterBody=sex==="female"?femalePosingBody:malePosingBody;
 const masterMesh=(masterBody?.visibleMeshes||[]).find(mesh=>mesh?.isSkinnedMesh&&mesh.skeleton);
 const masterSkeleton=masterMesh?.skeleton,meshes=getModelCreatorSelectedSkinMeshes();
 const issues=[];
 if(!masterSkeleton)issues.push("The approved "+sex+" master skeleton is not loaded.");
 if(!meshes.length)issues.push("The selected "+sex+" skin has no loaded skinned meshes.");
 for(const mesh of meshes){
  if(!mesh.isSkinnedMesh||!mesh.skeleton){issues.push((mesh.name||"Skin mesh")+" is not rigged.");continue;}
  const sharesMasterBones=!!masterSkeleton&&mesh.skeleton.bones.length===masterSkeleton.bones.length&&mesh.skeleton.bones.every((bone,index)=>bone===masterSkeleton.bones[index]);if(masterSkeleton&&mesh.skeleton!==masterSkeleton&&!sharesMasterBones)issues.push((mesh.name||"Skin mesh")+" is not bound to the approved "+sex+" skeleton.");
  if(!mesh.geometry?.getAttribute("position")||!mesh.geometry?.getAttribute("skinIndex")||!mesh.geometry?.getAttribute("skinWeight"))issues.push((mesh.name||"Skin mesh")+" is missing required skinning attributes.");
  if(masterSkeleton&&mesh.skeleton.bones.length!==masterSkeleton.bones.length)issues.push((mesh.name||"Skin mesh")+" has an incompatible bone count.");
 }
 return{compatible:issues.length===0,sex,masterBoneCount:masterSkeleton?.bones?.length||0,meshCount:meshes.length,issues};
}
async function buildModelCreatorComponents(){
 const panel=document.querySelector("#model-creator-selector");if(!panel||panel.hidden)return false;
 const status=document.querySelector("#creator-component-status");
 if(activeLayer!=="skin"){if(status)status.textContent="Select the Skin layer before splitting or resizing body components.";return false;}
 if(activeSection==="male"&&!maleSkinReady){
  if(status)status.textContent="Loading the selected Male skin before splitting it into components…";
  if(!(await loadMaleSkin())){if(status)status.textContent="The Male skin could not be loaded, so no components were created.";return false;}
 }
 if(activeSection==="female"&&!femaleReady){
  if(status)status.textContent="Loading the selected Female skin before splitting it into components…";
  if(!(await loadFemaleModel())){if(status)status.textContent="The Female skin could not be loaded, so no components were created.";return false;}
 }
 if(activeSection==="male"&&maleBodyModelId!=="base-male-v1"&&maleBodyModelId!=="male-overlay-v1"&&!maleStaticModels.has(maleBodyModelId)){
  if(!(await setMaleBodyModel(maleBodyModelId))){if(status)status.textContent="The selected Male model could not be loaded.";return false;}
 }
 if(activeSection==="female"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.has(femaleBodyModelId)){
  if(!(await setFemaleBodyModel(femaleBodyModelId))){if(status)status.textContent="The selected Female model could not be loaded.";return false;}
 }
 const compatibility=validateModelCreatorSkinCompatibility();
 if(!compatibility.compatible){const status=document.querySelector("#creator-component-status");if(status)status.textContent="This skin cannot be split yet because it is not safely bound to the approved "+compatibility.sex+" skeleton: "+compatibility.issues.join(" ");return false;}
 const desiredKey=activeSection+":"+(activeSection==="female"?femaleBodyModelId:maleBodyModelId)+":"+String(document.querySelector("#creator-model-select")?.value||"");
 if(modelCreatorComponentKey===desiredKey&&modelCreatorComponentMeshes.size){
  for(const source of modelCreatorComponentSources)source.visible=false;
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes)mesh.visible=true;
  const select=document.querySelector("#creator-component-select");if(select)select.disabled=false;
  syncModelCreatorWidthControl();return true;
 }
 clearModelCreatorComponentMeshes(true);
 const sources=getCurrentEditableMeshes().filter(mesh=>mesh?.isSkinnedMesh&&mesh.skeleton);
 if(!sources.length){const status=document.querySelector("#creator-component-status");if(status)status.textContent="The selected model has no loaded articulated skin mesh to split yet.";return false;}
 const counts=Object.fromEntries(MODEL_CREATOR_BODY_COMPONENTS.map(key=>[key,0]));
 try{
  for(const source of sources){
   const boneNames=source.skeleton.bones.map(bone=>bone.name),sourcePosition=source.geometry.getAttribute("position");
   if(!source.userData.modelCreatorBasePositions||source.userData.modelCreatorBasePositions.length!==sourcePosition.count*3)source.userData.modelCreatorBasePositions=captureModelCreatorBasePositions(source);
   source.userData.modelCreatorComponentWidths||={};
   const sourceBase=source.userData.modelCreatorBasePositions;modelCreatorComponentSources.push(source);
   for(const component of MODEL_CREATOR_BODY_COMPONENTS){
    const split=buildSkinnedBodyComponentGeometry(source.geometry,boneNames,component);
    if(!split.faceCount){split.geometry.dispose();continue;}
    restoreModelCreatorSplitPositions(split,sourceBase);
    const part=source.clone(false);part.geometry=split.geometry;part.material=source.material;
    part.position.copy(source.position);part.quaternion.copy(source.quaternion);part.scale.copy(source.scale);
    part.matrix.copy(source.matrix);part.matrixAutoUpdate=source.matrixAutoUpdate;
    part.bind(source.skeleton,source.bindMatrix.clone());part.bindMode=source.bindMode;
    part.castShadow=source.castShadow;part.receiveShadow=source.receiveShadow;part.frustumCulled=false;
    part.name=(source.name||"Body skin")+" · "+creatorComponentLabels[component];
    part.userData={...source.userData,modelCreatorComponent:component,modelCreatorSourceName:source.name||"unnamed skin mesh"};modelCreatorPartSourceInfo.set(part,{source,sourceVertexIndices:split.sourceVertexIndices,uniqueSourceVertexIndices:[]});
    const partPosition=part.geometry.getAttribute("position");part.userData.modelCreatorBasePositions=new partPosition.array.constructor(partPosition.array);
    part.geometry.computeBoundingBox();part.userData.modelCreatorWidthCenter=part.geometry.boundingBox.getCenter(new THREE.Vector3()).toArray();
    part.visible=true;source.parent?.add(part);
    if(!modelCreatorComponentMeshes.has(component))modelCreatorComponentMeshes.set(component,[]);
    modelCreatorComponentMeshes.get(component).push(part);counts[component]+=split.faceCount;
   }
   source.visible=false;
  }
  const sourceOwners=new Map();
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){
   const sourceInfo=modelCreatorPartSourceInfo.get(mesh),source=sourceInfo?.source,indices=sourceInfo?.sourceVertexIndices||[];
   if(!sourceOwners.has(source))sourceOwners.set(source,new Map());
   const owners=sourceOwners.get(source);for(const index of indices)owners.set(index,(owners.get(index)||0)+1);
  }
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){
   const sourceInfo=modelCreatorPartSourceInfo.get(mesh),owners=sourceOwners.get(sourceInfo?.source),indices=sourceInfo?.sourceVertexIndices||[];
   if(sourceInfo)sourceInfo.uniqueSourceVertexIndices=indices.filter(index=>owners?.get(index)===1);
  }
  const available=MODEL_CREATOR_BODY_COMPONENTS.filter(component=>(modelCreatorComponentMeshes.get(component)||[]).length);
  if(!available.length)throw new Error("No anatomical components could be extracted from this model's skin rig.");
  const select=document.querySelector("#creator-component-select");
  if(select){select.innerHTML="";for(const component of available){const option=document.createElement("option");option.value=component;option.textContent=creatorComponentLabels[component]+" · "+counts[component].toLocaleString()+" faces";select.append(option);}selectedModelCreatorComponent=available[0];select.value=selectedModelCreatorComponent;select.disabled=false;}
  const restoredWidths=Object.assign({},...sources.map(source=>source.userData.modelCreatorComponentWidths||{}));
  for(const component of available){const factor=Number(restoredWidths[component]);modelCreatorComponentWidths.set(component,Number.isFinite(factor)&&factor>0?factor:1);}
  modelCreatorComponentKey=desiredKey;
  for(const [component,width] of Object.entries(restoredWidths))if(modelCreatorComponentMeshes.has(component)&&Number(width)!==1)applyModelCreatorComponentWidth(component,Number(width));
  syncModelCreatorWidthControl();
  const status=document.querySelector("#creator-component-status");
  if(status)status.textContent=available.length+" independent components created. "+compatibility.sex+" skin is bound to its approved "+compatibility.sex+" skeleton ("+compatibility.masterBoneCount+" bones). All sections remain visible together.";
  return true;
 }catch(error){
  clearModelCreatorComponentMeshes(true);
  const status=document.querySelector("#creator-component-status");
  if(status)status.textContent="Could not split this model safely: "+(error?.message||String(error));
  return false;
 }
}
document.querySelector("#creator-save-model")?.addEventListener("click",()=>{
 const name=(document.querySelector("#creator-save-name")?.value||"").trim(),sourceName=document.querySelector("#model-save-name"),status=document.querySelector("#creator-component-status");
 if(!name){if(status)status.textContent="Enter a name before saving this model.";document.querySelector("#creator-save-name")?.focus();return;}
 if(sourceName)sourceName.value=name;
 document.querySelector("#model-save")?.click();
});
document.querySelector("#creator-split-model")?.addEventListener("click",buildModelCreatorComponents);
document.querySelector("#creator-component-select")?.addEventListener("change",event=>{
 selectedModelCreatorComponent=event.currentTarget.value;
 const status=document.querySelector("#creator-component-status");
 syncModelCreatorWidthControl();
 if(status)status.textContent=(creatorComponentLabels[selectedModelCreatorComponent]||"Body component")+" selected. Its geometry is independent and remains connected to the model's skeleton.";
});
document.querySelector("#creator-component-width")?.addEventListener("input",event=>{
 const factor=Number(event.currentTarget.value)/100;
 applyModelCreatorComponentWidth(selectedModelCreatorComponent,factor);
 const status=document.querySelector("#creator-component-status");
 if(status)status.textContent=(creatorComponentLabels[selectedModelCreatorComponent]||"Body component")+" width set to "+Math.round(factor*100)+"%.";
});
document.querySelector("#creator-component-width-reset")?.addEventListener("click",()=>{
 applyModelCreatorComponentWidth(selectedModelCreatorComponent,1);
 const status=document.querySelector("#creator-component-status");
 if(status)status.textContent=(creatorComponentLabels[selectedModelCreatorComponent]||"Body component")+" width reset to 100%.";
});
function select(tab){
  const wasModelCreator=tabs.some(item=>item.dataset.section==="model-creator"&&item.getAttribute("aria-selected")==="true");
  tabs.forEach(t=>t.setAttribute("aria-selected",String(t===tab)));panel.setAttribute("aria-labelledby",tab.id);
  const requestedSection=tab.dataset.section,modelCreator=requestedSection==="model-creator";
  if(wasModelCreator&&!modelCreator)hideModelCreatorComponentMeshes();
  if(modelCreator&&!wasModelCreator&&(activeSection==="male"||activeSection==="female")){
   const selector=document.querySelector("#creator-model-select"),current=String(selector?.value||""),savedSex=current.startsWith("saved:")?current.split(":")[1]:null;
   if(selector&&savedSex!==activeSection){const currentId=activeSection==="female"?femaleBodyModelId:maleBodyModelId,currentChoice=activeSection+":"+currentId;if([...selector.options].some(option=>option.value===currentChoice))selector.value=currentChoice;}
  }
  const creatorChoice=document.querySelector("#creator-model-select")?.value||"male:base-male-v1";
  const section=modelCreator?((creatorChoice.startsWith("female:")||creatorChoice.startsWith("saved:female:"))?"female":"male"):requestedSection;
  const modelCreatorPanel=document.querySelector("#model-creator-selector");
  if(modelCreatorPanel)modelCreatorPanel.hidden=!modelCreator;
  const viewerPartSelector=document.querySelector("#viewer-part-selector");
  if(viewerPartSelector)viewerPartSelector.hidden=modelCreator;
  saveSectionCamera(activeSection);if(section==="parts"&&(activeSection==="male"||activeSection==="female"))viewerPartsSex=activeSection;if(activeSection==="parts"&&section!=="parts"){const saved=window.__optimumAppearance?.state?.();femalePartsRoot.visible=false;if(saved?.male)applyAppearanceSelection("male",saved.male);if(saved?.female)applyAppearanceSelection("female",saved.female);partsPreviewSelection={sex:null,kind:null,value:null};}activeSection=section;if(section==="female"&&!femaleReady&&!modelCreator)void loadFemaleModel();if(section==="male"&&!modelCreator&&activeLayer==="skin"&&maleReady&&!maleSkinReady)void loadMaleSkin();refreshViewerPartSelectors(section==="female"?"female":section==="parts"?viewerPartsSex:"male");femalePartsRoot.visible=section==="female"&&activeLayer==="skin"&&femaleGenitaliaSelect?.value!=="none"&&femalePartsRoot.children.length>0;syncBodyModelSelectors();if(modelCreator){$("#male-body-model-selector").hidden=true;$("#female-body-model-selector").hidden=true;}if(section==="parts"){syncPartsMainModelSelector();applyPartsVisibility();}syncModelEditComponentOptions();const male=section==="male",female=section==="female",parts=section==="parts",staging=section==="staging";syncLegacyAttachmentParent();controls.minDistance=.035;controls.maxDistance=staging?12:6;
  if(partsViewToolbar)partsViewToolbar.hidden=!parts;
 $("#model-editing-widget").hidden=!(!parts&&(male||female));$("#model-erasing-widget").hidden=!(!parts&&(male||female));
 modelEditTool="select";if($("#model-edit-tool"))$("#model-edit-tool").value="select";canvas.style.cursor="default";syncControlCentreModes();
  if(!staging){maleAppearance?.setVisible(male);femaleAppearance?.setVisible(female);maleAppearance?.setClothingVisible?.(male&&activeLayer==="skin");femaleAppearance?.setClothingVisible?.(female&&activeLayer==="skin");}
  maleSkinRoot.visible=false;femaleSkinRoot.visible=false;femaleSkinLayer?.setVisible(false);
  if(!staging){syncMaleBodyVisibility();syncFemaleBodyVisibility();syncFemaleRigControls();}
  if(!staging){maleRoot.traverse(o=>{if(o.userData?.skinLayer){if(o.userData?.legacyAnatomyPart)o.visible=!parts&&externalAnatomySelect.value==="legacy-1"&&male&&activeLayer==="skin"&&!partsLegacyRemoved;else o.visible=!parts&&!!o.userData?.posingBody&&!o.userData?.modelEditSourceHidden&&male&&activeLayer==="skin";}});syncMaleBodyVisibility();}
  legacyAnatomyRoot.visible=parts?(partsTargetSelect?.value==="legacy-1"&&!partsBoneView&&!partsLegacyRemoved):(externalAnatomySelect.value==="legacy-1"&&(male&&activeLayer==="skin")&&!partsLegacyRemoved);syncLegacyPelvicSurfaceVisibility();
  externalAnatomyRoot.visible=parts?(partsTargetSelect?.value!=="legacy-1"&&!partsBoneView):(male&&externalAnatomyAttached);
  skinLayerNotice.hidden=activeLayer==="skin"||parts||(male&&maleReady)||(female&&femaleSkinLayer?.ready);
  skinLayerNotice.textContent=female?"The female skin layer follows the articulated rig. Select Skeleton to inspect the bones underneath.":"The male skin shell is a separate articulated layer. Select Skeleton to inspect the rig underneath.";
  canvas.style.display="block";label.style.display="";hint.style.display="";
  placeholder.hidden=true;rigPanel.hidden=parts||staging||modelCreator;stagingPanel.hidden=!staging;$("#apparel-panel").hidden=!parts;document.querySelector(".layer-tabs").hidden=parts||staging;
  maleRoot.visible=male||parts;femaleRoot.visible=female;if(parts){refreshPartsEditor();syncPartsViewButtons();syncPartsEmptyState();}stageItems.forEach(item=>item.root.visible=staging);if(staging){stageRefreshChoices();label.textContent="STAGING · MULTI-MODEL SCENE";hint.textContent="Touch a model to select it, then drag to reposition · Orbit with empty-space drag";setStatus("Scene staging ready");stageRefresh();if(stageItems.length)stageFrame();}
  document.querySelectorAll('[data-widget-id="saved-models"],[data-widget-id="parts-library"]').forEach(widget=>widget.hidden=parts);
  document.querySelectorAll('[data-widget-id="external-anatomy"],[data-widget-id="interchangeable-assembly"],[data-widget-id="apparel-placement"]').forEach(widget=>widget.hidden=!male);
  document.querySelectorAll('[data-appearance-panel="male"]').forEach(widget=>widget.hidden=!male);
  document.querySelectorAll('[data-appearance-panel="female"],[data-widget-id="female-breast-controls"]').forEach(widget=>widget.hidden=!female);
  if(!staging){maleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=parts?(!partsHideMain&&partsBoneView&&/^pelvis$/i.test(o.name)):!(male&&activeLayer==="skin");});femaleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=!(female&&activeLayer==="skin");});}
  if(male||female){joints=male?maleJoints:femaleJoints;pivots=male?malePivots:femalePivots;label.textContent=male?(activeLayer==="skin"&&maleSkinReady?"MALE SKIN · ARTICULATED OUTER SHELL":"MALE SKELETON · ARTICULATED RIG"):(activeLayer==="skin"&&femaleSkinLayer?.ready?((femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"||!!femaleStaticModels.get(femaleBodyModelId)?.articulated)?"FEMALE SKIN · ARTICULATED OUTER SHELL":"FEMALE SKIN · NON-ARTICULATED MODEL"):((femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")?"FEMALE SKELETON · ARTICULATED RIG":"FEMALE SKELETON · ARTICULATED REFERENCE"));
   if(male&&maleReady){if(!restoreSectionCamera("male"))frameModel(maleRoot);}if(female&&femaleReady){if(!restoreSectionCamera("female"))frameModel(femaleRoot);}
   setStatus(male?(maleReady?"New male skeleton ready":"Loading new male skeleton"):(femaleReady?"New female skeleton ready":"Loading new female skeleton"));
  }else if(staging){label.textContent="STAGING · MULTI-MODEL SCENE";hint.textContent="Touch a model to select it, then drag to reposition · Orbit with empty-space drag";if(!stageItems.length){controls.target.set(0,.85,0);camera.position.set(0,1.2,3.5);controls.update();}setStatus("Scene staging ready");}else{title.textContent=copy.parts[0];description.textContent=copy.parts[1];label.textContent="MALE EXTERNAL ANATOMY · INTERCHANGEABLE ASSEMBLY";label.style.display="none";hint.textContent="Drag to orbit · Pinch or scroll to zoom";if(!restoreSectionCamera("parts")){controls.target.set(0,.88,.12);camera.position.set(.78,.96,.74);controls.update();}setStatus("External anatomy close-up ready");}
  if(modelCreator&&!suppressModelCreatorAutoBuild){
   if(creatorChoice.startsWith("saved:")){
    const [,savedSex,indexText]=creatorChoice.split(":");const savedList=document.querySelector("#model-saved-list");
    clearModelCreatorComponentMeshes(true);
    if(savedList){savedList.value=indexText;document.querySelector("#model-load")?.click();}
   }else{
    void (async()=>{
     if(section==="male"){if(!maleReady)await loadMaleModel();await setMaleBodyModel(maleBodyModelId);}
     else{if(!femaleReady)await loadFemaleModel();await setFemaleBodyModel(femaleBodyModelId);}
     if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true")buildModelCreatorComponents();
    })();
   }
  }
 }

 
 const layerTabs=[...document.querySelectorAll(".layer-tab")];
 const skinLayerNotice=(()=>{
  const notice=document.createElement("div");
  notice.id="skin-layer-notice";
  notice.hidden=true;
  notice.style.cssText="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;max-width:min(88%,420px);padding:16px 18px;border:1px solid #3a5879;border-radius:14px;background:#0b1524ee;color:#d9e8fa;text-align:center;font-size:12px;line-height:1.6;pointer-events:none";
  notice.textContent="The male skin shell is a separate articulated layer. Select Skeleton to inspect the rig underneath.";
  document.querySelector(".viewport").appendChild(notice);
  return notice;
 })();
 function selectLayer(tab){
  layerTabs.forEach(t=>t.setAttribute("aria-selected",String(t===tab)));
  activeLayer=tab.dataset.layer;const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";if(creatorActive&&activeLayer==="skeleton")hideModelCreatorComponentMeshes();if(activeSection==="male"&&activeLayer==="skin"&&maleReady&&!maleSkinReady){setStatus("Loading male skin layer");void loadMaleSkin();}syncBodyModelSelectors();syncControlCentreModes();
 $("#model-editing-widget").hidden=activeSection==="parts";$("#model-erasing-widget").hidden=activeSection==="parts";
 modelEditTool="select";if($("#model-edit-tool"))$("#model-edit-tool").value="select";canvas.style.cursor="default";syncModelEditComponentOptions();
  legacyAnatomyRoot.visible=externalAnatomySelect.value==="legacy-1"&&activeSection==="male"&&activeLayer==="skin"&&!partsLegacyRemoved;syncLegacyPelvicSurfaceVisibility();
  // Keep the skeleton visible as the underlying reference. The separate skin
  // groups are ready for independent loading/removal once skin assets exist.
  maleSkinRoot.visible=false;
  maleRoot.traverse(o=>{if(o.userData?.skinLayer){if(o.userData?.legacyAnatomyPart)o.visible=activeSection==="male"&&activeLayer==="skin"&&externalAnatomySelect.value==="legacy-1"&&!partsLegacyRemoved;else o.visible=!!o.userData?.posingBody&&!o.userData?.modelEditSourceHidden&&activeSection==="male"&&activeLayer==="skin";}if(o.userData?.skeletonLayer)o.visible=!(activeSection==="male"&&activeLayer==="skin");});
  const shoulderTransitions=maleRoot.userData.maleSkinSections?.["shoulder-web"];if(shoulderTransitions)shoulderTransitions.visible=activeSection==="male"&&activeLayer==="skin";

  femaleSkinRoot.visible=false;femaleSkinLayer?.setVisible(false);
  syncMaleBodyVisibility();
  syncFemaleBodyVisibility();syncFemaleRigControls();
  maleAppearance?.setClothingVisible?.(activeSection==="male"&&activeLayer==="skin");
  femaleAppearance?.setClothingVisible?.(activeSection==="female"&&activeLayer==="skin");
  femaleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=!(activeSection==="female"&&activeLayer==="skin");});
  femalePartsRoot.visible=activeSection==="female"&&activeLayer==="skin"&&femaleGenitaliaSelect?.value!=="none"&&femalePartsRoot.children.length>0;
  skinLayerNotice.hidden=activeLayer==="skin"||(activeSection==="male"&&maleReady)||(activeSection==="female"&&femaleSkinLayer?.ready);
  skinLayerNotice.textContent=activeSection==="female"?"The female skin layer follows the articulated rig. Select Skeleton to inspect the bones underneath.":"The male skin shell is a separate articulated layer. Select Skeleton to inspect the rig underneath.";
  if(activeLayer==="skeleton"){label.textContent=activeSection==="female"&&femaleBodyModelId!=="base-female-v1"?"FEMALE SKELETON · ARTICULATED REFERENCE":(activeSection==="male"?"MALE":"FEMALE")+" SKELETON · ARTICULATED RIG";setStatus(activeSection==="female"&&femaleBodyModelId!=="base-female-v1"?"Reference skeleton is not linked to the selected non-articulated body":"Skeleton layer selected");}
  else if(activeSection==="male"&&maleSkinReady){label.textContent="MALE SKIN · ARTICULATED OUTER SHELL";setStatus("Male skin shell loaded · articulated sections");}
  else if(activeSection==="female"&&femaleSkinLayer?.ready){label.textContent=(femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")?"FEMALE SKIN · ARTICULATED OUTER SHELL":"FEMALE SKIN · NON-ARTICULATED MODEL";setStatus((femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"||!!femaleStaticModels.get(femaleBodyModelId)?.articulated)?"Female skin shell loaded · articulated sections":"Non-articulated female model loaded");}
  else setStatus("Skin layer workspace · awaiting skin asset");
  if(creatorActive&&activeLayer==="skin")buildModelCreatorComponents();
 }
 layerTabs.forEach(tab=>{
  const activate=()=>selectLayer(tab);
  tab.addEventListener("click",activate);
  tab.addEventListener("pointerup",event=>{if(event.pointerType==="touch"){event.preventDefault();activate();}},{passive:false});
  tab.addEventListener("touchend",event=>{event.preventDefault();activate();},{passive:false});
 });

 tabs.forEach((tab,i)=>{
 const activate=()=>select(tab);
 // iOS Safari can leave a synthesized click behind after touch interaction.
 // Activate directly on touch/pointer release as well as click so tabs respond
 // consistently to a real finger tap and to mouse/keyboard input.
 tab.addEventListener("pointerup",event=>{if(event.pointerType==="touch"){event.preventDefault();activate();}},{passive:false});
 tab.addEventListener("touchend",event=>{event.preventDefault();activate();},{passive:false});
 tab.addEventListener("click",activate);
 tab.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const n=e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;select(tabs[n]);tabs[n].focus();});
});
  const modelCreatorTab=tabs.find(tab=>tab.dataset.section==="model-creator");
 const creatorModelSelect=$("#creator-model-select"),creatorSkeletonSelect=$("#creator-skeleton-select"),creatorSkinSelect=$("#creator-skin-select");
 creatorSkeletonSelect?.addEventListener("change",()=>{
  if(!modelCreatorTab)return;
  const sex=creatorSkeletonSelect.value==="female"?"female":"male",id=sex==="female"?"base-female-v1":"base-male-v1";
  if(creatorModelSelect)creatorModelSelect.value=sex+":"+id;
  if(creatorSkinSelect)creatorSkinSelect.value=sex;
  clearModelCreatorComponentMeshes(true);
  suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
  void (async()=>{
   if(sex==="female"){if(femaleBodyModelSelect)femaleBodyModelSelect.value=id;await setFemaleBodyModel(id);}
   else{if(maleBodyModelSelect)maleBodyModelSelect.value=id;await setMaleBodyModel(id);}
   const skeletonTab=document.querySelector("#skeleton-layer-tab");if(skeletonTab)selectLayer(skeletonTab);
  })();
 });
 creatorSkinSelect?.addEventListener("change",()=>{
  if(!modelCreatorTab)return;
  const sex=creatorSkinSelect.value==="female"?"female":"male",id=sex==="female"?"base-female-v1":"base-male-v1";
  if(creatorModelSelect)creatorModelSelect.value=sex+":"+id;
  if(creatorSkeletonSelect)creatorSkeletonSelect.value=sex;
  clearModelCreatorComponentMeshes(true);
  suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
  void (async()=>{
   if(sex==="female"){if(femaleBodyModelSelect)femaleBodyModelSelect.value=id;await setFemaleBodyModel(id);}
   else{if(maleBodyModelSelect)maleBodyModelSelect.value=id;await setMaleBodyModel(id);}
   const skinTab=document.querySelector("#skin-layer-tab");if(skinTab)selectLayer(skinTab);
  })();
 });
 creatorModelSelect?.addEventListener("change",()=>{
  if(!modelCreatorTab)return;
  clearModelCreatorComponentMeshes(true);
  const choice=String(creatorModelSelect.value||"male:base-male-v1");
  if(choice.startsWith("saved:")){
   const [,sex,indexText]=choice.split(":"),index=Number(indexText),profile=profileStore()[index];
   if(!profile)return;
   if(creatorSkeletonSelect)creatorSkeletonSelect.value=sex;
   if(creatorSkinSelect)creatorSkinSelect.value=sex;
   suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
   if(modelList)modelList.value=String(index);
   const skinTab=document.querySelector("#skin-layer-tab");if(skinTab)selectLayer(skinTab);
   $("#model-load")?.click();
   return;
  }
  const [sex,id]=choice.split(":");
  if(creatorSkeletonSelect)creatorSkeletonSelect.value=sex==="female"?"female":"male";
  if(creatorSkinSelect)creatorSkinSelect.value=sex==="female"?"female":"male";
  suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
  void (async()=>{
   if(sex==="female"){if(femaleBodyModelSelect)femaleBodyModelSelect.value=id;await setFemaleBodyModel(id);}
   else{if(maleBodyModelSelect)maleBodyModelSelect.value=id;await setMaleBodyModel(id);}
   // Choosing a model in Model Creator starts in Skin; the user can switch to Skeleton explicitly afterward.
   if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true"){
    const skinTab=document.querySelector("#skin-layer-tab");if(skinTab)selectLayer(skinTab);
    buildModelCreatorComponents();
   }
  })();
 });
 const refreshProfiles=()=>{
  const rows=profileStore();
  if(modelList){modelList.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=rows.length?"Choose a saved model":"No saved models yet";modelList.append(empty);rows.forEach((row,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=(row.section==="female"?"Female · ":"Male · ")+row.name;modelList.append(o);});}
  if(creatorModelSelect){
   const selected=creatorModelSelect.value;
   creatorModelSelect.querySelector('optgroup[data-saved-models="true"]')?.remove();
   if(rows.length){const group=document.createElement("optgroup");group.label="Saved models on this device";group.dataset.savedModels="true";rows.forEach((row,i)=>{const option=document.createElement("option");option.value="saved:"+(row.section==="female"?"female":"male")+":"+i;option.textContent=(row.section==="female"?"Saved Female · ":"Saved Male · ")+row.name;group.append(option);});creatorModelSelect.append(group);}
   if([...creatorModelSelect.options].some(option=>option.value===selected))creatorModelSelect.value=selected;
  }
 };
// Named model profiles and shared component catalogue (device-local, offline-first).
 const modelProfilesKey="optimum-3d-editor-model-profiles-v1";
 const modelNameInput=$("#model-save-name"),modelList=$("#model-saved-list"),modelStatus=$("#model-save-status");
 const partLibrary=$("#model-part-library"),partStatus=$("#model-part-status");
 const profileStore=()=>{try{const v=JSON.parse(localStorage.getItem(modelProfilesKey)||"[]");return Array.isArray(v)?v:[];}catch(_){return[];}};
 const refreshComponentLibrary=()=>{if(!partLibrary)return;const saved=readPartsSaves().filter(x=>x.name&&x.target),created=readCreatedParts().map((record,index)=>({record,index})).filter(({record})=>record.name&&record.geometry?.positions?.length),body=readBodyComponents().map((record,index)=>({record,index})).filter(({record})=>record.name&&record.payloadKey);partLibrary.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=saved.length||created.length||body.length?"Choose a saved part":"No saved parts yet";partLibrary.append(empty);const category=value=>(value||"body-parts").replace(/-/g," ");body.forEach(({record,index})=>{const option=document.createElement("option");option.value="body:"+index;option.textContent=record.name+" · "+category(record.category)+" · "+record.sex+" · Body component";partLibrary.append(option);});created.forEach(({record,index})=>{const option=document.createElement("option");option.value="created:"+index;option.textContent=record.name+" · "+category(record.category)+" · "+(record.sex||"custom")+" · Created part";partLibrary.append(option);});saved.forEach((record,index)=>{const option=document.createElement("option");option.value="saved:"+index;option.textContent=record.name+" · "+category(record.category)+" · Saved edit (not attachable)";option.disabled=true;partLibrary.append(option);});};
 const encodePaintBytes=bytes=>{let binary="";for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));return btoa(binary);};
 const decodePaintBytes=value=>{const binary=atob(String(value||"")),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes;};
 function captureModelProfile(name){
  const section=activeSection==="female"?"female":"male",set=section==="female"?femalePivots:malePivots,bodyMeshes=section==="female"?(femaleBodyModelId!=="base-female-v1"?(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]):(femalePosingBody?.visibleMeshes||[])):(maleBodyModelId!=="base-male-v1"?(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[]):(malePosingBody?.visibleMeshes||[]));
  return{version:3,name,section,bodyComponentWidths:Object.assign({},...getCurrentEditableMeshes().map(mesh=>mesh.userData.modelCreatorComponentWidths||{})),pose:activePoses[section]||"neutral",joints:set.all.map(p=>({name:p.name,rotation:p.rotation.toArray()})),bodyJoints:(section==="female"?femalePosingBody:malePosingBody)?.all?.map(p=>({name:p.name,rotation:[p.userData.optimumDelta.x,p.userData.optimumDelta.y,p.userData.optimumDelta.z]}))||[],bodyMeshTransforms:bodyMeshes.map(mesh=>{const editable=modelEditCopies.get(mesh)||mesh;return{name:mesh.name,position:editable.position.toArray(),rotation:editable.rotation.toArray(),scale:editable.scale.toArray()};}),bodyMeshEdits:bodyMeshes.flatMap(mesh=>{const editable=modelEditCopies.get(mesh);if(!editable?.userData?.partsErasedFaces&&!editable?.userData?.partsHiddenFaces)return[];return[{name:mesh.name,erased:[...(editable.userData.partsErasedFaces||[])],hidden:[...(editable.userData.partsHiddenFaces||[])]}];}),bodyMeshPaint:bodyMeshes.flatMap(mesh=>{const editable=modelEditCopies.get(mesh),color=editable?.geometry?.getAttribute("color"),mask=editable?.userData?.paintMask;if(!color||!mask)return[];return[{name:mesh.name,colors:encodePaintBytes(new Uint8Array(color.array.buffer,color.array.byteOffset,color.array.byteLength)),painted:encodePaintBytes(mask),baseTone:editable.userData.paintBaseTone||null}];}),breastControls:section==="female"?{size:Number(breastSize?.value||1),lift:Number(breastLift?.value||0),spacing:Number(breastSpacing?.value||1)}:null,bodyModelId:section==="female"?femaleBodyModelId:maleBodyModelId,appearance:(()=>{const saved=window.__optimumAppearance?.state?.()?.[section];return saved?{...saved,genitalia:section==="male"?externalAnatomySelect.value:saved.genitalia}:null;})(),appearancePlacement:(()=>{const roots=section==="male"?maleAppearance?.roots:femaleAppearance?.roots;if(!roots)return null;return{hair:{position:roots.hair.position.toArray(),rotation:roots.hair.rotation.toArray(),scale:roots.hair.scale.toArray()},eyes:{position:roots.eyes.position.toArray(),rotation:roots.eyes.rotation.toArray(),scale:roots.eyes.scale.toArray()},clothing:roots.clothing.children.map(item=>({style:item.userData.clothingStyle,position:item.position.toArray(),rotation:item.rotation.toArray(),scale:item.scale.toArray()}))};})(),optionalAnatomy:section==="male"&&externalAnatomyAttached,preset:externalAnatomySelect.value,placement:{position:externalAnatomyRoot.position.toArray(),rotation:externalAnatomyRoot.rotation.toArray(),scale:externalAnatomyRoot.scale.toArray()},savedAt:new Date().toISOString()};
 }
 $("#model-save")?.addEventListener("click",async()=>{
  const name=(modelNameInput?.value||"").trim();if(!name){modelStatus.textContent="Enter a name before saving.";modelNameInput?.focus();return;}
  if(activeSection!=="male"&&activeSection!=="female"){modelStatus.textContent="Open the male or female screen before saving a model.";return;}
  modelStatus.textContent="Preparing model to save…";
  if(activeSection==="male"&&!maleSkinReady){const ready=await loadMaleSkin();if(!ready){modelStatus.textContent="Could not prepare the male skin for saving.";return;}}
  if(activeSection==="female"&&!femaleReady){const ready=await loadFemaleModel();if(!ready){modelStatus.textContent="Could not prepare the female model for saving.";return;}}
  const rows=profileStore(),section=activeSection,found=rows.findIndex(x=>x.name.toLowerCase()===name.toLowerCase()&&x.section===section),payload=captureModelProfile(name);
  if(found>=0)rows[found]=payload;else rows.push(payload);
  try{localStorage.setItem(modelProfilesKey,JSON.stringify(rows));refreshProfiles();modelList.value=String(found>=0?found:rows.length-1);modelStatus.textContent="Saved “"+name+"” on this device. The default model remains unchanged.";if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true"){const creatorStatus=document.querySelector("#creator-component-status");if(creatorStatus)creatorStatus.textContent="Saved “"+name+"” on this device. The default model remains unchanged.";const creatorName=document.querySelector("#creator-save-name");if(creatorName)creatorName.value="";}}catch(error){modelStatus.textContent="Could not save: "+(error?.message||String(error));}
 });
 $("#model-load")?.addEventListener("click",async()=>{
  const profile=profileStore()[Number(modelList?.value)];if(!profile)return;
  const target=profile.section==="female"?"female":"male";if(target!==activeSection){modelStatus.textContent="Open the "+target+" screen to load this model.";return;}
  modelStatus.textContent="Loading saved model…";
  if(target==="female"&&profile.bodyModelId){const ready=await setFemaleBodyModel(profile.bodyModelId);if(!ready){modelStatus.textContent="Could not load the saved female body model.";return;}}
  if(target==="male"&&profile.bodyModelId){const ready=await setMaleBodyModel(profile.bodyModelId);if(!ready){modelStatus.textContent="Could not load the saved male body model.";return;}}
  const set=target==="female"?femalePivots:malePivots;
  set.all.forEach((p,i)=>{const saved=profile.joints?.[i];p.rotation.fromArray(saved&&saved.name===p.name?saved.rotation:[0,0,0]);});
  const body=target==="female"?femalePosingBody:malePosingBody;const bodyMeshes=target==="female"&&femaleBodyModelId!=="base-female-v1"?(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]):target==="male"&&maleBodyModelId!=="base-male-v1"?(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[]):(body?.visibleMeshes||[]);const savedTransforms=new Map((profile.bodyMeshTransforms||[]).map(saved=>[saved.name,saved]));for(const source of bodyMeshes){const mesh=resetIndependentEditableCopy(source),saved=savedTransforms.get(source.name);if(saved){mesh.position.fromArray(saved.position||[0,0,0]);mesh.rotation.fromArray(saved.rotation||[0,0,0]);mesh.scale.fromArray(saved.scale||[1,1,1]);}mesh.updateMatrixWorld(true);}for(const saved of profile.bodyMeshEdits||[]){const source=bodyMeshes.find(item=>item.name===saved.name);if(!source)continue;const mesh=makeIndependentEditableCopy(source);ensurePartsBase(mesh);mesh.userData.partsErasedFaces=new Set(saved.erased||[]);mesh.userData.partsHiddenFaces=new Set(saved.hidden||[]);rebuildPartsGeometry(mesh);}for(const saved of profile.bodyMeshPaint||[]){const source=bodyMeshes.find(item=>item.name===saved.name);if(!source)continue;const mesh=makeIndependentEditableCopy(source);let geometry=mesh.geometry;const colors=decodePaintBytes(saved.colors),mask=decodePaintBytes(saved.painted);let position=geometry.getAttribute("position");if(colors.length!==position.count*3||mask.length!==position.count){const index=geometry.getIndex();if(!index||colors.length!==index.count*3||mask.length!==index.count)continue;const expanded=geometry.toNonIndexed();geometry.dispose();mesh.geometry=geometry=expanded;position=geometry.getAttribute("position");}geometry.setAttribute("color",new THREE.Uint8BufferAttribute(colors,3,true));mesh.userData.paintMask=mask;mesh.userData.paintBaseTone=saved.baseTone||null;for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material){material.vertexColors=true;material.color?.set("#ffffff");material.needsUpdate=true;}}for(const bone of body?.all||[]){const saved=profile.bodyJoints?.find(item=>item.name===bone.name),rotation=saved?.rotation||[0,0,0];resetPosingBodyJoint(bone);setPosingBodyJoint(THREE,bone,"x",Number(rotation[0])||0);setPosingBodyJoint(THREE,bone,"y",Number(rotation[1])||0);setPosingBodyJoint(THREE,bone,"z",Number(rotation[2])||0);}
  syncBodyModelSelectors();
  if(target==="female"&&profile.breastControls){breastSize.value=String(profile.breastControls.size??1);breastLift.value=String(profile.breastControls.lift??0);breastSpacing.value=String(profile.breastControls.spacing??1);applyFemaleBreastControls();}
  activePoses[target]=profile.pose||"neutral";if(target==="male"){
   externalAnatomyAttached=!!profile.optionalAnatomy;
   if(externalAnatomyAttached){externalAnatomySelect.value=profile.preset||"rest-medium";selectExternalAnatomy();if(externalAnatomySelect.value==="legacy-1"){legacyAnatomyRoot.visible=true;externalAnatomyRoot.visible=false;}else{externalAnatomyRoot.position.fromArray(profile.placement?.position||placementBase.toArray());externalAnatomyRoot.rotation.fromArray(profile.placement?.rotation||[0,0,0]);externalAnatomyRoot.scale.fromArray(profile.placement?.scale||[1,1,1]);}}
   else{externalAnatomySelect.value="none";externalAnatomyRoot.visible=false;legacyAnatomyRoot.visible=false;}syncLegacyPelvicSurfaceVisibility();
  }
  if(profile.appearance&&window.__optimumAppearance?.set){for(const kind of ["hair","eyes","genitalia","clothing","clothingColor","skinTone","nippleColor","vaginalSlitColor","penisHeadColor"]){const value=profile.appearance[kind];if(value!==undefined)window.__optimumAppearance.set(target,kind,value);}}
  const appearanceRoots=target==="male"?maleAppearance?.roots:femaleAppearance?.roots;
  if(appearanceRoots&&profile.appearancePlacement){
   for(const kind of ["hair","eyes"]){const saved=profile.appearancePlacement[kind],root=appearanceRoots[kind];if(saved){root.position.fromArray(saved.position||root.position.toArray());root.rotation.fromArray(saved.rotation||root.rotation.toArray());root.scale.fromArray(saved.scale||root.scale.toArray());}}
   for(const saved of profile.appearancePlacement.clothing||[]){const item=appearanceRoots.clothing.children.find(child=>child.userData.clothingStyle===saved.style);if(item){item.position.fromArray(saved.position||item.position.toArray());item.rotation.fromArray(saved.rotation||item.rotation.toArray());item.scale.fromArray(saved.scale||item.scale.toArray());}}
  }
  (target==="male"?maleRoot:femaleRoot).updateMatrixWorld(true);frameModel(target==="male"?maleRoot:femaleRoot);modelStatus.textContent="Loaded “"+profile.name+"”. Optional anatomy "+(profile.optionalAnatomy?"is enabled.":"is off.");setStatus("Saved model loaded");const creatorSelector=document.querySelector("#creator-model-select"),savedChoice="saved:"+target+":"+String(modelList?.value??"");if(creatorSelector&&[...creatorSelector.options].some(option=>option.value===savedChoice))creatorSelector.value=savedChoice;const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";if(creatorActive&&activeLayer==="skin"){buildModelCreatorComponents();for(const [component,width] of Object.entries(profile.bodyComponentWidths||{}))if(modelCreatorComponentMeshes.has(component))applyModelCreatorComponentWidth(component,Number(width)||1);}else{clearModelCreatorComponentMeshes(true);applySavedModelCreatorWidthsToSourceMeshes(profile);(target==="male"?maleRoot:femaleRoot).updateMatrixWorld(true);frameModel(target==="male"?maleRoot:femaleRoot);}
 });
 $("#model-part-attach")?.addEventListener("click",async()=>{
  const choice=String(partLibrary?.value||"");if(!choice){partStatus.textContent="Choose a saved part first.";return;}
  if(activeSection!=="male"&&activeSection!=="female"){partStatus.textContent="Open Male or Female before adding a part.";return;}
  if(choice.startsWith("body:")){
   const index=Number(choice.slice(5)),record=readBodyComponents()[index];if(!record){partStatus.textContent="That saved body component is no longer available.";return;}
   const previousTarget=partsTargetSelect.value;partsTargetSelect.value=activeSection==="male"?"male-body":"female-body";bodyPartList.value=String(index);
   const attached=await loadSelectedBodyComponent({independent:true});partsTargetSelect.value=previousTarget;
   if(attached){attachedPartMeshes[activeSection]=attachedPartMeshes[activeSection].filter(mesh=>mesh.userData?.restoredBodyComponentName!==record.name);attachedPartMeshes[activeSection].push(attached);setAttachedPartSelection(attached);partStatus.textContent="Added “"+record.name+"”. It is highlighted blue and exclusively selected. Drag it to place it, or use Rotate Object.";}
   else partStatus.textContent="Could not add this component to the current model. Check that its rig is compatible.";
   return;
  }
  if(choice.startsWith("created:")){
   const index=Number(choice.slice(8)),record=readCreatedParts()[index];if(!record||!record.geometry?.positions?.length){partStatus.textContent="That saved part is no longer available.";return;}
   const sources=getCurrentEditableMeshes(),source=sources.find(mesh=>mesh?.isMesh&&mesh.material),parent=source?.parent||(activeSection==="male"?(malePosingBody?.scene||maleRoot):(femalePosingBody?.scene||femaleRoot));
   if(!parent){partStatus.textContent="The selected model is not ready for part placement.";return;}
   const old=attachedPartMeshes[activeSection].find(mesh=>mesh.userData?.createdComponentIndex===index);if(old){restoreAttachedPartMaterial(old);old.removeFromParent();old.geometry?.dispose?.();}
   const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(record.geometry.positions,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const sourceMaterial=source?(Array.isArray(source.material)?source.material[0]:source.material):null,material=sourceMaterial?sourceMaterial.clone():new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72});
   const mesh=new THREE.Mesh(geometry,material);mesh.name=record.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={createdComponentIndex:index,createdComponent:true,attachedPart:true,category:record.category||"other"};parent.add(mesh);mesh.updateMatrixWorld(true);
   attachedPartMeshes[activeSection]=attachedPartMeshes[activeSection].filter(item=>item.userData?.createdComponentIndex!==index);attachedPartMeshes[activeSection].push(mesh);setAttachedPartSelection(mesh);partStatus.textContent="Added “"+record.name+"”. It is highlighted blue and exclusively selected. Drag it to place it, or use Rotate Object.";return;
  }
  partStatus.textContent="Saved workspace versions are snapshots, not reusable standalone parts. Save the item as a body component or new part to add it here.";
 });;
 $("#model-part-unselect")?.addEventListener("click",()=>{setAttachedPartSelection(null);partsDragState=null;clearRotateGizmo();const status=$("#model-part-status");if(status)status.textContent="Part unselected. Tap another part to select it.";});
  refreshProfiles();refreshComponentLibrary();stageRefreshChoices();window.addEventListener("optimum-created-parts-updated",refreshComponentLibrary);
 const oldSaveParts=$("#parts-save");oldSaveParts?.addEventListener("click",()=>setTimeout(refreshComponentLibrary,0));
 const originalSelectSection=()=>{};

})();