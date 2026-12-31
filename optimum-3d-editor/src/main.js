import { buildMaleSkin } from "./male-skin-continuous.js?v=42";
import { buildBodyRigRetargetPlan } from "./body-rig-retarget.js?v=1";
import { remapNativeSkinIndices } from "./native-skin-rig-retarget.js?v=2";
import { fitMaleFigureStudyRestPose } from "./male-figure-study-rig-fit.js?v=2";
import { weldAssemblyMeshes } from "./boolean-union.js?v=4";
import { packWeldedGeometry, unpackWeldedGeometry } from "./part-geometry-storage.js?v=1";
import { getGroupToRigRootBindMatrix } from "./rig-root-transform.js?v=1";
import { buildExternalAnatomy } from "./external-anatomy.js?v=19";
import { createAppearanceSet } from "./appearance-renderer.js?v=29";
import { loadPosingBody, setPosingBodyJoint, resetPosingBodyJoint } from "./posing-body-loader.js?v=24";
import { createSkinWeightTransferIndex } from "./female-skin-weight-transfer.js?v=5";
import { classifySkinnedBodyFaces, regionForBone } from "./skinned-body-regions.js";
import { MODEL_CREATOR_BODY_COMPONENTS, classifyBodyBoneComponent, buildSkinnedBodyComponentGeometry } from "./model-creator-body-components.js?v=12";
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
const maleSTLRoot=new THREE.Group();maleSTLRoot.name="Male standalone STL parts";maleSTLRoot.visible=false;maleRoot.add(maleSTLRoot);
const femalePartsRoot=new THREE.Group();femalePartsRoot.name="Female standalone STL parts";femalePartsRoot.visible=false;scene.add(femalePartsRoot);
// Parts & Apparel owns a neutral scene-level STL root. Do not parent this
// workspace preview to the Male rig: Female parts must render independently.
const partsSTLRoot=new THREE.Group();partsSTLRoot.name="Parts & Apparel · shared STL workspace";partsSTLRoot.visible=false;scene.add(partsSTLRoot);
const partsAssemblyRoot=new THREE.Group();partsAssemblyRoot.name="Parts & Apparel · standalone assembly";partsAssemblyRoot.visible=false;scene.add(partsAssemblyRoot);
const legacyAnatomySourceRoot=new THREE.Group();legacyAnatomySourceRoot.name="Legacy 1 · temporary source assembly";legacyAnatomySourceRoot.visible=false;maleRoot.add(legacyAnatomySourceRoot);const legacyAnatomyRoot=new THREE.Group();legacyAnatomyRoot.name="Legacy 1 — Selectable Assembly";legacyAnatomyRoot.visible=false;legacyAnatomyRoot.userData.integratedSkinLayer=true;maleRoot.add(legacyAnatomyRoot);
let attachedPartSelection=null,attachedPartMeshes={male:[],female:[]},rotateGizmoRoot=null,rotateGizmoTarget=null;
let externalAnatomyAttached=false;
buildExternalAnatomy(THREE,externalAnatomyRoot,"rest-medium");
let activeLayer="skin";
let partsBoneView=false,partsHideMain=true,partsLegacyRemoved=false,partsTool="select",partsBrushRadius=.012,selectedPartMesh=null;
let rotateObjectMode=false,rotateObjectDrag=null,selectItemMode=false,explicitlySelectedObject=null,explicitlySelectedSection=null,explicitObjectDrag=null;
function clearExplicitSelectionHighlight(){
 const previous=explicitlySelectedObject;explicitlySelectedSection=null;if(!previous)return;
 previous.traverse?.(object=>{if(object.userData?.explicitSelectionMaterials){object.material=object.userData.explicitSelectionMaterials;delete object.userData.explicitSelectionMaterials;}});
 if(previous.isMesh&&previous.userData?.explicitSelectionMaterials){previous.material=previous.userData.explicitSelectionMaterials;delete previous.userData.explicitSelectionMaterials;}
}
function applyExplicitSelectionHighlight(target){
 clearExplicitSelectionHighlight();explicitlySelectedObject=target||null;explicitlySelectedSection=target?activeSection:null;if(!target)return;
 const tint=object=>{if(!object.isMesh||object.userData.explicitSelectionMaterials)return;const original=object.material;object.userData.explicitSelectionMaterials=original;const blue=material=>{const copy=material.clone();if(copy.emissive){copy.emissive.set("#087dff");copy.emissiveIntensity=Math.max(Number(copy.emissiveIntensity)||0,.85);}else if(copy.color)copy.color.lerp(new THREE.Color("#087dff"),.58);return copy;};object.material=Array.isArray(original)?original.map(blue):blue(original);};
 if(target.isGroup)target.traverse(tint);else tint(target);
}
function setSelectItemMode(enabled){
 selectItemMode=!!enabled;
 if(selectItemMode){clearExplicitSelectionHighlight();explicitlySelectedObject=null;if(attachedPartSelection)setAttachedPartSelection(null);else selectPartsMesh(null);rotateObjectMode=false;clearRotateGizmo();controls.enableRotate=eraserRotateView;const rotate=$("#control-rotate-object");if(rotate){rotate.disabled=true;rotate.setAttribute("aria-pressed","false");rotate.textContent="Rotate Object";}}
 const button=$("#control-select-move");
 if(button){button.setAttribute("aria-pressed",String(selectItemMode));button.textContent=selectItemMode?"Tap an Item…":"Select Item";}
 const status=$("#control-centre-status");if(status)status.textContent=selectItemMode?"Tap the item you want to select. It will highlight blue; then activate Rotate Object.":explicitlySelectedObject?"Selected item is highlighted blue. Drag it to move, or activate Rotate Object to rotate.":"Select Item is off.";
}
canvas.addEventListener("pointerdown",event=>{
 if(selectItemMode&&!rotateObjectMode){
  event.preventDefault();event.stopImmediatePropagation();let candidates=[];
  if(activeSection==="staging"){const staging=window.__optimum3DStaging;candidates=staging?.selectableRoots?.()||staging?.roots?.()||[];}
  else if(activeSection==="model-creator")candidates=Array.from(modelCreatorComponentMeshes.values()).flat().filter(mesh=>mesh?.visible);
  else if(activeSection==="parts")candidates=[...getCurrentEditableMeshes(),...(partsTargetSelect?.value==="assembly"?(getPartsAppearancePreviewRoot()?[getPartsAppearancePreviewRoot()]:[]):[]),...attachedPartMeshes.male,...attachedPartMeshes.female,...combinedPartGroups.filter(group=>group.visible)].filter(Boolean);
  else if(activeSection==="male"||activeSection==="female")candidates=[...getCurrentEditableMeshes(),...getCurrentAppearanceSelectableRoots(),...(attachedPartMeshes[activeSection]||[]),...(activeSection==="male"&&legacyAnatomyRoot.visible?[legacyAnatomyRoot]:[])].filter(Boolean);
  const unique=[...new Set(candidates)];let hit=partsPointerRay(event).intersectObjects(unique,true).find(item=>item.object.isMesh);
  // Fallback for Legacy 1: mobile browsers can miss raycasts against its
  // pelvis-bound skinned surface even when the user taps the visible mesh.
  if(activeSection==="male"&&legacyAnatomyRoot.visible){
   // Legacy 1 overlaps the base pelvic skin. Always give its projected footprint priority, even if the raycaster already hit the base skin.
   legacyAnatomyRoot.updateWorldMatrix(true,true);camera.updateMatrixWorld(true);
   const mesh=getPartsMeshes(legacyAnatomyRoot).find(object=>object.isMesh&&object.visible)||getPartsMeshes(legacyAnatomyRoot).find(object=>object.isMesh);
   if(mesh){
    mesh.geometry.computeBoundingBox();mesh.updateWorldMatrix(true,false);
    const localBounds=mesh.geometry.boundingBox;
    if(localBounds&&!localBounds.isEmpty()){
     const rect=canvas.getBoundingClientRect(),projected=[];
     for(const x of [localBounds.min.x,localBounds.max.x])for(const y of [localBounds.min.y,localBounds.max.y])for(const z of [localBounds.min.z,localBounds.max.z]){
      projected.push(mesh.localToWorld(new THREE.Vector3(x,y,z)).project(camera));
     }
     const xs=projected.map(point=>rect.left+(point.x+1)*rect.width/2),ys=projected.map(point=>rect.top+(1-point.y)*rect.height/2);
     const left=Math.min(...xs)-14,right=Math.max(...xs)+14,top=Math.min(...ys)-14,bottom=Math.max(...ys)+14;
     const projectedCenter=mesh.localToWorld(localBounds.getCenter(new THREE.Vector3())).project(camera);
     const centerX=rect.left+(projectedCenter.x+1)*rect.width/2,centerY=rect.top+(1-projectedCenter.y)*rect.height/2;
     if(event.clientX>=left&&event.clientX<=right&&event.clientY>=top&&event.clientY<=bottom||Math.hypot(event.clientX-centerX,event.clientY-centerY)<=48)hit={object:legacyAnatomyRoot};
    }
   }
   // Final mobile fallback uses the full world-space assembly bounds, which
   // remain reliable when the skinned mesh’s local bounds do not match its pose.
   if(!hit){
    const bounds=new THREE.Box3().setFromObject(legacyAnatomyRoot);
    if(!bounds.isEmpty()){
     const rect=canvas.getBoundingClientRect(),corners=[];
     for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z).project(camera));
     const xs=corners.map(point=>rect.left+(point.x+1)*rect.width/2),ys=corners.map(point=>rect.top+(1-point.y)*rect.height/2);
     const left=Math.min(...xs)-22,right=Math.max(...xs)+22,top=Math.min(...ys)-22,bottom=Math.max(...ys)+22;
     if(event.clientX>=left&&event.clientX<=right&&event.clientY>=top&&event.clientY<=bottom)hit={object:legacyAnatomyRoot};
    }
   }
  }
  if(hit){const attached=activeSection==="staging"?(window.__optimum3DStaging?.selectableRoots?.()||[]):activeSection==="parts"?combinedPartGroups.filter(group=>group.visible):(activeSection==="male"||activeSection==="female")?[...(attachedPartMeshes[activeSection]||[]),...(activeSection==="male"&&legacyAnatomyRoot.visible?[legacyAnatomyRoot]:[])]:[],legacyTarget=activeSection==="male"&&legacyAnatomyRoot.visible?resolveAttachedPartTarget(hit.object,[legacyAnatomyRoot])||(hit.object===legacyAnatomyRoot?legacyAnatomyRoot:null):null,attachedTarget=legacyTarget||resolveAttachedPartTarget(hit.object,attached),workspaceRoot=(activeSection==="staging"||activeSection==="parts")?attached.find(root=>{let node=hit.object;while(node){if(node===root)return true;node=node.parent;}return false;}):null,appearanceTarget=(activeSection==="male"||activeSection==="female")?resolveAppearanceSelectionTarget(hit.object):activeSection==="parts"&&partsTargetSelect?.value==="assembly"?resolvePartsAppearanceSelectionTarget(hit.object):null,target=attachedTarget||workspaceRoot||appearanceTarget||hit.object;
   clearExplicitSelectionHighlight();
   // Legacy 1 is a pelvis-bound group; select the group itself, not the
   // underlying skin mesh returned by the raycaster, so blue highlight and
   // subsequent movement/rotation operate on the complete assembly.
   if(legacyTarget){setAttachedPartSelection(legacyTarget);applyExplicitSelectionHighlight(legacyTarget);setSelectItemMode(false);const rotateButton=$("#control-rotate-object");if(rotateButton)rotateButton.disabled=false;return;}
   if(attachedTarget&&(activeSection==="male"||activeSection==="female"))setAttachedPartSelection(attachedTarget);else{if(attachedPartSelection)setAttachedPartSelection(null);selectPartsMesh(target);}
   applyExplicitSelectionHighlight(target);setSelectItemMode(false);const rotateButton=$("#control-rotate-object");if(rotateButton)rotateButton.disabled=false;
  }else{const status=$("#control-centre-status");if(status)status.textContent="No selectable item was hit. Tap directly on the item.";}
  return;
 }
 // A blue-highlighted item is directly draggable in every workspace.
  // Keep the drag attached to the selected root so grouped parts move together.
  if(!selectItemMode&&!rotateObjectMode&&explicitlySelectedObject&&explicitlySelectedSection===activeSection&&!explicitObjectDrag){
   const target=explicitlySelectedObject;
   target.updateWorldMatrix(true,true);
   const hit=partsPointerRay(event).intersectObject(target,true)[0];
   if(hit){
    event.preventDefault();event.stopImmediatePropagation();
    const normal=camera.getWorldDirection(new THREE.Vector3()).normalize();
    const worldOrigin=target.getWorldPosition(new THREE.Vector3());
    explicitObjectDrag={pointerId:event.pointerId,target,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),offset:hit.point.clone().sub(worldOrigin),parent:target.parent,section:activeSection,controlsEnabled:controls.enabled};
    controls.enabled=false;
    try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}
    canvas.style.cursor="grabbing";
    return;
   }
  }
 if(!rotateObjectMode&&(activeSection==="male"||activeSection==="female")&&attachedPartMeshes[activeSection]?.length){
  const candidates=(attachedPartSelection?[attachedPartSelection]:attachedPartMeshes[activeSection]).filter(Boolean);
  const legacyRoot=activeSection==="male"&&legacyAnatomyRoot.visible&&(attachedPartSelection===legacyAnatomyRoot||attachedPartMeshes.male.includes(legacyAnatomyRoot))?legacyAnatomyRoot:null;
  legacyRoot?.updateWorldMatrix(true,true);
  const ray=partsPointerRay(event),hit=ray.intersectObjects(candidates,true).find(item=>item.object.isMesh);
  let hitTarget=hit?resolveAttachedPartTarget(hit.object,candidates):null,dragPoint=hit?.point||null;
  // Touch fallback for skinned Legacy 1: some mobile GPU/browser combinations
  // fail to return SkinnedMesh ray hits even though the visible surface is on screen.
  if(!hit&&legacyRoot){
   const rect=canvas.getBoundingClientRect(),bounds=new THREE.Box3().setFromObject(legacyRoot);
   let projectedBounds=null,center=null;
   if(!bounds.isEmpty()){
    const corners=[];for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z).project(camera));
    const xs=corners.map(point=>rect.left+(point.x+1)*rect.width/2),ys=corners.map(point=>rect.top+(1-point.y)*rect.height/2);
    projectedBounds={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
    center=bounds.getCenter(new THREE.Vector3());
   }else{
    // Mobile WebGL can report empty world bounds for SkinnedMesh. Use the
    // mesh's local geometry bounds, projected through its current transform.
    const mesh=getPartsMeshes(legacyRoot).find(object=>object.isMesh&&object.visible)||getPartsMeshes(legacyRoot).find(object=>object.isMesh);
    if(mesh){
     mesh.geometry.computeBoundingBox();mesh.updateWorldMatrix(true,false);
     const local=mesh.geometry.boundingBox;
     if(local&&!local.isEmpty()){
      const corners=[];for(const x of [local.min.x,local.max.x])for(const y of [local.min.y,local.max.y])for(const z of [local.min.z,local.max.z])corners.push(mesh.localToWorld(new THREE.Vector3(x,y,z)).project(camera));
      const xs=corners.map(point=>rect.left+(point.x+1)*rect.width/2),ys=corners.map(point=>rect.top+(1-point.y)*rect.height/2);
      projectedBounds={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
      center=mesh.localToWorld(local.getCenter(new THREE.Vector3()));
     }
    }
   }
   if(projectedBounds&&event.clientX>=projectedBounds.left-14&&event.clientX<=projectedBounds.right+14&&event.clientY>=projectedBounds.top-14&&event.clientY<=projectedBounds.bottom+14&&center){
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).normalize(),center);
    dragPoint=ray.ray.intersectPlane(plane,new THREE.Vector3());if(dragPoint)hitTarget=legacyRoot;
   }
  }
  if(attachedPartSelection){
   if(hitTarget===attachedPartSelection&&dragPoint){event.preventDefault();event.stopImmediatePropagation();const normal=camera.getWorldDirection(new THREE.Vector3()).normalize(),mesh=attachedPartSelection;partsDragState={mesh,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,dragPoint),offset:dragPoint.clone().sub(mesh.getWorldPosition(new THREE.Vector3())),legacyTarget:mesh===legacyAnatomyRoot};try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}canvas.style.cursor="grabbing";}
   event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(hitTarget&&dragPoint){event.preventDefault();event.stopImmediatePropagation();setAttachedPartSelection(hitTarget);const normal=camera.getWorldDirection(new THREE.Vector3()).normalize(),mesh=hitTarget;partsDragState={mesh,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,dragPoint),offset:dragPoint.clone().sub(mesh.getWorldPosition(new THREE.Vector3())),legacyTarget:mesh===legacyAnatomyRoot};try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}canvas.style.cursor="grabbing";return;}
 }
 if(!rotateObjectMode)return;
 event.preventDefault();event.stopImmediatePropagation();
 const target=explicitlySelectedObject;
 if(!target){const status=$("#control-centre-status");if(status)status.textContent="Select an item before rotating.";return;}
 if(!rotateGizmoRoot||rotateGizmoTarget!==target)showRotateGizmo(target);
 const ringHit=partsPointerRay(event).intersectObject(rotateGizmoRoot,true).find(hit=>hit.object.userData?.rotateAxis);
 if(!ringHit){const status=$("#control-centre-status");if(status)status.textContent="Touch and drag one of the three orientation rings.";return;}
 target.updateWorldMatrix(true,true);camera.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(target),pivotWorld=bounds.getCenter(new THREE.Vector3()),axisLocal=new THREE.Vector3(ringHit.object.userData.rotateAxis==="x"?1:0,ringHit.object.userData.rotateAxis==="y"?1:0,ringHit.object.userData.rotateAxis==="z"?1:0),startWorldQuaternion=target.getWorldQuaternion(new THREE.Quaternion()),axisWorld=axisLocal.clone().applyQuaternion(startWorldQuaternion).normalize(),rotationPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(axisWorld,pivotWorld),startPoint=partsPointerRay(event).ray.intersectPlane(rotationPlane,new THREE.Vector3());
 if(!startPoint){const status=$("#control-centre-status");if(status)status.textContent="Touch the ring itself to begin rotating.";return;}
 const startVector=startPoint.sub(pivotWorld).normalize(),parent=target.parent,parentWorldQuaternion=parent?parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion();
 rotateObjectDrag={pointerId:event.pointerId,pivotWorld:pivotWorld.clone(),rotationPlane,startVector,object:target,axisLocal,axisWorld,startWorldQuaternion,parentWorldQuaternion};
 controls.enableRotate=false;try{canvas.setPointerCapture(event.pointerId);}catch(_){}
},true);
canvas.addEventListener("pointermove",event=>{
 if(explicitObjectDrag&&event.pointerId===explicitObjectDrag.pointerId){
  event.preventDefault();event.stopImmediatePropagation();
  if(explicitObjectDrag.section!==activeSection){controls.enabled=explicitObjectDrag.controlsEnabled;explicitObjectDrag=null;canvas.style.cursor="grab";return;}
  const drag=explicitObjectDrag,point=partsPointerRay(event).ray.intersectPlane(drag.plane,new THREE.Vector3());
  if(point&&drag.parent){
   const world=point.clone().sub(drag.offset),local=drag.parent.worldToLocal(world);
   drag.target.position.copy(local);drag.target.updateMatrixWorld(true);
   if(activeSection==="staging")window.__optimum3DStaging?.refresh?.();
   else if(activeSection!=="model-creator")syncPartTransformControls();
  }
  return;
 }
 if(!rotateObjectDrag||event.pointerId!==rotateObjectDrag.pointerId)return;
 event.preventDefault();event.stopImmediatePropagation();
 const drag=rotateObjectDrag,object=drag.object,point=partsPointerRay(event).ray.intersectPlane(drag.rotationPlane,new THREE.Vector3());
 if(!point)return;
 const currentVector=point.sub(drag.pivotWorld).normalize();if(currentVector.lengthSq()<1e-8)return;
 const delta=Math.atan2(new THREE.Vector3().crossVectors(drag.startVector,currentVector).dot(drag.axisWorld),THREE.MathUtils.clamp(drag.startVector.dot(currentVector),-1,1));
 const worldRotation=new THREE.Quaternion().setFromAxisAngle(drag.axisWorld,delta).multiply(drag.startWorldQuaternion);
 object.quaternion.copy(drag.parentWorldQuaternion.clone().invert().multiply(worldRotation));
 object.updateMatrixWorld(true);
 const currentBounds=new THREE.Box3().setFromObject(object),currentCenter=currentBounds.getCenter(new THREE.Vector3()),localCorrection=object.parent?object.parent.worldToLocal(drag.pivotWorld.clone()).sub(object.parent.worldToLocal(currentCenter.clone())):drag.pivotWorld.clone().sub(currentCenter);
 object.position.add(localCorrection);object.updateMatrixWorld(true);
 if(activeSection==="staging")window.__optimum3DStaging?.refresh?.();else syncPartTransformControls();
},true);
const finishExplicitObjectDrag=event=>{
 if(!explicitObjectDrag||event.pointerId!==explicitObjectDrag.pointerId)return;
 event.preventDefault();event.stopImmediatePropagation();const restoreControls=explicitObjectDrag.controlsEnabled;explicitObjectDrag=null;
 controls.enabled=restoreControls;canvas.style.cursor="grab";
};
canvas.addEventListener("pointerup",finishExplicitObjectDrag,true);
canvas.addEventListener("pointercancel",finishExplicitObjectDrag,true);
const finishObjectRotation=event=>{
 if(!rotateObjectDrag||event.pointerId!==rotateObjectDrag.pointerId)return;
 event.preventDefault();event.stopImmediatePropagation();rotateObjectDrag=null;controls.enableRotate=eraserRotateView&&!rotateObjectMode;
};
canvas.addEventListener("pointerup",finishObjectRotation,true);
canvas.addEventListener("pointercancel",finishObjectRotation,true);
let surfaceSelection={mesh:null,faces:new Set()},surfaceSelectStrokeActive=false,surfaceSelectionOverlay=null;
function clearSurfaceSelectionOverlay(){
 if(!surfaceSelectionOverlay)return;
 surfaceSelectionOverlay.parent?.remove(surfaceSelectionOverlay);
 surfaceSelectionOverlay.geometry?.dispose();surfaceSelectionOverlay.material?.dispose();
 surfaceSelectionOverlay=null;
}
function refreshSurfaceSelectionOverlay(){
 clearSurfaceSelectionOverlay();
 const source=surfaceSelection.mesh,faces=[...surfaceSelection.faces];
 if(!source||!faces.length||!source.isSkinnedMesh||!source.skeleton)return;
 ensurePartsBase(source);
 const base=source.userData.partsBaseGeometry,geometry=new THREE.BufferGeometry();
 for(const key of ["position","skinIndex","skinWeight"]){
  const attribute=base.getAttribute(key);if(!attribute)continue;
  const ArrayType=attribute.array.constructor,values=new ArrayType(faces.length*3*attribute.itemSize);let cursor=0;
  for(const face of faces)for(let vertex=0;vertex<3;vertex++){
   const start=(face*3+vertex)*attribute.itemSize;
   for(let component=0;component<attribute.itemSize;component++)values[cursor++]=attribute.array[start+component];
  }
  geometry.setAttribute(key,new THREE.BufferAttribute(values,attribute.itemSize,attribute.normalized));
 }
 if(!geometry.getAttribute("position")||!geometry.getAttribute("skinIndex")||!geometry.getAttribute("skinWeight"))return;
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const material=new THREE.MeshBasicMaterial({color:0x21c7ed,transparent:true,opacity:.52,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const overlay=new THREE.SkinnedMesh(geometry,material);overlay.name="Surface selection highlight";
 overlay.bind(source.skeleton,source.bindMatrix);overlay.position.copy(source.position);overlay.quaternion.copy(source.quaternion);overlay.scale.copy(source.scale);
 overlay.renderOrder=20;overlay.frustumCulled=false;overlay.userData={modelEditSourceHidden:true,surfaceSelectionOverlay:true};
 source.parent?.add(overlay);overlay.updateMatrixWorld(true);surfaceSelectionOverlay=overlay;
}
let eraserMode="remove",eraserSymmetry=false,eraserSoftEdges=true,eraserStrokeActive=false,eraserUndoStack=[],eraserRedoStack=[],eraserStrokeSnapshot=null,eraserStrokeMesh=null,eraserWireframe=false;
const modelEditCopies=new WeakMap();
let modelEditTool="select";
let eraserRotateView=true;controls.enableRotate=true;
const boneMaterial=new THREE.MeshStandardMaterial({color:0xe1dfd2,roughness:.78,metalness:0,side:THREE.DoubleSide});
const skullMaterial=makeHoneycombMaterial();
function makeHoneycombMaterial(){
 const c=document.createElement("canvas");c.width=256;c.height=256;const ctx=c.getContext("2d");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);ctx.fillStyle="#000";
 for(let row=-2;row<12;row++)for(let col=-2;col<12;col++){
  const x=col*30+(row%2)*15,y=row*26,r=15;ctx.beginPath();
  for(let i=0;i<6;i++){const a=Math.PI/3*i,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}
  ctx.closePath();ctx.fill();
 }
 const texture=new THREE.CanvasTexture(c);texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2,2);texture.colorSpace=THREE.NoColorSpace;texture.anisotropy=renderer?.capabilities?.getMaxAnisotropy?.()||1;
 return new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82,metalness:0,side:THREE.DoubleSide,alphaMap:texture,alphaTest:.48});
}
function applySkullHoneycomb(geometry){
 const p=geometry.getAttribute("position"),box=new THREE.Box3().setFromBufferAttribute(p),center=box.getCenter(new THREE.Vector3()),uv=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i)-center.x,y=p.getY(i)-center.y,z=p.getZ(i)-center.z,len=Math.hypot(x,y,z)||1;uv.push(Math.atan2(z,x)/(Math.PI*2)+.5,Math.asin(THREE.MathUtils.clamp(y/len,-1,1))/Math.PI+.5);}
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
}
const jointKeys=["shoulders","elbows","wrists","hips","knees","ankles","spine","neck","pelvis"];
const maleJoints=Object.fromEntries(jointKeys.map(k=>[k,[]])),femaleJoints=Object.fromEntries(jointKeys.map(k=>[k,[]]));
const malePivots={all:[]},femalePivots={all:[]};
let joints=maleJoints,pivots=malePivots,maleReady=false,femaleReady=false,activeSection="male",pendingPose=null;
let partsWorkspaceInitialized=false;
const sectionCameraStates=new Map();
function saveSectionCamera(section){if(!section)return;sectionCameraStates.set(section,{position:camera.position.toArray(),target:controls.target.toArray()});}
function restoreSectionCamera(section){const saved=sectionCameraStates.get(section);if(!saved)return false;camera.position.fromArray(saved.position);controls.target.fromArray(saved.target);camera.lookAt(controls.target);controls.update();return true;}
let maleAppearance=null,femaleAppearance=null,appearanceSelections=null;
const activePoses={male:"neutral",female:"neutral"};
function applyAppearanceSelection(sex,selection){
 const appearance=sex==="female"?femaleAppearance:maleAppearance;
 if(sex==="female"&&selection?.genitalia!==undefined)void selectFemaleAnatomy(selection.genitalia);
 if(appearance&&["hair","eyes","clothing","clothingColor"].some(kind=>selection?.[kind]!==undefined))appearance.apply({hair:selection?.hair,eyes:selection?.eyes,clothing:selection?.clothing,clothingColor:selection?.clothingColor});
 const body=sex==="female"?femalePosingBody:malePosingBody;
 if(selection?.skinTone){const paintWheel=$("#control-paint-colour");if(paintWheel){paintWheel.value=selection.skinTone;paintWheel.dataset.userSelected="false";}window.__optimumUniversalPaintTone=selection.skinTone;}
 if(selection?.nippleColor&&body?.surfaceMaterials?.nipple){
  body.surfaceMaterials.nipple.color.set(selection.nippleColor);
  for(const source of body.visibleMeshes||[])if(source.userData?.surfaceDetail==="nipple-pigment"){
   const editable=modelEditCopies.get(source),materials=editable?(Array.isArray(editable.material)?editable.material:[editable.material]):[];
   for(const material of materials)if(material?.color)material.color.set(selection.nippleColor);
  }
 }
 if(selection?.vaginalSlitColor&&sex==="female"&&body?.surfaceMaterials?.vaginalSlit){
  body.surfaceMaterials.vaginalSlit.color.set(selection.vaginalSlitColor);
  for(const source of body.visibleMeshes||[])if(source.userData?.surfaceDetail==="vaginal-slit"){
   const editable=modelEditCopies.get(source),materials=editable?(Array.isArray(editable.material)?editable.material:[editable.material]):[];
   for(const material of materials)if(material?.color)material.color.set(selection.vaginalSlitColor);
  }
 }
 if(selection?.penisHeadColor&&sex==="male"){
  externalAnatomyRoot.traverse(object=>{
   if(object.userData?.surfaceDetail!=="penis-head")return;
   const materials=Array.isArray(object.material)?object.material:[object.material];
   for(const material of materials)if(material?.color)material.color.set(selection.penisHeadColor);
  });
 }
 if(selection?.skinTone&&sex==="male"){
  externalAnatomyRoot.traverse(object=>{
   if(object.userData?.surfaceDetail==="penis-head")return;
   const materials=Array.isArray(object.material)?object.material:[object.material];
   for(const material of materials)if(material?.color)material.color.set(selection.skinTone);
  });
 }
 if(selection?.skinTone&&body){
  const tone=new THREE.Color(selection.skinTone);
  const model=sex==="female"
   ?(femaleBodyModelId==="female-overlay-v1"?femaleOverlayVariant:femaleBodyModelId==="base-female-v1"?femalePosingBody:femaleStaticModels.get(femaleBodyModelId))
   :(maleBodyModelId==="male-overlay-v1"?maleOverlayVariant:maleBodyModelId==="base-male-v1"?malePosingBody:maleStaticModels.get(maleBodyModelId));
  const modelMeshes=typeof model?.visibleMeshes==="function"?model.visibleMeshes():model?.visibleMeshes;
  const sources=[...new Set([...(modelMeshes||[]),...(body.visibleMeshes||[])])];
  body.skinMaterial?.color?.set(selection.skinTone);
  body.surfaceMaterials?.skin?.color?.set(selection.skinTone);
  for(const source of sources){
   if(source.userData?.surfaceDetail)continue;
   const editable=modelEditCopies.get(source);
   for(const target of editable?[source,editable]:[source]){
    const color=target.geometry?.getAttribute("color"),mask=target.userData?.paintMask;
    if(color&&mask&&mask.length===color.count){
     const array=color.array,byteColors=array instanceof Uint8Array&&color.normalized;
     for(let i=0;i<mask.length;i++)if(!mask[i]){
      const offset=i*color.itemSize,scale=byteColors?255:1;
      array[offset]=tone.r*scale;array[offset+1]=tone.g*scale;array[offset+2]=tone.b*scale;
     }
     color.needsUpdate=true;
     const materials=Array.isArray(target.material)?target.material:[target.material];
     for(const material of materials)if(material?.color){material.color.set("#ffffff");material.needsUpdate=true;}
    }else{
     const materials=Array.isArray(target.material)?target.material:[target.material];
     for(const material of materials)if(material?.color){material.color.set(selection.skinTone);material.needsUpdate=true;}
    }
   }
  }
 }
 if(sex==="male"&&selection?.genitalia&&externalAnatomySelect&&[...externalAnatomySelect.options].some(option=>option.value===selection.genitalia)&&externalAnatomySelect.value!==selection.genitalia){
  externalAnatomySelect.value=selection.genitalia;selectExternalAnatomy();
 }
}
window.addEventListener("optimum-appearance-ready",event=>{
 appearanceSelections=event.detail||null;
 if(appearanceSelections?.male)applyAppearanceSelection("male",appearanceSelections.male);
 if(appearanceSelections?.female)applyAppearanceSelection("female",appearanceSelections.female);
});
let partsPreviewSelection={sex:null,kind:null,value:null};
function getPartsAppearancePreviewRoot(){
 const sex=partsPreviewSelection.sex,kind=partsPreviewSelection.kind,appearance=sex==="female"?femaleAppearance:maleAppearance,roots=appearance?.roots;
 if(!roots)return null;
 if(kind==="hair")return roots.hair;
 if(kind==="eyes")return roots.eyes;
 if(kind==="clothing"){
  const selected=Array.isArray(partsPreviewSelection.value)?partsPreviewSelection.value:[partsPreviewSelection.value];
  const style=[...selected].reverse().find(item=>item&&item!=="none");
  return style?roots.clothing.children.find(item=>item.userData?.clothingStyle===style)||null:null;
 }
 return null;
}
function resolvePartsAppearanceSelectionTarget(object){
 const root=getPartsAppearancePreviewRoot();if(!root||!object)return null;
 for(let node=object;node;node=node.parent)if(node===root)return root;
 return null;
}
function framePartsAssembly(){
 const bounds=new THREE.Box3().setFromObject(partsAssemblyRoot),preview=getPartsAppearancePreviewRoot();
 if(preview){preview.updateWorldMatrix(true,true);bounds.union(new THREE.Box3().setFromObject(preview));}
 if(bounds.isEmpty())return;
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),distance=Math.max(size.y*2.15,size.x*2.4,.72);
 controls.target.copy(center);camera.position.set(center.x+distance*.32,center.y+size.y*.04,center.z+distance*.95);camera.lookAt(center);controls.update();
}
function framePartsObject(object){
 if(!object)return false;
 object.updateWorldMatrix(true,true);
 const bounds=new THREE.Box3().setFromObject(object);
 if(bounds.isEmpty())return false;
 const sphere=bounds.getBoundingSphere(new THREE.Sphere());
 if(!Number.isFinite(sphere.radius)||sphere.radius<=0)return false;
 const verticalFov=THREE.MathUtils.degToRad(camera.fov),aspect=Math.max(.2,camera.aspect||1);
 const horizontalFov=2*Math.atan(Math.tan(verticalFov/2)*aspect),limitingFov=Math.max(.08,Math.min(verticalFov,horizontalFov));
 const distance=Math.max(sphere.radius/Math.sin(limitingFov/2)*1.22,.00001);
 const direction=new THREE.Vector3(.32,.04,.95).normalize();
 // OrbitControls previously clamped every framed object to the general model
 // zoom range (.035–6 m). Small STL scans were pushed too far away, while
 // larger scans could be forced inside the mesh. Match the limits to this
 // object's scale before updating the controls.
 controls.minDistance=Math.max(.000001,distance*.01);
 controls.maxDistance=Math.max(6,distance*100);
 controls.target.copy(sphere.center);camera.position.copy(sphere.center).addScaledVector(direction,distance);
 camera.near=Math.max(.00001,distance/10000);camera.far=Math.max(1000,distance*100);camera.lookAt(sphere.center);camera.updateProjectionMatrix();controls.update();
 return true;
}
function verifyPartsViewerRender(object,kind,target,name=""){
 if(!object)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!object.parent||activeSection!=="parts"||partsTargetSelect?.value!==target)return;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(object),sphere=bounds.getBoundingSphere(new THREE.Sphere());
  const center=sphere.center.clone().project(camera);
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const meshCount=getPartsMeshes(object).length,triangles=renderer?.info?.render?.triangles||0,calls=renderer?.info?.render?.calls||0;
  const inFrustum=frustum.intersectsBox(bounds),centerOnScreen=center.z>=-1&&center.z<=1&&Math.abs(center.x)<=1&&Math.abs(center.y)<=1;
  window.__optimumPartsViewerDebug={kind,target,name,meshCount,trianglesRendered:triangles,drawCalls:calls,inFrustum,centerOnScreen,cameraDistance:camera.position.distanceTo(controls.target),cameraNear:camera.near,cameraFar:camera.far,boundsEmpty:bounds.isEmpty(),radius:sphere.radius};
  if(kind==="stl"||kind==="created-part"){
   partsMessage(triangles>0&&inFrustum?"Viewer check passed · "+triangles.toLocaleString()+" triangles rendered.": "Viewer check · "+triangles.toLocaleString()+" triangles rendered; object "+(inFrustum?"is in view":"is outside the camera view")+".");
  }
 }));
}
function updatePartsAppearancePreview(detail){
 if(activeSection==="parts"&&(partsTargetSelect?.value||"none").startsWith("stl-")){applyPartsVisibility();return;}

 const sex=detail.sex==="female"?"female":"male",kind=detail.kind==="clothingColor"?(partsPreviewSelection.kind||"clothing"):detail.kind;
 const value=detail.kind==="clothingColor"?partsPreviewSelection.value:detail.value;
 partsPreviewSelection={sex,kind,value};
 const appearance=sex==="female"?femaleAppearance:maleAppearance;
 if(["hair","eyes","clothing","clothingColor"].includes(detail.kind))appearance?.apply({[detail.kind]:detail.value});
 const root=sex==="female"?femaleRoot:maleRoot;
 const partsTarget=activeSection==="parts"?(partsTargetSelect?.value||"none"):"";
 const standaloneFemaleSTL=partsTarget.startsWith("stl-female-");
 maleRoot.visible=activeSection==="parts"?(partsTarget==="assembly"&&sex==="male"):sex==="male";
 femaleRoot.visible=activeSection==="parts"?(partsTarget==="female-body"||(partsTarget==="assembly"&&sex==="female")):sex==="female";
 maleAppearance?.setVisible(sex==="male");femaleAppearance?.setVisible(sex==="female");
 for(const modelRoot of [maleRoot,femaleRoot])modelRoot.traverse(object=>{if(object.isMesh)object.visible=false;});
 externalAnatomyRoot.visible=false;legacyAnatomyRoot.visible=false;
 femalePartsRoot.visible=activeSection==="parts"&&standaloneFemaleSTL&&!partsBoneView;externalAnatomyRoot.visible=false;
 canvas.style.display="block";const placeholder=$("#other-placeholder");if(placeholder)placeholder.hidden=true;
 const viewLabel=$("#view-label"),viewHint=$("#view-hint");if(viewLabel)viewLabel.style.display="";if(viewHint)viewHint.style.display="";
 if(kind==="genitalia"){
  const target=sex==="female"?femalePartsRoot:partsTargetSelect?.value==="legacy-1"?legacyAnatomyRoot:externalAnatomyRoot;
  target.visible=target.children.length>0&&(sex==="female"||!partsLegacyRemoved);
  if(target.visible){target.traverse(object=>{if(object.isMesh)object.visible=true;});const standaloneFemale=sex==="female"&&activeSection==="parts"&&partsTargetSelect?.value?.startsWith("stl-female-");if(!standaloneFemale)root.visible=true;if(standaloneFemale)framePartsObject(target);else frameModel(target);setStatus("Selected anatomy · standalone Parts preview");}
  else setStatus("Selected anatomy is still loading");
  return;
 }
 const roots=appearance?.roots;
 if(!roots){setStatus("Appearance preview is loading");return;}
 roots.hair.visible=kind==="hair";roots.eyes.visible=kind==="eyes";appearance?.setClothingVisible?.(kind==="clothing");
 let preview=null;
 if(kind==="hair")preview=roots.hair;
 else if(kind==="eyes")preview=roots.eyes;
 else if(kind==="clothing"){
  const selected=Array.isArray(value)?value:[value];
  const style=[...selected].reverse().find(item=>item&&item!=="none");
  preview=style?roots.clothing.children.find(item=>item.userData?.clothingStyle===style)||null:null;
 }
 if(preview){
  preview.visible=true;preview.traverse(object=>{if(object.isMesh)object.visible=true;});
  const bounds=new THREE.Box3().setFromObject(preview);if(!bounds.isEmpty())frameModel(preview);
  setStatus("Selected "+kind+" · standalone Parts preview");
 }else setStatus("No "+kind+" selected · Parts preview is empty");
}
window.addEventListener("optimum-appearance-change",event=>{
 const detail=event.detail||{};
 if(detail.host==="parts"){
  if(detail.sex&&detail.kind==="genitalia"){
   partsPreviewSelection={sex:detail.sex,kind:"genitalia",value:detail.value};
   if(detail.sex==="female"&&partsTargetSelect){partsTargetSelect.value=detail.value==="none"?"none":detail.value;partsTargetSelect.dispatchEvent(new Event("change",{bubbles:true}));}
   return;
  }
  if(detail.sex&&["hair","eyes","clothing","clothingColor"].includes(detail.kind))updatePartsAppearancePreview(detail);
  else if(detail.kind)setStatus("Selected Parts setting · model appearance remains unchanged");
  return;
 }
 if(detail.sex==="female"&&detail.kind==="genitalia"){void selectFemaleAnatomy(detail.value);return;}
 if(detail.sex==="male"&&detail.kind==="genitalia"){
  const preset=String(detail.value||"none");
  if(externalAnatomySelect.value!==preset){externalAnatomySelect.value=preset;externalAnatomySelect.dispatchEvent(new Event("change",{bubbles:true}));}
  return;
 }
 if(detail.sex&&detail.kind&&detail.kind!=="genitalia")applyAppearanceSelection(detail.sex,{[detail.kind]:detail.value});
});
const viewerPartSelector=$("#viewer-part-selector");
let viewerPartsSex="male";
const viewerPartsSexSelect=$("#viewer-parts-sex");
function appendSavedGenitaliaOptions(select,sex){
 const entries=[];
 const add=(kind,index,record)=>{
  if(!record?.name)return;
  const target=record.target||"";
  const explicitSex=record.sex==="male"||record.sex==="female"?record.sex:null;
  const targetSex=explicitSex|| (target==="female-body"?"female":target==="male-body"||target==="legacy-1"||target==="external"||record.category==="genitalia"?"male":"other");
  if(targetSex!=="other"&&targetSex!==sex)return;
  const activeModelId=sex==="female"?femaleBodyModelId:maleBodyModelId;
  if(record.modelId&&activeModelId&&record.modelId!==activeModelId)return;
  entries.push({kind,index,name:record.name,category:record.category||"body-parts"});
 };
 readBodyComponents().forEach((record,index)=>{if(record.payloadKey||record.payload||record.attributes?.position)add("body",index,record);});
 readCreatedParts().forEach((record,index)=>{if(record.geometry?.positions?.length||record.geometry?.packed?.positions?.length)add("created",index,record);});
 readPartsSaves().forEach((record,index)=>{if(record.target)add("saved",index,record);});
 if(!entries.length)return;
 const group=document.createElement("optgroup");group.label="Saved model parts and edits";
 for(const entry of entries){
  const option=document.createElement("option");
  option.value=entry.kind+":"+entry.index;
  option.textContent=entry.name+" · "+entry.category.replace(/-/g," ")+" · "+(entry.kind==="saved"?"Saved edit":entry.kind==="created"?"Created part":"Body component");
  option.dataset.savedModelPart="true";
  if(entry.category==="genitalia")option.dataset.savedGenitalia="true";
  group.append(option);
 }
 select.append(group);
}
function refreshViewerSavedPartsOptions(sex=viewerPartsSex){
 const select=$("#viewer-part-genitalia");if(!select)return;
 const previous=select.value;select.replaceChildren();
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose an edited part…";select.append(placeholder);
 const addGroup=(label,records,kind,valid)=>{
  const group=document.createElement("optgroup");group.label=label;
  records.forEach((record,index)=>{
   if(!valid(record))return;
   const recordSex=record.sex||(record.target==="female-body"?"female":record.target==="male-body"||record.target==="legacy-1"?"male":"other");
   const option=document.createElement("option");option.value=kind+":"+index;
   const sexLabel=recordSex==="female"?"Female":recordSex==="male"?"Male":"Shared";
   option.textContent=(record.name||"Unnamed part")+" · "+sexLabel+" · "+(record.category||"Edited part").replace(/-/g," ");group.append(option);
  });
  if(group.children.length)select.append(group);
 };
 addGroup("Custom edited parts",readCreatedParts(),"created",record=>!!record?.geometry?.positions?.length);
 addGroup("Saved model components",readBodyComponents(),"body",record=>!!(record?.payloadKey||record?.payload||record?.attributes?.position));
 // Save Changes writes named model edits to a separate local library. Include
 // those records here too; otherwise the picker can show only its placeholder
 // even though the user's edited models are safely saved on this device.
 addGroup("Saved edits",readPartsSaves(),"saved",record=>!!record?.target);
 if([...select.options].some(option=>option.value===previous))select.value=previous;
}
function refreshViewerPartSelectors(sex=activeSection==="female"?"female":activeSection==="male"?"male":viewerPartsSex){
 if(!viewerPartSelector)return;
 if(activeSection!=="male"&&activeSection!=="female"&&(sex==="male"||sex==="female"))viewerPartsSex=sex;
 for(const panelSex of ["male","female"])document.querySelectorAll('#apparel-panel [data-appearance-panel="'+panelSex+'"]').forEach(widget=>widget.hidden=activeSection!=="parts"||sex!==panelSex);
 // One shared selector remains visible on every editor tab. Non-sex-specific tabs
 // expose the model toggle so the same saved-parts list can be browsed consistently.
 viewerPartSelector.hidden=false;
 if(viewerPartsSexSelect){viewerPartsSexSelect.parentElement.hidden=activeSection==="male"||activeSection==="female";viewerPartsSexSelect.value=sex;}
 for(const select of viewerPartSelector.querySelectorAll("[data-viewer-part-kind]")){
  const kind=select.dataset.viewerPartKind;
  const source=activeSection==="parts"?document.querySelector('[data-appearance-host="parts"] [data-appearance-kind="'+kind+'"][data-appearance-sex="'+sex+'"]'):document.querySelector('[data-appearance-kind="'+kind+'"][data-appearance-sex="'+sex+'"]');
  if(!source)continue;
  const selected=source.multiple?[...source.selectedOptions].map(option=>option.value):[source.value];
  select.replaceChildren(...[...source.options].map(option=>option.cloneNode(true)));
  select.multiple=source.multiple;
  if(source.multiple){
   for(const option of select.options)option.selected=selected.includes(option.value);
  }else select.value=selected[0]||"";
 }
 refreshViewerSavedPartsOptions(sex);
}
viewerPartsSexSelect?.addEventListener("change",()=>{
 viewerPartsSex=viewerPartsSexSelect.value;
 refreshViewerPartSelectors(viewerPartsSex);
});
async function loadViewerSavedPart(choice,sex){
 const status=$("#model-part-status");
 const report=message=>{if(status)status.textContent=message;const visible=activeSection==="parts"?$("#parts-editor-status"):$("#control-centre-status");if(visible)visible.textContent=message;};
 const [kind,indexText]=String(choice).split(":"),index=Number(indexText);
 const body=kind==="body"?readBodyComponents()[index]:null;
 const created=kind==="created"?readCreatedParts()[index]:null;
 const saved=kind==="saved"?readPartsSaves()[index]:null;
 const record=body||created||saved;
 if(!record){report("That saved model part is no longer available. Refresh the selector.");return;}
 // Parts & Apparel is a standalone workspace: select the saved item's original
 // target, initialize its protected editable copy, then restore the saved item.
 if(activeSection==="parts"||activeSection==="staging"||activeSection==="model-creator"){
  if(activeSection!=="parts")$("#parts-tab")?.click();
  const target=record.target||(sex==="female"?"female-body":"male-body");
  if(target==="legacy-1"){report("This retired Legacy 1 item cannot be restored in the current editor.");return;}
  if(!partsTargetSelect||![ "male-body","female-body","external" ].includes(target)&&!target.startsWith("stl-")){
   report("This saved item has an unsupported editing target.");return;
  }
  partsTargetSelect.value=target;
  await activatePartsTarget(target);
  // Clear the Parts-tab filters so a valid library selection is not hidden by
  // an unrelated category/sex filter left over from a previous editing session.
  if(partsCreatedCategoryFilter)partsCreatedCategoryFilter.value="all";
  if(partsCreatedSexFilter)partsCreatedSexFilter.value="all";
  if(kind==="body"){
   populateBodyComponents();
   if(bodyPartList)bodyPartList.value=String(index);
   const restored=await loadSelectedBodyComponent();
   if(restored){frameModel(partsTargetSelect.value==="female-body"?femaleRoot:maleRoot);report("Loaded “"+record.name+"” in Parts & Apparel. You can select, move, paint, and save it there.");}
   else report("Could not load “"+record.name+"”. The saved component or its matching model rig is unavailable.");
  }else if(kind==="created"){
   populateCreatedParts();
   if(partsCreatedSelect)partsCreatedSelect.value=String(index);
   const before=combinedPartGroups.length;
   loadCreatedPart();
   const loaded=combinedPartGroups.length>before||combinedPartGroups.some(group=>group.name===record.name);
   report(loaded?"Loaded “"+record.name+"” in Parts & Apparel. It is ready for editing.":"Could not load “"+record.name+"” into the Parts & Apparel workspace.");
  }else{
   populatePartsSaves();
   const savedIndex=readPartsSaves().findIndex(item=>item.name===record.name&&item.target===record.target);
   if(partsSavedSelect)partsSavedSelect.value=String(savedIndex);
   loadPartsVersion();
   report(savedIndex>=0&&getPartsRoot()?"Loaded saved edits “"+record.name+"” in Parts & Apparel.":"Could not load saved edits “"+record.name+"” for this target.");
  }
  refreshViewerPartSelectors(sex);
  return;
 }
 const backing=$("#model-part-library");
 if(backing&&[...backing.options].some(option=>option.value===choice)){
  backing.value=choice;
  report("Adding "+record.name+" to the "+sex+" model…");
  $("#model-part-attach")?.click();
 }else report("That saved model part is no longer available. Refresh the selector.");
}
viewerPartSelector?.querySelectorAll("[data-viewer-part-kind]:not([data-viewer-part-kind=\"genitalia\"])").forEach(select=>select.addEventListener("change",async()=>{
 const kind=select.dataset.viewerPartKind,sex=activeSection==="female"?"female":activeSection==="male"?"male":viewerPartsSex;
 const source=activeSection==="parts"?document.querySelector('[data-appearance-host="parts"] [data-appearance-kind="'+kind+'"][data-appearance-sex="'+sex+'"]'):document.querySelector('[data-appearance-kind="'+kind+'"][data-appearance-sex="'+sex+'"]');
 if(!source)return;
 if(kind==="genitalia"&&sex==="male"&&(select.value==="none"||select.value==="legacy-1")){
  source.value=select.value;
  if(externalAnatomySelect.value!==select.value){externalAnatomySelect.value=select.value;externalAnatomySelect.dispatchEvent(new Event("change",{bubbles:true}));}
  source.dispatchEvent(new Event("change",{bubbles:true}));
  return;
 }
 if(select.multiple){
  const selected=new Set([...select.selectedOptions].map(option=>option.value).filter(value=>value!=="none"));
  if(!selected.size)selected.add("none");
  [...source.options].forEach(option=>option.selected=selected.has(option.value));
 }else source.value=select.value;
 source.dispatchEvent(new Event("change",{bubbles:true}));
}));
// Initial selector population runs after the device-local part stores are initialized.
document.querySelectorAll("[data-appearance-kind][data-appearance-sex]").forEach(source=>source.addEventListener("change",()=>{
 if(activeSection===source.dataset.appearanceSex)refreshViewerPartSelectors(source.dataset.appearanceSex);
}));


function setStatus(message,error=false){if(graphicsError){message="3D graphics unavailable";error=true;}state.innerHTML="<i></i>"+message.toUpperCase();state.style.borderColor=error?"#a84d5b":"";state.style.color=error?"#ff9ca8":"";}
const shadowToggle=$("#editor-shadows-toggle");
function setEditorShadows(enabled){
 const requested=Boolean(enabled),active=requested&&!reducedGraphics;
 if(renderer){renderer.shadowMap.enabled=active;renderer.shadowMap.needsUpdate=true;}
 key.castShadow=active;
 try{localStorage.setItem("optimum-3d-editor-shadows-v1",requested?"on":"off");}catch{}
 if(shadowToggle)shadowToggle.checked=requested;
}
let savedShadowSetting="on";
try{savedShadowSetting=localStorage.getItem("optimum-3d-editor-shadows-v1")||"on";}catch{}
setEditorShadows(savedShadowSetting!=="off");
shadowToggle?.addEventListener("change",()=>setEditorShadows(shadowToggle.checked));
function frameModel(modelRoot){
 const box=new THREE.Box3().setFromObject(modelRoot),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 controls.target.copy(center);const distance=Math.max(size.y*2.15,2.4);
 camera.position.set(center.x+distance*.32,center.y+size.y*.04,center.z+distance*.95);camera.lookAt(center);controls.update();
}
function partGroup(name){
 const n=name.toLowerCase();
 if(/skull|mandible|teeth|spine_cervical/.test(n))return"neck";
 if(/spine_|ribs_|sternum/.test(n))return"spine";
 if(/clavicle_|scapula_/.test(n))return"spine";
 if(/humerus_/.test(n))return"shoulders";
 if(/forearm_/.test(n))return"elbows";
 if(/hand_/.test(n))return"wrists";
 if(/femur_/.test(n))return"hips";
 if(/lower_leg_|patella_/.test(n))return"knees";
 if(/foot_/.test(n))return"ankles";
 return"base";
}
function centerOf(box){return box.getCenter(new THREE.Vector3());}
function floatAttribute(attribute){
 const values=new Float32Array(attribute.count*attribute.itemSize);
 for(let i=0;i<attribute.count;i++){
  for(let component=0;component<attribute.itemSize;component++){
   values[i*attribute.itemSize+component]=component===0?attribute.getX(i):component===1?attribute.getY(i):component===2?attribute.getZ(i):attribute.getW(i);
  }
 }
 return new THREE.Float32BufferAttribute(values,attribute.itemSize);
}
function makeGeometryWorldSpace(source){
 const geometry=source.geometry.clone();
 // Anatomy GLBs use normalized Int16 vertex attributes. Three.js writes transformed
 // values back into the original integer arrays, clipping world coordinates to [-1, 1].
 // Promote transformable attributes before applying the node's world matrix.
 for(const name of ["position","normal","tangent"]){
  const attribute=geometry.getAttribute(name);
  if(attribute && !(attribute.array instanceof Float32Array))geometry.setAttribute(name,floatAttribute(attribute));
 }
 geometry.applyMatrix4(source.matrixWorld);
 geometry.computeBoundingBox();
 return geometry;
}
function verticalPoint(box,top){const p=centerOf(box);p.y=top?box.max.y:box.min.y;return p;}
function lateralPoint(box,side,inner){const p=centerOf(box),positive=p.x>=0;const useMin=positive?inner:!inner;p.x=useMin?box.min.x:box.max.x;return p;}
function farthestBonePoint(named,boneName,origin){
 const items=named.get(boneName)||[];let maxDistance=0;
 for(const item of items){
  const position=item.geometry.getAttribute("position");
  for(let i=0;i<position.count;i++){
   const dx=position.getX(i)-origin.x,dy=position.getY(i)-origin.y,dz=position.getZ(i)-origin.z;
   maxDistance=Math.max(maxDistance,dx*dx+dy*dy+dz*dz);
  }
 }
 if(!maxDistance)throw new Error("Missing "+boneName+" geometry for distal joint placement.");
 const threshold=maxDistance*.90,result=new THREE.Vector3();let count=0;
 for(const item of items){
  const position=item.geometry.getAttribute("position");
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i),dx=x-origin.x,dy=y-origin.y,dz=z-origin.z;
   if(dx*dx+dy*dy+dz*dz>=threshold){result.x+=x;result.y+=y;result.z+=z;count++;}
  }
 }
 return count?result.divideScalar(count):origin.clone();
}
function humeralSocketPoint(named,side){
 const items=named.get("humerus_"+side)||[];
 if(!items.length)throw new Error("Missing "+side+" humerus geometry for shoulder socket placement.");
 const bounds=items.reduce((box,item)=>box.union(item.bounds),new THREE.Box3());
 // The imported skeleton is Y-up: the humeral head is the superior (top) end
 // of the upper-arm bone. Do not infer the socket from an X-side extreme;
 // that selects a lateral edge/mid-shaft point and makes the arm swing from
 // an anatomically incorrect pivot.
 const proximalY=bounds.max.y;
 const span=Math.max(bounds.max.y-bounds.min.y,1e-5),slice=span*.14;
 const sum=new THREE.Vector3();let count=0;
 for(const item of items){
  const position=item.geometry.getAttribute("position");
  for(let i=0;i<position.count;i++){
   const y=position.getY(i);
   if(y>=proximalY-slice){
    sum.x+=position.getX(i);sum.y+=y;sum.z+=position.getZ(i);count++;
   }
  }
 }
 if(!count)throw new Error("Could not resolve the proximal humeral head for the "+side+" shoulder socket.");
 const socket=sum.multiplyScalar(1/count);
 socket.y=proximalY;
 return socket;
}
function makePivot(parent,worldPosition,name,modelRoot,pivotSet){
 const p=new THREE.Group();p.name=name;p.position.copy(worldPosition);p.position.sub(parent===modelRoot?new THREE.Vector3():parent.userData.worldPosition);p.userData.worldPosition=worldPosition.clone();parent.add(p);pivotSet.all.push(p);return p;
}
function boundsFor(named,pattern){
 const boxes=[...named.entries()].filter(([name])=>pattern.test(name)).map(([,items])=>items.reduce((b,item)=>b.union(item.bounds),new THREE.Box3()));
 if(!boxes.length)return null;return boxes.reduce((b,item)=>b.union(item),new THREE.Box3());
}
async function loadAnatomyModel({kind,url,root,jointSet,pivotSet}){
 const gltf=await loader.loadAsync(url);gltf.scene.updateMatrixWorld(true);
 const skeletonGroup=gltf.scene.getObjectByName("skeleton");
 if(!skeletonGroup)throw new Error(kind+" GLB does not contain the expected skeleton system group.");
 skeletonGroup.updateMatrixWorld(true);
 const named=new Map(),sourceMeshes=[],sourceNodes=[];
 skeletonGroup.traverse(source=>{if(source.isMesh&&source.geometry?.attributes?.position)sourceNodes.push(source);});
 // Copy and transform the imported anatomy in small batches. This gives Safari
 // time to process touch input and tab changes while the skeleton is prepared.
 for(let index=0;index<sourceNodes.length;index++){
  const source=sourceNodes[index],geometry=makeGeometryWorldSpace(source);
  const bounds=geometry.boundingBox.clone(),item={source,geometry,bounds};sourceMeshes.push(item);
  if(!named.has(source.name))named.set(source.name,[]);named.get(source.name).push(item);
  if(index%8===7)await new Promise(resolve=>setTimeout(resolve,0));
 }
 const required=["skull","spine_cervical","spine_lumbar","pelvis","humerus_l","humerus_r","forearm_l","forearm_r","femur_l","femur_r","lower_leg_l","lower_leg_r"];
 const found=new Set(named.keys());const missing=required.filter(name=>!found.has(name));
 if(sourceMeshes.length<20||missing.length)throw new Error(kind+" skeleton asset is incomplete. Missing: "+missing.join(", "));
 const boxFor=(name)=>boundsFor(named,new RegExp("^"+name+"$"));
 const spineBox=boxFor("spine_lumbar"),neckBox=boxFor("spine_cervical");
 const spineWorld=centerOf(spineBox),neckWorld=centerOf(neckBox);
 const spine=makePivot(root,spineWorld,kind+" spine",root,pivotSet);jointSet.spine.push(spine);
 const neck=makePivot(spine,neckWorld,kind+" neck",root,pivotSet);jointSet.neck.push(neck);
 const groups=new Map();
 for(const side of ["l","r"]){
  const humerus=boxFor("humerus_"+side),forearm=boxFor("forearm_"+side),femur=boxFor("femur_"+side),lowerLeg=boxFor("lower_leg_"+side);
  const shoulderWorld=humeralSocketPoint(named,side),elbowWorld=kind==="Female"?farthestBonePoint(named,"humerus_"+side,shoulderWorld):lateralPoint(humerus,side,false),wristWorld=kind==="Female"?farthestBonePoint(named,"forearm_"+side,elbowWorld):lateralPoint(forearm,side,false);
  const hipWorld=verticalPoint(femur,true),kneeWorld=verticalPoint(femur,false),ankleWorld=verticalPoint(lowerLeg,false);
  const shoulder=makePivot(root,shoulderWorld,kind+" "+side+" glenohumeral socket",root,pivotSet);
  const elbow=makePivot(shoulder,elbowWorld,kind+" "+side+" elbow",root,pivotSet);
  const wrist=makePivot(elbow,wristWorld,kind+" "+side+" wrist",root,pivotSet);
  const hip=makePivot(root,hipWorld,kind+" "+side+" hip",root,pivotSet);
  const knee=makePivot(hip,kneeWorld,kind+" "+side+" knee",root,pivotSet);
  const ankle=makePivot(knee,ankleWorld,kind+" "+side+" ankle",root,pivotSet);
  jointSet.shoulders.push(shoulder);jointSet.elbows.push(elbow);jointSet.wrists.push(wrist);jointSet.hips.push(hip);jointSet.knees.push(knee);jointSet.ankles.push(ankle);
  groups.set(side,{shoulders:shoulder,elbows:elbow,wrists:wrist,hips:hip,knees:knee,ankles:ankle});
 }
 let attached=0,shoulderGirdleBones=0,humeriOnSocketPivots=0;
 for(let itemIndex=0;itemIndex<sourceMeshes.length;itemIndex++){
  const item=sourceMeshes[itemIndex];
  const name=item.source.name,group=partGroup(name),side=name.endsWith("_l")?"l":name.endsWith("_r")?"r":null;
  let parent=root,pivotWorld=new THREE.Vector3();
  if(group==="spine"){parent=spine;pivotWorld=spineWorld;}
  else if(group==="neck"){parent=neck;pivotWorld=neckWorld;}
  else if(group!=="base"&&side){parent=groups.get(side)[group];pivotWorld=parent.userData.worldPosition;}
  if(group==="spine"&&/^(clavicle_|scapula_)/.test(name))shoulderGirdleBones++;if(group==="shoulders"&&/^humerus_/.test(name))humeriOnSocketPivots++;
  const geometry=item.geometry;geometry.translate(-pivotWorld.x,-pivotWorld.y,-pivotWorld.z);geometry.computeBoundingBox();if(!geometry.getAttribute("normal"))geometry.computeVertexNormals();
  const isSkull=/^(skull|mandible|teeth)$/.test(name);
  const mesh=new THREE.Mesh(geometry,boneMaterial);mesh.name=name;mesh.visible=false;mesh.castShadow=!reducedGraphics;mesh.receiveShadow=!reducedGraphics;mesh.userData.skeletonLayer=true;
  // Hair/scalp accessories embedded in a source anatomy export must not leak
  // through the bald skin default. Interchangeable hair is rendered separately.
  if(/hair|wig|toupee|scalp.?cap|eyeball|eye[_ -]?(l|r|left|right)?$/i.test(name)){mesh.visible=false;mesh.userData.sourceAppearanceHidden=true;}
  parent.add(mesh);attached++;
  if(itemIndex%12===11)await new Promise(resolve=>setTimeout(resolve,0));
 }
 if(attached<20)throw new Error(kind+" skeleton produced only "+attached+" bone meshes.");
 root.updateMatrixWorld(true);
 if(kind==="Male"){
  const pelvisMesh=root.getObjectByName("pelvis");
  if(pelvisMesh){
   const pelvisBounds=new THREE.Box3().setFromObject(pelvisMesh);
   const pelvisPivot=new THREE.Group();pelvisPivot.name="Male pelvis articulation";
   pelvisPivot.position.copy(pelvisBounds.getCenter(new THREE.Vector3()));
   root.add(pelvisPivot);root.updateMatrixWorld(true);pelvisPivot.attach(pelvisMesh);
   pelvisPivot.userData.worldPosition=pelvisPivot.position.clone();
   pivotSet.all.push(pelvisPivot);jointSet.pelvis.push(pelvisPivot);
  }
 }
 if(kind==="Male"){
  const skinBounds=new THREE.Box3();
  root.traverse(object=>{if(object.isMesh&&object.userData?.skeletonLayer)skinBounds.expandByObject(object);});
  // Mirror the existing articulated pivot hierarchy with actual Three.js bones.
  // The surface stays one continuous model but receives joint-aware vertex weights.
  const skinBones=[],boneIndexByPivot=new Map();
  const addSkinBone=(parent,name)=>{const bone=new THREE.Bone();bone.name="Male skin rig · "+name;parent.add(bone);bone.position.set(0,0,0);const index=skinBones.length;skinBones.push(bone);boneIndexByPivot.set(parent,index);return index;};
  const rootBoneIndex=addSkinBone(root,"root");
  const spineBone=addSkinBone(spine,"spine"),neckBone=addSkinBone(neck,"neck");
  for(const side of ["l","r"]){
   const g=groups.get(side);
   for(const key of ["shoulders","elbows","wrists","hips","knees","ankles"])addSkinBone(g[key],side+" "+key);
  }
  const skinPartBoneMap={};
  const singlePart=(id,a)=>{skinPartBoneMap[id]={a};};
  const segmentPart=(id,startPivot,endPivot)=>{
   const a=boneIndexByPivot.get(startPivot),b=boneIndexByPivot.get(endPivot);
   if(a===undefined||b===undefined)throw new Error("Male skin rig is missing a segment bone for "+id+".");
   skinPartBoneMap[id]={a,b,start:startPivot.userData.worldPosition.toArray(),end:endPivot.userData.worldPosition.toArray(),startJoint:startPivot.name,endJoint:endPivot.name,endpointBlendFraction:.18};
  };
  // Torso/chest surface remains on the axial rig only. Shoulder shells are
  // separate appendages and must not share weights with the torso surface.
  const shoulderSeamCandidates=["l","r"].map(side=>({bone:boneIndexByPivot.get(groups.get(side).shoulders),position:groups.get(side).shoulders.userData.worldPosition.toArray()}));
  const hipSeamCandidates=["l","r"].map(side=>({bone:boneIndexByPivot.get(groups.get(side).hips),position:groups.get(side).hips.userData.worldPosition.toArray()}));
  skinPartBoneMap["FMA10461"]={a:spineBone,shoulders:shoulderSeamCandidates,blendRadius:.24};
  skinPartBoneMap["FMA10462"]={a:spineBone,shoulders:shoulderSeamCandidates,blendRadius:.24};
  singlePart("FMA22988",spineBone);
  skinPartBoneMap["FMA22984"]={a:rootBoneIndex,shoulders:hipSeamCandidates,blendRadius:.18};
  skinPartBoneMap["FMA54319"]={a:rootBoneIndex,shoulders:hipSeamCandidates,blendRadius:.18};
  skinPartBoneMap["FMA45285"]={a:rootBoneIndex,shoulders:hipSeamCandidates,blendRadius:.18};
  segmentPart("FMA23021",spine,neck);singlePart("FMA12166",neckBone);singlePart("FMA54241",neckBone);
  for(const side of ["l","r"]){
   const g=groups.get(side);
   const upperId=side==="r"?"FMA37722":"FMA37723";
   const forearmId=side==="r"?"FMA38266":"FMA38267";
   const handId=side==="r"?"FMA38296":"FMA38297";
   const thighId=side==="r"?"FMA37791":"FMA37792";
   const legId=side==="r"?"FMA37829":"FMA37830";
   const footId=side==="r"?"FMA37835":"FMA37836";
   skinPartBoneMap[upperId]={a:boneIndexByPivot.get(g.shoulders),b:boneIndexByPivot.get(g.elbows),start:g.shoulders.userData.worldPosition.toArray(),end:g.elbows.userData.worldPosition.toArray(),startJoint:g.shoulders.name,endJoint:g.elbows.name,endpointBlendFraction:.18,startBridgeBone:spineBone,startBridgeWeight:.32};
   segmentPart(forearmId,g.elbows,g.wrists);
   skinPartBoneMap[handId]={a:boneIndexByPivot.get(g.wrists),startJoint:g.wrists.name,endJoint:g.wrists.name};
   segmentPart(thighId,g.hips,g.knees);segmentPart(legId,g.knees,g.ankles);
   skinPartBoneMap[footId]={a:boneIndexByPivot.get(g.ankles),startJoint:g.ankles.name,endJoint:g.ankles.name};
  }
  root.updateMatrixWorld(true);
  const skinSkeleton=new THREE.Skeleton(skinBones);skinSkeleton.calculateInverses();skinSkeleton.update();root.userData.skinSkeleton=skinSkeleton;
  const skin=await buildMaleSkin({THREE,loader,url:new URL("../assets/anatomy/body-skin.glb",import.meta.url).href,targetBounds:skinBounds,root,skeleton:skinSkeleton,rootBoneIndex,partBoneMap:skinPartBoneMap});
  // Legacy 1 has been retired; standard male skin contains only the body surface.
  root.userData.maleSkinSections=Object.fromEntries(Object.entries(skin.sections).filter(([key])=>!key.startsWith("legacy-1-")));
  root.userData.maleSkinMeshes=[];skin.group.traverse(object=>{if(object.isSkinnedMesh)root.userData.maleSkinMeshes.push(object);});
  root.userData.maleSkinMeshCount=root.userData.maleSkinMeshes.length;root.userData.legacyAverageSource={loaded:false,retired:true};
  root.userData.maleSkinSkeleton=skinSkeleton;
  root.userData.maleSkinBoneIndices={spine:spineBone,neck:neckBone,shoulders:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).shoulders)),elbows:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).elbows)),wrists:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).wrists)),hips:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).hips)),knees:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).knees)),ankles:["l","r"].map(side=>boneIndexByPivot.get(groups.get(side).ankles))};
  skin.group.visible=true;
  root.userData.maleSkinInfo={meshCount:skin.meshCount,sourceTriangles:skin.sourceTriangles,visibleTriangles:skin.visibleTriangles,skinnedVertices:skin.skinnedVertices,boneCount:skin.boneCount,excludedParts:skin.excludedParts,excludedPartCounts:skin.excludedPartCounts,excludedTriangleTotal:skin.excludedTriangleTotal,excludedHairTriangles:skin.excludedHairTriangles,sectionCounts:skin.sectionCounts,sectionBoneUsage:skin.sectionBoneUsage,receivesShadow:skin.receivesShadow,boundaryTopology:skin.boundaryTopology,anchoredEndpointVertices:skin.anchoredEndpointVertices,scale:skin.scale,offset:skin.offset};
 }
 const assembledBounds=new THREE.Box3().setFromObject(root);
 // Validate only the articulated skeleton. The removable skin deliberately
 // overlaps the bone bounds and must not influence skeleton alignment.
 const skeletonBounds=new THREE.Box3();
 root.updateMatrixWorld(true);
 root.traverse(object=>{if(object.isMesh&&object.userData?.skeletonLayer)skeletonBounds.expandByObject(object);});
 if(skeletonBounds.isEmpty()||!Number.isFinite(skeletonBounds.min.y)||skeletonBounds.min.y<-.08||skeletonBounds.max.y<1.4){
  throw new Error(kind+" skeleton assembly failed its vertical alignment check: "+skeletonBounds.min.y.toFixed(3)+" to "+skeletonBounds.max.y.toFixed(3)+" m.");
 }
 const shoulderSockets=jointSet.shoulders.map(p=>p.userData.worldPosition.toArray());if(shoulderSockets.length!==2||new THREE.Vector3(...shoulderSockets[0]).distanceTo(new THREE.Vector3(...shoulderSockets[1]))<.2)throw new Error(kind+" shoulder sockets are not independently positioned.");return{attached,parts:sourceMeshes.length,bounds:{min:skeletonBounds.min.toArray(),max:skeletonBounds.max.toArray()},outerBounds:{min:assembledBounds.min.toArray(),max:assembledBounds.max.toArray()},shoulderSockets,shoulderGirdleBones,humeriOnSocketPivots,skinMeshCount:root.userData.maleSkinMeshCount||0,skinSurface:root.userData.maleSkinInfo||null,missingOptional:[...found].filter(name=>!required.includes(name))};
}
function legWorldCenters(root){
 root.updateMatrixWorld(true);
 return ["femur_l","femur_r","lower_leg_l","lower_leg_r"].map(name=>{
  const mesh=root.getObjectByName(name);if(!mesh)return{name,center:null};
  const box=new THREE.Box3().setFromObject(mesh);return{name,center:box.getCenter(new THREE.Vector3()).toArray()};
 });
}
function posingBodyJointDeltas(body){
 return Object.fromEntries(Object.entries(body?.joints||{}).map(([key,list])=>[key,list.map(bone=>({...bone.userData.optimumDelta}))]));
}
function posingBodyLegWorldCenters(body){
 if(!body?.scene)return[];
 body.scene.updateMatrixWorld(true);
 const allBones=[...(body.bones?.values()||[])],normalize=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,"");
 return ["upperleg02.L","upperleg02.R"].map(name=>{
  const bone=body.bones?.get(name)||allBones.find(item=>normalize(item.name)===normalize(name));
  return{name,center:bone?bone.getWorldPosition(new THREE.Vector3()).toArray():null};
 });
}
let maleLoadPromise=null;
async function loadMaleModel(){
 if(maleReady)return true;
 if(maleLoadPromise)return maleLoadPromise;
 maleLoadPromise=(async()=>{
 const base=new URL("../assets/anatomy/",import.meta.url);
 try{
  setStatus("Loading new male skeleton");
  const male=await loadAnatomyModel({kind:"Male",url:new URL("anatomy-male.glb",base).href,root:maleRoot,jointSet:maleJoints,pivotSet:malePivots});
  maleReady=true;legacyAnatomyRoot.visible=externalAnatomySelect.value==="legacy-1"&&(activeSection==="parts"||(activeSection==="male"&&activeLayer==="skin"));syncLegacyPelvicSurfaceVisibility();if(activeSection==="male"){maleRoot.visible=true;frameModel(maleRoot);$("#view-label").textContent="MALE SKELETON · ARTICULATED RIG";setStatus("New male skeleton ready");}if(pendingPose?.section==="male"){const queued=pendingPose.name;pendingPose=null;pose(queued,"male");}
  window.__optimum3DEditor={source:"Open Anatomy 3D · anatomy-male.glb",connectionNode:null,bodyRigCompatibility:()=>{const maleBones=malePosingBody?.visibleMeshes?.[0]?.skeleton?.bones?.map(bone=>bone.name)||[],femaleBones=femalePosingBody?.visibleMeshes?.[0]?.skeleton?.bones?.map(bone=>bone.name)||[],maleSet=new Set(maleBones),femaleSet=new Set(femaleBones),compactMaleSkinRig=maleRoot.userData.maleSkinSkeleton?.bones?.map(bone=>bone.name)||[],compactMaleToFemalePlan=compactMaleSkinRig.length?buildBodyRigRetargetPlan(compactMaleSkinRig,femaleBones,compactMaleSkinRig.map((_,index)=>index)):null;return{maleCount:maleBones.length,femaleCount:femaleBones.length,exactOrder:JSON.stringify(maleBones)===JSON.stringify(femaleBones),shared:maleBones.filter(name=>femaleSet.has(name)),maleOnly:maleBones.filter(name=>!femaleSet.has(name)),femaleOnly:femaleBones.filter(name=>!maleSet.has(name)),compactMaleSkinRig,compactMaleToFemalePlan};},garmentParts:()=>{const items=[];maleAppearance?.roots?.clothing?.traverse(object=>{if(object.userData?.garmentPart)items.push({name:object.name,skinned:object.isSkinnedMesh===true,clearanceMeters:object.userData.surfaceClearanceMeters,triangles:object.userData.triangleCount||0});});return items;},boneCount:male.attached,anatomicalParts:male.parts,bounds:male.bounds,shoulderSockets:male.shoulderSockets,shoulderGirdleBones:male.shoulderGirdleBones,humeriOnSocketPivots:male.humeriOnSocketPivots,skinMeshCount:malePosingBody?.visibleMeshes.length||0,skinSurface:{source:"male-base-mesh-base_male.glb",boneCount:malePosingBody?.boneCount||0,visibleTriangles:(malePosingBody?.visibleMeshes||[]).reduce((sum,mesh)=>sum+(mesh.geometry.index?.count||0)/3,0),receivesShadow:true},legacyAverageSource:maleRoot.userData.legacyAverageSource||{loaded:false},skinBoneIndices:maleRoot.userData.maleSkinBoneIndices,nativeJointDeltas:()=>posingBodyJointDeltas(malePosingBody),nativeLegWorldCenters:()=>posingBodyLegWorldCenters(malePosingBody),skinSections:()=>{const mesh=malePosingBody?.visibleMeshes?.[0];if(!mesh)return{};const bounds=new THREE.Box3().setFromObject(malePosingBody.scene);return{body:{visible:!!malePosingBody.scene.visible,meshCount:malePosingBody.visibleMeshes.length,vertices:malePosingBody.visibleMeshes.reduce((sum,item)=>sum+(item.geometry.getAttribute("position")?.count||0),0),triangles:malePosingBody.visibleMeshes.reduce((sum,item)=>sum+(item.geometry.index?.count||0)/3,0),castsShadow:malePosingBody.visibleMeshes.every(item=>item.castShadow),receivesShadow:malePosingBody.visibleMeshes.every(item=>item.receiveShadow),bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}}};},setSkinSectionVisible:(key,visible)=>{if(key!=="body"||!malePosingBody)return false;malePosingBody.scene.visible=!!visible&&activeSection==="male"&&activeLayer==="skin";return true;},editableCopyState:()=>{const sources=malePosingBody?.visibleMeshes||[],copies=sources.filter(source=>modelEditCopies.has(source));return{sourceMeshes:sources.length,copyMeshes:copies.length,editableVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.geometry?.getAttribute("position")?.count||0),0),geometryIndependent:copies.every(source=>source.geometry!==modelEditCopies.get(source).geometry),skeletonShared:copies.every(source=>source.skeleton===modelEditCopies.get(source).skeleton),originalsHidden:copies.every(source=>source.visible===false),paintedMeshes:copies.filter(source=>modelEditCopies.get(source)?.userData?.paintMask).length,paintTone:copies.map(source=>modelEditCopies.get(source)?.userData?.lastPaintTone).find(Boolean)||null,paintedVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.userData?.paintMask?.reduce((total,value)=>total+value,0)||0),0)};},modelCreatorWidthState:()=>getCurrentEditableMeshes().map(mesh=>({name:mesh.name,widths:{...(mesh.userData.modelCreatorComponentWidths||{})},hasBasePositions:!!mesh.userData.modelCreatorBasePositions})),skinLayerState:()=>{const visibleSkeleton=[],selectedRoot=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene:maleStaticModels.get(maleBodyModelId)?.scene,skin=[];maleRoot.updateMatrixWorld(true);selectedRoot?.updateMatrixWorld(true,true);const effectivelyVisible=o=>{for(let node=o;node;node=node.parent)if(!node.visible)return false;return true;};selectedRoot?.traverse(o=>{if(o.userData?.posingBody&&o.isSkinnedMesh&&!o.userData?.modelEditSourceHidden&&!o.userData?.overlaySourceHidden&&!!o.userData?.overlayVariant===(maleBodyModelId==="male-overlay-v1")&&effectivelyVisible(o))skin.push(o.name);});maleRoot.traverse(o=>{if(o.userData?.skeletonLayer&&effectivelyVisible(o))visibleSkeleton.push(o.name);});return{count:skin.length,visible:skin.length,names:skin,visibleSkeleton,skinnedCount:skin.length,visibleOptional:0};},bodyState:()=>{const mesh=malePosingBody?.visibleMeshes?.[0],all=malePosingBody?.visibleMeshes||[];return{loaded:!!malePosingBody,visible:!!malePosingBody?.scene?.visible,boneCount:malePosingBody?.boneCount||0,meshCount:malePosingBody?.bodyNodes?.length||0,skinnedMeshCount:all.filter(item=>item.isSkinnedMesh).length,vertices:all.reduce((sum,item)=>sum+(item.geometry.getAttribute("position")?.count||0),0),triangles:all.reduce((sum,item)=>sum+(item.geometry.index?.count||0)/3,0),material:{map:!!mesh?.material?.map,bumpMap:!!mesh?.material?.bumpMap,roughness:mesh?.material?.roughness},surfaceDetails:malePosingBody?.surfaceDetails||{},joints:Object.fromEntries(Object.entries(malePosingBody?.joints||{}).map(([key,list])=>[key,list.length]))};},bodyDeformationProbe:()=>{const model=maleBodyModelId==="base-male-v1"?malePosingBody:maleStaticModels.get(maleBodyModelId),meshes=(model?.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh&&mesh.skeleton);if(!meshes.length)return{points:[],vertices:0,boneCount:0,modelId:maleBodyModelId};model.scene.updateWorldMatrix(true,true);const points=[];let vertices=0,boneCount=0;for(const mesh of meshes){mesh.skeleton?.update();const p=mesh.geometry.getAttribute("position");vertices+=p.count;boneCount=Math.max(boneCount,mesh.skeleton?.bones?.length||0);const stride=1;for(let i=0;i<p.count;i+=stride)points.push(mesh.getVertexPosition(i,new THREE.Vector3()).toArray());}return{points,vertices,boneCount,modelId:maleBodyModelId};},skinDeformationProbe:(boneIndices=null)=>{maleRoot.updateMatrixWorld(true);maleRoot.userData.maleSkinSkeleton?.update();const points=[];let vertexCount=0;const selected=boneIndices===null?null:new Set(Array.isArray(boneIndices)?boneIndices:[boneIndices]);maleRoot.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;const p=mesh.geometry.getAttribute("position"),si=mesh.geometry.getAttribute("skinIndex"),sw=mesh.geometry.getAttribute("skinWeight");const matches=[];for(let i=0;i<p.count;i++){if(selected){let influenced=false;for(let c=0;c<4;c++){if(selected.has(Math.round(c===0?si.getX(i):c===1?si.getY(i):c===2?si.getZ(i):si.getW(i)))&&(c===0?sw.getX(i):c===1?sw.getY(i):c===2?sw.getZ(i):sw.getW(i))>.001){influenced=true;break;}}if(!influenced)continue;}matches.push(i);}vertexCount+=matches.length;const stride=Math.max(1,Math.ceil(matches.length/256));for(let j=0;j<matches.length;j+=stride)points.push(mesh.getVertexPosition(matches[j],new THREE.Vector3()).toArray());});return{skinnedMeshCount:maleRoot.userData.maleSkinMeshCount||0,boneCount:maleRoot.userData.maleSkinSkeleton?.bones.length||0,vertexCount,points};},joints:Object.fromEntries(Object.entries(maleJoints).map(([k,v])=>[k,v.length])),jointAngles:()=>Object.fromEntries(Object.entries(maleJoints).map(([k,v])=>[k,v.map(p=>({x:p.rotation.x,y:p.rotation.y,z:p.rotation.z}))])),legWorldCenters:()=>legWorldCenters(maleRoot),currentPose:()=>activePoses.male,focusLegacyAnatomyForTest:()=>{legacyAnatomyRoot.updateMatrixWorld(true);const mesh=getPartsMeshes(legacyAnatomyRoot).find(object=>object.isMesh&&object.visible)||getPartsMeshes(legacyAnatomyRoot).find(object=>object.isMesh);if(!mesh)throw new Error("Legacy 1 has no visible mesh to frame.");mesh.geometry.computeBoundingBox();mesh.updateWorldMatrix(true,false);const center=mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new THREE.Vector3())),bounds=new THREE.Box3().setFromObject(mesh),size=bounds.getSize(new THREE.Vector3()),distance=Math.max(size.length()*2.6,.24);controls.target.copy(center);camera.position.set(center.x+distance*.32,center.y+distance*.04,center.z+distance*.95);camera.lookAt(center);controls.update();camera.updateMatrixWorld(true);return true;},
 legacyAnatomyState:()=>{legacyAnatomyRoot.updateMatrixWorld(true);camera.updateMatrixWorld(true);const meshes=getPartsMeshes(legacyAnatomyRoot),mesh=meshes.find(object=>object.isMesh&&object.visible)||meshes.find(object=>object.isMesh);let point;if(mesh){mesh.geometry.computeBoundingBox();mesh.updateWorldMatrix(true,false);point=mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));}else point=legacyAnatomyRoot.getWorldPosition(new THREE.Vector3());point.project(camera);const rect=canvas.getBoundingClientRect(),x=rect.left+(point.x+1)*rect.width/2,y=rect.top+(1-point.y)*rect.height/2,ndc=new THREE.Vector2(((x-rect.left)/rect.width)*2-1,-((y-rect.top)/rect.height)*2+1),probe=new THREE.Raycaster();probe.setFromCamera(ndc,camera);const hits=probe.intersectObject(legacyAnatomyRoot,true);const fallbackMesh=mesh?.geometry?.boundingBox&&!mesh.geometry.boundingBox.isEmpty()?mesh:null;const fallbackHit=!!fallbackMesh&&legacyAnatomyRoot.visible;return{visible:legacyAnatomyRoot.visible,sourceReady:legacyAnatomyRoot.userData?.legacyId===1&&legacyAnatomyRoot.userData?.skinnedMeshCount>0,assemblyName:legacyAnatomyRoot.name,parentedToPelvis:legacyAnatomyRoot.userData?.parentedToPelvis===true,sourceRootRemoved:!legacyAnatomySourceRoot.parent&&legacyAnatomySourceRoot.children.length===0,skinnedMeshCount:meshes.filter(object=>object.isSkinnedMesh&&object.skeleton===maleRoot.userData.maleSkinSkeleton).length,selected:attachedPartSelection===legacyAnatomyRoot,dragEnabled:attachedPartMeshes.male.includes(legacyAnatomyRoot),position:legacyAnatomyRoot.position.toArray(),createdParts:meshes.filter(object=>object.userData?.createdComponent===true).map(object=>({name:object.name,position:object.position.toArray(),worldPosition:object.getWorldPosition(new THREE.Vector3()).toArray()})),pick:{x,y,hits:hits.length||(fallbackHit?1:0),hitName:hits[0]?.object?.name||(fallbackHit?"Legacy 1 projected-bounds fallback":null)},meshCount:meshes.length};},externalAnatomyState:()=>{const assembly=externalAnatomyRoot.children[0];return{visible:externalAnatomyRoot.visible,attached:externalAnatomyAttached,preset:externalAnatomyRoot.userData.activePreset,centerlineLength:assembly?.userData?.centerlineLength||0,presetLength:assembly?.userData?.presetLength||0,contains:assembly?.userData?.contains||[],meshCount:assembly?.children?.filter(child=>child.isMesh).length||0,skinVisible:(()=>{let count=0;maleRoot.traverse(object=>{if(object.userData?.skinLayer&&!object.userData?.legacyAnatomyPart&&object.visible){let visible=true;for(let parent=object.parent;parent;parent=parent.parent)if(!parent.visible){visible=false;break;}if(visible)count++;}});return count;})(),skeletonVisible:(()=>{let count=0;maleRoot.traverse(object=>{if(object.userData?.skeletonLayer&&object.visible)count++;});return count;})(),attachmentSocket:assembly?.userData?.attachmentSocket||null,frontPlaneProfile:assembly?.userData?.frontPlaneProfile===true,position:externalAnatomyRoot.position.toArray(),rotation:externalAnatomyRoot.rotation.toArray(),scale:externalAnatomyRoot.scale.x,dragPoint:()=>{externalAnatomyRoot.updateMatrixWorld(true);camera.updateMatrixWorld(true);const glans=externalAnatomyRoot.children[0]?.children.find(object=>object.name.startsWith("Glans"));if(glans){glans.geometry.computeBoundingBox();glans.updateWorldMatrix(true,false);}const point=glans?glans.localToWorld(glans.geometry.boundingBox.getCenter(new THREE.Vector3())):externalAnatomyRoot.localToWorld(new THREE.Vector3(0,-.04,.08));point.project(camera);const rect=canvas.getBoundingClientRect(),x=rect.left+(point.x+1)*rect.width/2,y=rect.top+(1-point.y)*rect.height/2,ndc=new THREE.Vector2(((x-rect.left)/rect.width)*2-1,-((y-rect.top)/rect.height)*2+1),probe=new THREE.Raycaster();probe.setFromCamera(ndc,camera);const hits=probe.intersectObject(externalAnatomyRoot,true);return{x,y,hits:hits.length,hitName:hits[0]?.object?.name||null};},dragging:!!apparelDrag};},cameraState:()=>({position:camera.position.toArray(),target:controls.target.toArray(),distance:camera.position.distanceTo(controls.target)}),ready:true};
  // If Legacy 1 was chosen while the Male skeleton was still loading, promote
  // it to the draggable whole-assembly selection as soon as its source is ready.
  if(externalAnatomySelect.value==="legacy-1"&&activeSection==="male"&&activeLayer==="skin")selectExternalAnatomy();
  if(activeLayer==="skin")void loadMaleSkin();
  return true;
 }catch(error){const message=error?.message||String(error);console.error("New male skeleton failed:",error);window.__optimum3DEditor={source:"Open Anatomy 3D · anatomy-male.glb",ready:false,error:message};setStatus("Male skeleton failed",true);$("#view-hint").textContent=message;return false;}

 })().finally(()=>{maleLoadPromise=null;});
 return maleLoadPromise;
}
function syncMaleBodyVisibility(){
 const skinVisible=activeSection==="male"&&activeLayer==="skin",baseOrOverlay=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1",creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";
 if(malePosingBody){malePosingBody.scene.visible=skinVisible&&(baseOrOverlay||creatorActive);if(creatorActive)for(const mesh of malePosingBody.visibleMeshes||[])mesh.visible=false;}
 maleOverlayVariant?.setVisible(skinVisible&&maleBodyModelId==="male-overlay-v1");syncOverlayEditableCopies(maleOverlayVariant);syncBaseEditableCopies("male",skinVisible&&maleBodyModelId==="base-male-v1");
 if(maleAppearance){const accessoryVisible=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1";maleAppearance.roots.hair.visible=activeSection==="male"&&accessoryVisible;maleAppearance.roots.eyes.visible=activeSection==="male"&&accessoryVisible;maleAppearance.setClothingVisible(activeSection==="male"&&(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1")&&activeLayer==="skin");}
 for(const [id,model] of maleStaticModels){const visible=skinVisible&&id===maleBodyModelId;model.scene.visible=visible;if(creatorActive&&visible)for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
}
let maleSkinReady=false,maleSkinLoadPromise=null;
async function loadMaleSkin(){
 if(!maleReady){const loaded=await loadMaleModel();if(!loaded)return false;}
 if(maleSkinReady)return true;
 if(maleSkinLoadPromise)return maleSkinLoadPromise;
 maleSkinLoadPromise=(async()=>{try{
  malePosingBody=await loadPosingBody({THREE,loader,url:new URL("./male-base-mesh-base_male.glb",import.meta.url).href,kind:"male",reducedGraphics});
  maleRoot.add(malePosingBody.scene);malePosingBody.scene.visible=activeSection==="male"&&activeLayer==="skin";

  maleAppearance=createAppearanceSet(THREE,maleRoot,"male",maleRoot.userData.skinSkeleton);
  maleAppearance.setVisible(activeSection==="male");
  maleAppearance.setClothingVisible(activeSection==="male"&&activeLayer==="skin");
  window.__optimumAppearanceRenderer=window.__optimumAppearanceRenderer||{};window.__optimumAppearanceRenderer.male=maleAppearance.roots;
  const savedMaleAppearance=appearanceSelections?.male||window.__optimumAppearance?.state?.()?.male;
  if(savedMaleAppearance)applyAppearanceSelection("male",savedMaleAppearance);

  maleSkinReady=true;
  if(window.__optimum3DEditor){window.__optimum3DEditor.skinMeshCount=malePosingBody?.visibleMeshes.length||0;window.__optimum3DEditor.skinSurface={source:"male-base-mesh-base_male.glb",boneCount:malePosingBody?.boneCount||0,visibleTriangles:(malePosingBody?.visibleMeshes||[]).reduce((sum,mesh)=>sum+(mesh.geometry.index?.count||0)/3,0),receivesShadow:true};}
  syncMaleBodyVisibility();
  if(activeSection==="male"&&activeLayer==="skin"){setStatus("Male skin shell ready");$("#view-label").textContent="MALE SKIN · ARTICULATED OUTER SHELL";}
  return true;
 }catch(error){console.error("Male skin load failed:",error);setStatus("Male skin failed to load",true);$("#view-hint").textContent=error?.message||String(error);return false;}finally{maleSkinLoadPromise=null;}})();
 return maleSkinLoadPromise;
}
let femaleLoadPromise=null;
async function loadFemaleModel(){
 if(femaleReady)return true;
 if(femaleLoadPromise)return femaleLoadPromise;
 femaleLoadPromise=(async()=>{
 const base=new URL("../assets/anatomy/",import.meta.url);
 try{
  setStatus("Loading new female skeleton");
  const female=await loadAnatomyModel({kind:"Female",url:new URL("anatomy-female.glb",base).href,root:femaleRoot,jointSet:femaleJoints,pivotSet:femalePivots});
  femalePosingBody=await loadPosingBody({THREE,loader,url:new URL("./female-base-mesh-base_female.glb",import.meta.url).href,kind:"female",reducedGraphics});
  femaleRoot.add(femalePosingBody.scene);femalePosingBody.scene.visible=activeSection==="female"&&activeLayer==="skin"&&femaleBodyModelId==="base-female-v1";

  // The retired procedural female shell is no longer built or rendered.
  // Keep this small compatibility adapter for existing skin-layer UI hooks;
  // all breast controls now operate on the native female GLB breast bones.
  femaleSkinLayer={
    ready:true,
    noClothing:true,
    underwearMeshCount:0,
    setVisible:()=>false,
    updatePose:()=>{},
    setBreast:(size,lift,separation)=>femalePosingBody?.setBreast(size,lift,separation)??false,
    breastState:()=>femalePosingBody?.breastState?.()||[],
    limbState:()=>[]
  };
  applyFemaleBreastControls();
  femaleAppearance=createAppearanceSet(THREE,femaleRoot,"female",femaleRoot.userData.skinSkeleton);
  femaleAppearance.setVisible(activeSection==="female");
  femaleAppearance.setClothingVisible(activeSection==="female"&&activeLayer==="skin");
  window.__optimumAppearanceRenderer=window.__optimumAppearanceRenderer||{};window.__optimumAppearanceRenderer.female=femaleAppearance.roots;
  const savedFemaleAppearance=appearanceSelections?.female||window.__optimumAppearance?.state?.()?.female;
  if(savedFemaleAppearance)applyAppearanceSelection("female",savedFemaleAppearance);
  femaleReady=true;if(pendingFemaleAnatomy)void selectFemaleAnatomy(pendingFemaleAnatomy);pose("aPose","female");if(activeSection==="female"){femaleRoot.visible=true;frameModel(femaleRoot);$("#view-label").textContent="FEMALE SKELETON · ARTICULATED RIG";setStatus("New female skeleton ready");}else if(activeSection==="male"){setStatus("Both new skeletons ready");}
  window.__optimum3DFemale={surfaceDetails:femalePosingBody?.surfaceDetails||{},source:"Open Anatomy 3D · anatomy-female.glb",boneCount:female.attached,anatomicalParts:female.parts,bounds:female.bounds,shoulderSockets:female.shoulderSockets,shoulderGirdleBones:female.shoulderGirdleBones,humeriOnSocketPivots:female.humeriOnSocketPivots,connectionNode:null,missing:[],joints:Object.fromEntries(Object.entries(femaleJoints).map(([k,v])=>[k,v.length])),jointAngles:()=>Object.fromEntries(Object.entries(femaleJoints).map(([k,v])=>[k,v.map(p=>({x:p.rotation.x,y:p.rotation.y,z:p.rotation.z}))])),legWorldCenters:()=>legWorldCenters(femaleRoot),currentPose:()=>activePoses.female,nativeJointDeltas:()=>posingBodyJointDeltas(femalePosingBody),nativeLegWorldCenters:()=>posingBodyLegWorldCenters(femalePosingBody),editableCopyState:()=>{const sources=femalePosingBody?.visibleMeshes||[],copies=sources.filter(source=>modelEditCopies.has(source));return{sourceMeshes:sources.length,copyMeshes:copies.length,geometryIndependent:copies.every(source=>source.geometry!==modelEditCopies.get(source).geometry),skeletonShared:copies.every(source=>source.skeleton===modelEditCopies.get(source).skeleton),originalsHidden:copies.every(source=>source.visible===false),paintedMeshes:copies.filter(source=>modelEditCopies.get(source)?.userData?.paintMask).length,editableVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.geometry?.getAttribute("position")?.count||0),0),paintCoverage:(()=>{const copy=copies.map(source=>modelEditCopies.get(source)).find(mesh=>mesh?.userData?.paintMask?.some(value=>value));const color=copy?.geometry?.getAttribute("color"),mask=copy?.userData?.paintMask;if(!copy||!mask)return null;const painted=mask.reduce((total,value)=>total+value,0),vertex=mask.findIndex(value=>!value);return{meshVertices:copy.geometry.getAttribute("position")?.count||0,paintedVertices:painted,unpaintedVertices:mask.length-painted,unpaintedColor:color&&vertex>=0?"#"+[color.getX(vertex),color.getY(vertex),color.getZ(vertex)].map(value=>Math.round(value*255).toString(16).padStart(2,"0")).join(""):null};})(),paintedVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.userData?.paintMask?.reduce((total,value)=>total+value,0)||0),0),paintTone:copies.map(source=>modelEditCopies.get(source)?.userData?.lastPaintTone).find(Boolean)||null};},skinLayerState:()=>{const names=[],visibleSkeleton=[],selectedRoot=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody?.scene:femaleStaticModels.get(femaleBodyModelId)?.scene;femaleRoot.updateMatrixWorld(true);selectedRoot?.updateMatrixWorld(true,true);const effectivelyVisible=o=>{for(let node=o;node;node=node.parent)if(!node.visible)return false;return true;};selectedRoot?.traverse(o=>{if(o.userData?.posingBody&&o.isSkinnedMesh&&!o.userData?.modelEditSourceHidden&&!o.userData?.overlaySourceHidden&&!!o.userData?.overlayVariant===(femaleBodyModelId==="female-overlay-v1")&&effectivelyVisible(o))names.push(o.name);});femaleRoot.traverse(o=>{if(o.userData?.skeletonLayer&&effectivelyVisible(o))visibleSkeleton.push(o.name);});const mesh=femalePosingBody?.visibleMeshes?.[0];return{ready:!!femalePosingBody,visible:names.length,names,visibleNames:names,skinnedCount:names.length,visibleSkeleton,surface:mesh?{vertices:mesh.geometry.getAttribute("position")?.count||0,triangles:(mesh.geometry.index?.count||0)/3}:null,surfaceSource:"female-base-mesh-base_female.glb",noClothing:true,underwearMeshCount:0,clothingVisible:(()=>{let visible=false;femaleAppearance?.roots?.clothing?.traverse(object=>{if(!object.isMesh)return;for(let node=object;node;node=node.parent)if(!node.visible)return;visible=true;});return visible;})()};},bodyState:()=>{const mesh=femalePosingBody?.visibleMeshes?.[0],all=femalePosingBody?.visibleMeshes||[];return{loaded:!!femalePosingBody,visible:!!femalePosingBody?.scene?.visible,boneCount:femalePosingBody?.boneCount||0,meshCount:femalePosingBody?.bodyNodes?.length||0,skinnedMeshCount:all.length,vertices:all.reduce((sum,item)=>sum+(item.geometry.getAttribute("position")?.count||0),0),triangles:all.reduce((sum,item)=>sum+(item.geometry.index?.count||0)/3,0),material:{map:!!mesh?.material?.map,bumpMap:!!mesh?.material?.bumpMap,roughness:mesh?.material?.roughness},surfaceDetails:femalePosingBody?.surfaceDetails||null,joints:Object.fromEntries(Object.entries(femalePosingBody?.joints||{}).map(([key,list])=>[key,list.length]))};},bodyDeformationProbe:()=>{const overlay=femaleBodyModelId==="female-overlay-v1"?femaleOverlayVariant:null,model=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody:femaleStaticModels.get(femaleBodyModelId),meshes=(overlay?.visibleMeshes()||model?.visibleMeshes||[]).filter(mesh=>mesh.isSkinnedMesh);if(!meshes.length)return{points:[],vertices:0,boneCount:0,modelId:femaleBodyModelId};model.scene.updateWorldMatrix(true,true);const points=[];let vertices=0,boneCount=0;for(const mesh of meshes){mesh.skeleton?.update();const p=mesh.geometry.getAttribute("position");vertices+=p.count;boneCount=Math.max(boneCount,mesh.skeleton?.bones?.length||0);const stride=Math.max(1,Math.ceil(p.count/128));for(let i=0;i<p.count;i+=stride)points.push(mesh.getVertexPosition(i,new THREE.Vector3()).toArray());}return{points,vertices,boneCount,modelId:femaleBodyModelId};},breastState:()=>femaleSkinLayer?.breastState?.()||null,limbState:()=>femaleSkinLayer?.limbState?.()||[],ready:true};
  return true;
 }catch(error){const message=error?.message||String(error);console.error("New female skeleton failed:",error);window.__optimum3DFemale={source:"Open Anatomy 3D · anatomy-female.glb",ready:false,error:message};setStatus("Female skeleton failed",true);$("#view-hint").textContent=message;return false;}
 })().finally(()=>{femaleLoadPromise=null;});
 return femaleLoadPromise;
}

const jointSelect=$("#joint-select"),axisSelect=$("#axis-select"),slider=$("#angle-slider"),angleValue=$("#angle-value");
const externalAnatomySelect=$("#external-anatomy-preset"),externalAnatomyStatus=$("#external-anatomy-status");
const breastSize=$("#female-breast-size"),breastLift=$("#female-breast-lift"),breastSpacing=$("#female-breast-spacing");
function applyFemaleBreastControls(){femalePosingBody?.setBreast(Number(breastSize?.value||1),Number(breastLift?.value||0),Number(breastSpacing?.value||1));}
[breastSize,breastLift,breastSpacing].filter(Boolean).forEach(input=>input.addEventListener("input",applyFemaleBreastControls));
const placementBase=new THREE.Vector3(0,.875,.105);
const placementMode=$("#apparel-transform-mode");
const placementStatus=$("#apparel-placement-status");
const placementInputs=[...document.querySelectorAll("[data-placement]")];
const placementSave=$("#apparel-placement-save");
const placementReset=$("#apparel-placement-reset");
const placementKey=preset=>"optimum-3d-editor-apparel-placement-v1:"+preset;
function placementChanged(message="Unsaved changes — press Save to keep this placement on this device."){if(placementStatus)placementStatus.textContent=message;}
function getPlacementRoot(){return activeSection==="female"?femalePartsRoot:activeSection==="male"&&maleSTLRoot.children.length?maleSTLRoot:activeSection==="parts"&&(partsTargetSelect?.value||"").startsWith("stl-")?partsSTLRoot:externalAnatomyRoot;}
function getPlacementPreset(root=getPlacementRoot()){
 if(root===maleSTLRoot)return root.userData.selectedSTLId||"male-stl";
 return root===femalePartsRoot?root.userData.selectedSTLId||document.querySelector('[data-appearance-kind="genitalia"][data-appearance-sex="female"]')?.value||"female":externalAnatomySelect.value;
}
function getPlacementBase(root=getPlacementRoot()){
 if(root===maleSTLRoot)return placementBase;
 if(root!==femalePartsRoot)return placementBase;
 if(root.userData.skinBound)return new THREE.Vector3(0,0,0);
 const body=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody:femaleStaticModels.get(femaleBodyModelId);
 body?.scene?.updateWorldMatrix(true,true);
 const bounds=body?.scene?new THREE.Box3().setFromObject(body.scene):new THREE.Box3();
 if(bounds.isEmpty())return new THREE.Vector3(0,.875,.105);
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 return new THREE.Vector3(center.x,bounds.min.y+size.y*.53,bounds.max.z+.006);
}
function syncPlacementControls(){
 const root=getPlacementRoot(),base=getPlacementBase(root),offset=root.position.clone().sub(base);
 for(const input of placementInputs){
  const type=input.dataset.placement,axis=input.dataset.axis;
  if(type==="position"){input.value=String(THREE.MathUtils.clamp(offset[axis],Number(input.min),Number(input.max)));$("#"+input.id+"-value").textContent=offset[axis].toFixed(3);}
  if(type==="rotation"){const degrees=THREE.MathUtils.radToDeg(root.rotation[axis]);input.value=String(Math.round(degrees));$("#"+input.id+"-value").textContent=Math.round(degrees)+"°";}
  if(type==="scale"){input.value=String(THREE.MathUtils.clamp(root.scale.x,Number(input.min),Number(input.max)));$("#apparel-scale-value").textContent=root.scale.x.toFixed(2)+"×";}
 }
}
function applySavedPlacement(){
 const root=getPlacementRoot(),base=getPlacementBase(root),preset=getPlacementPreset(root);
 root.position.copy(base);root.rotation.set(0,0,0);root.scale.setScalar(1);
 let saved=null;try{saved=JSON.parse(localStorage.getItem(placementKey(preset))||"null");}catch(_){}
 if(saved&&saved.version===1){
  if(root===externalAnatomyRoot)externalAnatomyAttached=true;
  const p=saved.position||{},r=saved.rotation||{};
  root.position.set(base.x+(Number(p.x)||0),base.y+(Number(p.y)||0),base.z+(Number(p.z)||0));
  root.rotation.set(THREE.MathUtils.degToRad(Number(r.x)||0),THREE.MathUtils.degToRad(Number(r.y)||0),THREE.MathUtils.degToRad(Number(r.z)||0));
  root.scale.setScalar(THREE.MathUtils.clamp(Number(saved.scale)||1,.6,1.6));
  placementChanged("Saved placement restored for "+preset+".");
 }else placementChanged("Default placement. Changes are not saved until you press Save.");
 root.updateMatrixWorld(true);syncPlacementControls();
}
function updatePlacementMode(){
 const mode=placementMode?.value||"move";
 for(const input of placementInputs)input.disabled=input.dataset.placement!==mode;
 if(canvas)canvas.style.cursor=mode==="move"?"grab":"default";
}
function setLegacyAnatomyVisible(visible){
 legacyAnatomyRoot.visible=!!visible;
 if(visible)legacyAnatomyRoot.traverse(object=>{if(object.userData?.legacyAnatomyPart)object.visible=true;});
}
function clearLegacyAnatomy(){
 // Keep the recovered source mesh cached; changing presets only hides it.
 setLegacyAnatomyVisible(false);
}
function selectExternalAnatomy(){
 let preset=externalAnatomySelect.value;
 if(preset!=="none"&&preset!=="legacy-1"){externalAnatomySelect.value="none";preset="none";}
 const option=externalAnatomySelect.selectedOptions[0];
 if(preset==="none"){
  legacyAnatomyRoot.visible=false;externalAnatomyRoot.visible=false;externalAnatomyAttached=false;
  const selected=attachedPartSelection;
  if(selected&&(selected===legacyAnatomyRoot||legacyAnatomyRoot.getObjectById(selected.id)===selected||selected===externalAnatomyRoot||externalAnatomyRoot.getObjectById(selected.id)===selected))setAttachedPartSelection(null);
  attachedPartMeshes.male=attachedPartMeshes.male.filter(item=>item!==legacyAnatomyRoot&&item!==externalAnatomyRoot&&legacyAnatomyRoot.getObjectById(item.id)!==item&&externalAnatomyRoot.getObjectById(item.id)!==item);
  syncLegacyPelvicSurfaceVisibility();
  if(window.__optimumAppearance?.state?.()?.male?.genitalia!=="none")window.__optimumAppearance?.set?.("male","genitalia","none");
  externalAnatomyStatus.textContent="Neutral anatomy selected. No optional component is attached.";
  return;
 }
 if(preset==="legacy-1"){
  // Choosing Legacy 1 in the selector is an explicit restore action, even if
  // the separate Parts & Apparel remove control hid it earlier.
  partsLegacyRemoved=false;
  const legacyReady=legacyAnatomyRoot.children.length>0;
  setLegacyAnatomyVisible(legacyReady&&(activeSection==="parts"||(activeSection==="male"&&activeLayer==="skin")));
  externalAnatomyRoot.visible=false;externalAnatomyAttached=legacyReady;
  if(legacyReady&&activeSection==="male"&&activeLayer==="skin"){
   syncLegacyAttachmentParent();
   attachedPartMeshes.male=attachedPartMeshes.male.filter(item=>item!==legacyAnatomyRoot);
   attachedPartMeshes.male.push(legacyAnatomyRoot);
   setAttachedPartSelection(legacyAnatomyRoot);
  }else{
   attachedPartMeshes.male=attachedPartMeshes.male.filter(item=>item!==legacyAnatomyRoot);
   if(attachedPartSelection===legacyAnatomyRoot)setAttachedPartSelection(null);
  }
  syncLegacyPelvicSurfaceVisibility();
  if(window.__optimumAppearance?.state?.()?.male?.genitalia!=="legacy-1")window.__optimumAppearance?.set?.("male","genitalia","legacy-1");
  externalAnatomyStatus.textContent=legacyReady
   ?option.textContent+" selected. The complete Legacy 1 assembly is selected in blue. Drag anywhere on it to move it with the pelvis mount, or use Rotate Object."
   :"The original Average Size source mesh is still loading. Wait for the male model to finish, then select Legacy 1 again.";
  return;
 }
 clearLegacyAnatomy();
 buildExternalAnatomy(THREE,externalAnatomyRoot,preset);
 externalAnatomyRoot.scale.setScalar(1);
 externalAnatomyAttached=true;externalAnatomyRoot.visible=activeSection==="parts"||activeSection==="male";
 externalAnatomyStatus.textContent=option.textContent+(preset.startsWith("original-")?" selected. This is one of the six legacy Original Naked Skin silhouettes.":" selected. The complete assembly is mounted at the male pelvis and can be exchanged using this selector.");
 applySavedPlacement();
 if(window.__optimumAppearance?.state?.()?.male?.genitalia!==preset)window.__optimumAppearance?.set?.("male","genitalia",preset);
}
externalAnatomySelect.addEventListener("change",selectExternalAnatomy);
placementInputs.forEach(input=>input.addEventListener("input",()=>{
 const type=input.dataset.placement,axis=input.dataset.axis,value=Number(input.value),root=getPlacementRoot(),base=getPlacementBase(root);
 if(root===externalAnatomyRoot)externalAnatomyAttached=true;
 if(type==="position")root.position[axis]=base[axis]+value;
 if(type==="rotation"){if(root===externalAnatomyRoot)externalAnatomyRoot.rotation[axis]=THREE.MathUtils.degToRad(value);else root.rotation[axis]=THREE.MathUtils.degToRad(value);}
 if(type==="scale"){if(root===externalAnatomyRoot)externalAnatomyRoot.scale.setScalar(value);else root.scale.setScalar(value);}
 root.updateMatrixWorld(true);syncPlacementControls();placementChanged();
}));
placementMode?.addEventListener("change",updatePlacementMode);
placementSave?.addEventListener("click",()=>{
 const root=getPlacementRoot(),base=getPlacementBase(root),preset=getPlacementPreset(root);
 if(root===externalAnatomyRoot)externalAnatomyAttached=true;root.visible=true;
 const p=root.position.clone().sub(base),r=root.rotation;
 const payload={version:1,preset,position:{x:p.x,y:p.y,z:p.z},rotation:{x:THREE.MathUtils.radToDeg(r.x),y:THREE.MathUtils.radToDeg(r.y),z:THREE.MathUtils.radToDeg(r.z)},scale:root.scale.x,savedAt:new Date().toISOString()};
 try{localStorage.setItem(placementKey(preset),JSON.stringify(payload));placementChanged("Saved on this device for "+preset+".");}
 catch(error){placementChanged("Could not save placement in this browser: "+(error?.message||String(error)));}
});
placementReset?.addEventListener("click",()=>{
 const root=getPlacementRoot(),base=getPlacementBase(root);root.position.copy(base);root.rotation.set(0,0,0);root.scale.setScalar(1);
 root.updateMatrixWorld(true);syncPlacementControls();placementChanged("Reset to the original placement. Press Save if you want this reset to replace your saved placement.");
});
const apparelDragRaycaster=new THREE.Raycaster(),apparelPointer=new THREE.Vector2(),apparelDragNormal=new THREE.Vector3(),apparelDragPoint=new THREE.Vector3();
let apparelDrag=null;
function setApparelPointer(event){
 const rect=canvas.getBoundingClientRect();
 apparelPointer.set(((event.clientX-rect.left)/rect.width)*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
}
function beginApparelDrag(event){
 const femaleMode=activeSection==="female";
 if((activeSection!=="parts"&&activeSection!=="male"&&!femaleMode)||(activeSection==="parts"&&partsTool!=="move")||(activeSection==="male"&&!externalAnatomyAttached))return;
 if(activeSection!=="parts"&&(placementMode?.value||"move")!=="move")return;
 const targetRoot=femaleMode?femalePartsRoot:activeSection==="parts"&&partsTargetSelect?.value==="legacy-1"?legacyAnatomyRoot:activeSection==="parts"&&(partsTargetSelect?.value||"").startsWith("stl-")?partsSTLRoot:externalAnatomyRoot;
 if(!targetRoot.visible)return;
 setApparelPointer(event);apparelDragRaycaster.setFromCamera(apparelPointer,camera);
 const hits=apparelDragRaycaster.intersectObject(targetRoot,true);
 if(!hits.length)return;
 event.preventDefault();event.stopImmediatePropagation();if(targetRoot===externalAnatomyRoot)externalAnatomyAttached=true;
 scene.updateMatrixWorld(true);camera.getWorldDirection(apparelDragNormal);
 const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(apparelDragNormal,hits[0].point);
 const parent=targetRoot.parent||maleRoot;parent.updateMatrixWorld(true);
 const parentStart=parent.worldToLocal(hits[0].point.clone());
 apparelDrag={pointerId:event.pointerId,plane,parent,parentStart,startPosition:targetRoot.position.clone(),targetRoot};
 controls.enabled=false;canvas.dataset.apparelDragging="true";
 try{canvas.setPointerCapture(event.pointerId);}catch(_){}
}
function moveApparelDrag(event){
 if(!apparelDrag||event.pointerId!==apparelDrag.pointerId)return;
 event.preventDefault();event.stopImmediatePropagation();
 setApparelPointer(event);apparelDragRaycaster.setFromCamera(apparelPointer,camera);
 const point=apparelDragRaycaster.ray.intersectPlane(apparelDrag.plane,apparelDragPoint);
 if(!point)return;
 scene.updateMatrixWorld(true);
 const local=apparelDrag.parent.worldToLocal(point.clone());
 apparelDrag.targetRoot.position.copy(apparelDrag.startPosition).add(local.sub(apparelDrag.parentStart));
 apparelDrag.targetRoot.updateMatrixWorld(true);if(apparelDrag.targetRoot===externalAnatomyRoot||apparelDrag.targetRoot===femalePartsRoot)syncPlacementControls();else refreshPartsEditor();placementChanged();
}
function endApparelDrag(event){
 if(!apparelDrag||event.pointerId!==apparelDrag.pointerId)return;
 event.preventDefault();event.stopImmediatePropagation();
 apparelDrag=null;controls.enabled=true;delete canvas.dataset.apparelDragging;
 placementChanged("Position adjusted. Press Save to keep this placement on this device.");
}
canvas.addEventListener("pointerdown",beginApparelDrag,true);
canvas.addEventListener("pointermove",moveApparelDrag,true);
canvas.addEventListener("pointerup",endApparelDrag,true);
canvas.addEventListener("pointercancel",endApparelDrag,true);
applySavedPlacement();updatePlacementMode();
$("#external-anatomy-remove")?.addEventListener("click",()=>{partsLegacyRemoved=true;externalAnatomyAttached=false;externalAnatomyRoot.visible=false;legacyAnatomyRoot.visible=false;syncLegacyPelvicSurfaceVisibility();externalAnatomyStatus.textContent="Legacy 1 hidden from the preview. Choose Restore Legacy 1 to put it back.";});
$("#external-anatomy-restore")?.addEventListener("click",()=>{partsLegacyRemoved=false;selectExternalAnatomy();applyPartsVisibility();syncLegacyPelvicSurfaceVisibility();externalAnatomyStatus.textContent="Legacy 1 · Average Size restored.";});
function setJointAxis(pivot,axis,value){if(pivot?.userData?.optimumNativeRig)setPosingBodyJoint(THREE,pivot,axis,value);else if(pivot?.rotation)pivot.rotation[axis]=value;}
function resetJoint(pivot){if(pivot?.userData?.optimumNativeRig)resetPosingBodyJoint(pivot);else pivot?.rotation?.set(0,0,0);}
function applyJoint(){const key=jointSelect.value,list=joints[key]||[],body=activeSection==="female"?femalePosingBody:malePosingBody,bodyList=body?.joints?.[key]||[],axis=axisSelect.value,value=Number(slider.value)*Math.PI/180;[...list,...bodyList].forEach(p=>setJointAxis(p,axis,value));if(activeSection==="male"&&maleStaticModels.get(maleBodyModelId)?.poseRig)setAlternateMaleJoint(key,axis,value);if(activeSection==="female")femaleSkinLayer?.updatePose?.();angleValue.textContent=slider.value+"°";}
function resetSection(section=activeSection){
 const targetPivots=section==="male"?malePivots:section==="female"?femalePivots:null;
 if(!targetPivots)return;
 for(const pivot of targetPivots.all)resetJoint(pivot);
 const body=section==="female"?femalePosingBody:malePosingBody;for(const bone of body?.all||[])resetPosingBodyJoint(bone);if(section==="male")resetAlternateMalePose();
 if(section===activeSection){slider.value=0;angleValue.textContent="0°";}
 const root=section==="male"?maleRoot:femaleRoot;root.updateMatrixWorld(true);
}
function reset(){resetSection(activeSection);if(activeSection==="male"||activeSection==="female")applyJoint();}
function pose(name,section=activeSection){
 if(section!=="male"&&section!=="female")return;
 const ready=section==="male"?maleReady:femaleReady;
 const targetJoints=section==="male"?maleJoints:femaleJoints;
 const root=section==="male"?maleRoot:femaleRoot;
 if(!ready){pendingPose={section,name};setStatus("Pose queued · loading skeleton");return;}
 if(pendingPose?.section===section)pendingPose=null;
 resetSection(section);
 const body=section==="female"?femalePosingBody:malePosingBody;
 const set=(key,axis,value,mirror=false,nativeValue=value)=>{const list=targetJoints[key]||[],native=body?.joints?.[key]||[];list.forEach((pivot,i)=>setJointAxis(pivot,axis,value*(mirror?(i%2===0?-1:1):1)));native.forEach((pivot,i)=>setJointAxis(pivot,axis,nativeValue*(mirror?(i%2===0?-1:1):1)));};
 if(name==="aPose")set("shoulders","z",-.74,true,0);
 if(name==="tpose")set("shoulders","z",-1.48,true,-.52);
 if(name==="xpose"){set("shoulders","z",-2.25,true,-1.57);set("hips","z",-.78,true,.78);}
 if(name==="armsForward"){set("shoulders","x",-.85);set("elbows","x",-.1);}
 if(name==="squat"){set("hips","x",-.48);set("knees","x",1.02);set("ankles","x",-.32);set("shoulders","x",-.2);}
 if(section==="male"&&maleStaticModels.get(maleBodyModelId)?.poseRig)applyAlternateMalePose(name);activePoses[section]=name;root.updateMatrixWorld(true);if(section==="female")femaleSkinLayer?.updatePose?.();
 window.__optimum3DPoseState={section,name,appliedAt:performance.now(),angles:Object.fromEntries(Object.entries(targetJoints).map(([key,list])=>[key,list.map(p=>({x:p.rotation.x,y:p.rotation.y,z:p.rotation.z}))]))};
 if(section===activeSection){slider.value=0;angleValue.textContent="0°";document.querySelectorAll("button[data-pose]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.pose===name)));}
 setStatus(name==="xpose"?"X-pose applied to "+section+" skeleton":name==="tpose"?"T-pose applied to "+section+" skeleton":name==="neutral"?"Neutral pose applied":name+" pose applied");
}
jointSelect.addEventListener("change",()=>{slider.value=0;applyJoint()});axisSelect.addEventListener("change",()=>{slider.value=0;applyJoint()});slider.addEventListener("input",applyJoint);
document.querySelectorAll("button[data-pose]").forEach(button=>{button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();const section=activeSection;if(section!=="male"&&section!=="female")return;pose(button.dataset.pose,section);});});
$("#reset-pose").addEventListener("click",reset);

const partsTargetSelect=$("#parts-target"),partsToolSelect=$("#parts-tool"),partsComponentSelect=$("#parts-component");
const partsMainModelLabel=$("#parts-main-model-label"),partsMainModelSelect=$("#parts-main-model");
function syncPartsMainModelSelector(){
 const target=partsTargetSelect?.value||"none",male=target==="male-body",female=target==="female-body",bodyTarget=activeSection==="parts"&&(male||female);
 if(partsMainModelLabel)partsMainModelLabel.hidden=!bodyTarget;
 if(partsMainModelSelect)partsMainModelSelect.hidden=!bodyTarget;
 if(!bodyTarget||!partsMainModelSelect)return;
 const source=document.getElementById(male?"male-body-model":"female-body-model"),selected=male?maleBodyModelId:femaleBodyModelId;
 partsMainModelSelect.innerHTML="";
 for(const option of source?.options||[]){const copy=document.createElement("option");copy.value=option.value;copy.textContent=option.textContent;partsMainModelSelect.append(copy);}
 partsMainModelSelect.value=selected;
}
partsMainModelSelect?.addEventListener("change",async()=>{
 const target=partsTargetSelect?.value||"none",id=partsMainModelSelect.value;
 if(target==="male-body")await setMaleBodyModel(id);
 else if(target==="female-body")await setFemaleBodyModel(id);
 if(activeSection==="parts"){applyPartsVisibility();refreshPartsEditor();syncPartsEmptyState();}
});
const maleSTLPartCatalog=[
 {id:"stl-male-148876",file:"We_Are_Beautiful_–_148876-PLRN-1_–_surface.stl",label:"148876 · PLRN surface"},
 {id:"stl-male-200102-solid",file:"We_Are_Beautiful_–_200102-PLNN-1_–_solid.stl",label:"200102 · PLNN solid"},
 {id:"stl-male-200102-surface",file:"We_Are_Beautiful_–_200102-PSNX-1_–_surface.stl",label:"200102 · PSNX surface"},
 {id:"stl-male-506910-surface",file:"We_Are_Beautiful_–_506910-PLNN-1_–_surface.stl",label:"506910 · PLNN surface"},
 {id:"stl-male-507391-surface",file:"We_Are_Beautiful_–_507391-PLRN-1_–_surface.stl",label:"507391 · PLRN surface"},
 {id:"stl-male-616723-surface",file:"We_Are_Beautiful_–_616723-PSNN-1_–_surface.stl",label:"616723 · PSNN surface"},
 {id:"stl-male-689147-solid",file:"We_Are_Beautiful_–_689147-PLNN-1_–_solid.stl",label:"689147 · PLNN solid"},
 {id:"stl-male-700018-solid",file:"We_Are_Beautiful_–_700018-PLNN-1_–_solid.stl",label:"700018 · PLNN solid"},
 {id:"stl-male-700018-surface",file:"We_Are_Beautiful_–_700018-PLNN-1_–_surface.stl",label:"700018 · PLNN surface"},
 {id:"stl-male-700018-plrn-solid",file:"We_Are_Beautiful_–_700018-PLRN-1_–_solid.stl",label:"700018 · PLRN solid"},
 {id:"stl-male-eldkatten-phallus",file:"EldkattenPhallus_k.stl",label:"Eldkatten Phallus · STL",folder:"../../"},
 {id:"stl-male-127818-surface",file:"We_Are_Beautiful_–_127818-PSRX-1_–_surface.stl",label:"127818 · PSRX surface",folder:"../../"},
 {id:"stl-male-842635-solid",file:"We_Are_Beautiful_–_842635-PSNN-1_–_solid.stl",label:"842635 · PSNN solid",folder:"../../"}
];
const femaleSTLPartCatalog=[
 {id:"stl-female-191644-vunn",file:"We_Are_Beautiful_–_191644-VUNN-1_–_solid.stl",label:"191644 · VUNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-224629-vlan",file:"We_Are_Beautiful_–_224629-VLAN-1_–_surface.stl",label:"224629 · VLAN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-238112-vlnn",file:"We_Are_Beautiful_–_238112-VLNN-1_–_surface.stl",label:"238112 · VLNN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-289574-vlan",file:"We_Are_Beautiful_–_289574-VLAN-1_–_surface.stl",label:"289574 · VLAN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-320912-vlnn-solid",file:"We_Are_Beautiful_–_320912-VLNN-1_–_solid.stl",label:"320912 · VLNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-426060-vlnp",file:"We_Are_Beautiful_–_426060-VLNP-1_–_surface.stl",label:"426060 · VLNP surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-591522-vlan",file:"We_Are_Beautiful_–_591522-VLAN-1_–_surface.stl",label:"591522 · VLAN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-560271-vlnn-solid",file:"We_Are_Beautiful_–_560271-VLNN-1_–_solid.stl",label:"560271 · VLNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-482357-vlnn-solid",file:"We_Are_Beautiful_–_482357-VLNN-1_–_solid.stl",label:"482357 · VLNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-482357-vsnn",file:"We_Are_Beautiful_–_482357-VSNN-1_–_surface.stl",label:"482357 · VSNN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-489561-vlrn",file:"We_Are_Beautiful_–_489561-VLRN-1_–_surface.stl",label:"489561 · VLRN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-681382-vlap",file:"We_Are_Beautiful_–_681382-VLAP-1_–_surface.stl",label:"681382 · VLAP surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-755536-vlnn-solid",file:"We_Are_Beautiful_–_755536-VLNN-1_–_solid.stl",label:"755536 · VLNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-757038-vsnn-solid",file:"We_Are_Beautiful_–_757038-VSNN-1_–_solid.stl",label:"757038 · VSNN solid",sex:"female",folder:"female-parts"},
 {id:"stl-female-755536-vlnn-surface",file:"We_Are_Beautiful_–_755536-VLNN-1_–_surface.stl",label:"755536 · VLNN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-746625-vlnp",file:"We_Are_Beautiful_–_746625-VLNP-1_–_surface.stl",label:"746625 · VLNP surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-746625-vlnx",file:"We_Are_Beautiful_–_746625-VLNX-1_–_surface.stl",label:"746625 · VLNX surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-746625-vlrn",file:"We_Are_Beautiful_–_746625-VLRN-1_–_surface.stl",label:"746625 · VLRN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-883440-vlan",file:"We_Are_Beautiful_–_883440-VLAN-1_–_surface.stl",label:"883440 · VLAN surface",sex:"female",folder:"female-parts"},
 {id:"stl-female-883440-vlsn",file:"We_Are_Beautiful_–_883440-VLSN-1_–_surface.stl",label:"883440 · VLSN surface",sex:"female",folder:"female-parts"}
];
const stlPartOptionsGroup=document.createElement("optgroup");
stlPartOptionsGroup.label="Male + Female STL parts · shared catalogue";
maleSTLPartCatalog.forEach(item=>{
 const option=document.createElement("option");option.value=item.id;option.textContent="Male · "+item.label;stlPartOptionsGroup.append(option);
});
const femaleGenitaliaSelect=document.querySelector('[data-appearance-kind="genitalia"][data-appearance-sex="female"]');
femaleSTLPartCatalog.forEach(item=>{
 const option=document.createElement("option");option.value=item.id;option.textContent="Female · "+item.label;stlPartOptionsGroup.append(option);
 const appearanceOption=document.createElement("option");appearanceOption.value=item.id;appearanceOption.textContent=item.label;femaleGenitaliaSelect?.append(appearanceOption);
});
partsTargetSelect?.append(stlPartOptionsGroup);
refreshViewerPartSelectors(activeSection==="female"?"female":"male");
let partsSTLLoadSequence=0,femaleAnatomyLoadSequence=0;
function disposeSTLMesh(mesh){
 if(!mesh)return;
 mesh.geometry?.dispose?.();
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];materials.forEach(material=>material?.dispose?.());
}
async function loadSTLIntoPartsWorkspace(item){
 if(!item)throw new Error("The selected STL part is not in the conversion catalogue.");
 const loadSection=activeSection,workspaceLoad=loadSection==="parts",sequence=workspaceLoad?++partsSTLLoadSequence:++femaleAnatomyLoadSequence,partRoot=workspaceLoad?partsSTLRoot:loadSection==="female"?femalePartsRoot:loadSection==="male"?maleSTLRoot:(item.sex==="female"?femalePartsRoot:maleSTLRoot);
 const otherRoot=partRoot===femalePartsRoot?maleSTLRoot:partRoot===maleSTLRoot?femalePartsRoot:null;
 // Do not leave the previous model-tab STL looking like the newly selected item
 // while its replacement is downloading. The Parts workspace has no model-tab root.
 if(otherRoot)otherRoot.visible=false;partRoot.visible=false;
 partRoot.traverse(object=>{if(object.geometry)object.geometry.dispose();const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>material?.dispose?.());});
 partRoot.clear();if(partRoot===femalePartsRoot)partRoot.userData.skinBound=false;
 const folder=item.folder||"male-parts";
 const url=new URL("./"+folder+"/"+encodeURIComponent(item.file),import.meta.url).href;
 const mesh=await loadSTLPart(THREE,url,item.label);
 if(workspaceLoad?(sequence!==partsSTLLoadSequence||activeSection!=="parts"||partsTargetSelect?.value!==item.id):(sequence!==femaleAnatomyLoadSequence||activeSection!==loadSection)){
  disposeSTLMesh(mesh);return null;
 }
 mesh.userData.stlCatalogId=item.id;mesh.userData.stlSex=item.sex||"male";mesh.userData.stlFolder=folder;mesh.visible=true;
 partRoot.add(mesh);partRoot.visible=true;partRoot.position.set(0,0,0);partRoot.rotation.set(0,0,0);partRoot.scale.setScalar(1);partRoot.updateWorldMatrix(true,true);
 if(partRoot===maleSTLRoot)maleSTLRoot.userData.selectedSTLId=item.id;
 if(partRoot===femalePartsRoot)femalePartsRoot.userData.selectedSTLId=item.id;
 if(partRoot===externalAnatomyRoot)externalAnatomyAttached=false;
 return mesh;
}
let pendingFemaleAnatomy=null,femaleSTLBindingError=null;
function bindFemaleSTLPartToSkin(mesh){
 const sources=(femalePosingBody?.visibleMeshes||[]).filter(source=>source?.isSkinnedMesh&&source.skeleton&&source.geometry?.getAttribute("skinIndex")&&source.geometry?.getAttribute("skinWeight")&&source.geometry?.getAttribute("position"));
 const source=sources.sort((a,b)=>b.geometry.getAttribute("position").count-a.geometry.getAttribute("position").count)[0];
 if(!source)throw new Error("The active Female skin does not expose a usable articulated mesh.");
 scene.updateMatrixWorld(true);source.updateWorldMatrix(true,false);mesh.updateWorldMatrix(true,false);
 const sourcePosition=source.geometry.getAttribute("position"),sourceIndices=source.geometry.getAttribute("skinIndex"),sourceWeights=source.geometry.getAttribute("skinWeight"),targetPosition=mesh.geometry.getAttribute("position");
 if(!targetPosition?.count)throw new Error("The female STL has no usable vertex positions.");
 const transfer=createSkinWeightTransferIndex({sourcePositions:sourcePosition.array,sourceIndices:sourceIndices.array,sourceWeights:sourceWeights.array});
 const sourceInverse=source.matrixWorld.clone().invert(),targetPositions=new Float32Array(targetPosition.count*3);
 for(let i=0;i<targetPosition.count;i++){
  const point=new THREE.Vector3().fromBufferAttribute(targetPosition,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(sourceInverse);
  targetPositions[i*3]=point.x;targetPositions[i*3+1]=point.y;targetPositions[i*3+2]=point.z;
 }
 const weights=transfer(targetPositions);
 if(!Number.isFinite(weights.maxDistance)||weights.maxDistance>.25)throw new Error("The female STL is too far from the skin surface to transfer reliable joint weights ("+weights.maxDistance.toFixed(3)+" m).");
 const geometry=mesh.geometry.clone();
 geometry.setAttribute("position",new THREE.BufferAttribute(targetPositions,3));
 geometry.setAttribute("skinIndex",new THREE.BufferAttribute(weights.skinIndex,4));
 geometry.setAttribute("skinWeight",new THREE.BufferAttribute(weights.skinWeight,4));
 geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const material=femalePosingBody.skinMaterial.clone();
 const skinned=new THREE.SkinnedMesh(geometry,material);
 skinned.name=mesh.name+" · female skin-bound";
 source.matrixWorld.decompose(skinned.position,skinned.quaternion,skinned.scale);
 skinned.bind(source.skeleton,source.bindMatrix.clone());
 skinned.castShadow=true;skinned.receiveShadow=true;skinned.frustumCulled=false;
 skinned.userData={...mesh.userData,skinBound:true,skinRig:"female-approved-skeleton",skinBoneCount:source.skeleton.bones.length,skinTransfer:{sourceVertexCount:weights.sourceVertexCount,targetVertexCount:weights.targetVertexCount,maxDistance:weights.maxDistance,averageDistance:weights.averageDistance}};
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 mesh.removeFromParent();mesh.geometry.dispose();materials.forEach(value=>value?.dispose?.());
 femalePartsRoot.clear();femalePartsRoot.position.set(0,0,0);femalePartsRoot.rotation.set(0,0,0);femalePartsRoot.scale.setScalar(1);
 femalePartsRoot.add(skinned);femalePartsRoot.userData.skinBound=true;femalePartsRoot.userData.skinTransfer=skinned.userData.skinTransfer;
 femalePartsRoot.updateMatrixWorld(true);
 return skinned;
}
async function selectFemaleAnatomy(value=window.__optimumAppearance?.state?.()?.female?.genitalia||"none"){
 // Female appearance controls must never cancel or replace a Parts & Apparel STL load.
 if(activeSection==="parts")return;
 if(value==="none"){femaleAnatomyLoadSequence++;pendingFemaleAnatomy=null;femalePartsRoot.userData.selectedSTLId=null;femalePartsRoot.visible=false;return;}
 if(!femaleReady||!femalePosingBody){pendingFemaleAnatomy=value;setStatus("Female skin is still loading · selected component will attach when ready");return;}
 pendingFemaleAnatomy=null;femaleSTLBindingError=null;
 const item=femaleSTLPartCatalog.find(entry=>entry.id===value);
 if(!item){femalePartsRoot.visible=false;setStatus("Choose one of the 20 female STL components",true);return;}
 try{
  femalePartsRoot.visible=false;const mesh=await loadSTLIntoPartsWorkspace(item);if(!mesh)return;
  femalePartsRoot.userData.selectedSTLId=item.id;
  const body=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody:femaleStaticModels.get(femaleBodyModelId);
  body?.scene?.updateWorldMatrix(true,true);
  const bounds=body?.scene?new THREE.Box3().setFromObject(body.scene):new THREE.Box3();
  const base=!bounds.isEmpty()?new THREE.Vector3(bounds.getCenter(new THREE.Vector3()).x,bounds.min.y+bounds.getSize(new THREE.Vector3()).y*.53,bounds.max.z+.006):new THREE.Vector3(0,.875,.105);
  femalePartsRoot.position.copy(base);femalePartsRoot.updateMatrixWorld(true);
  let skinBound=false,bindingErrorText="";
  try{bindFemaleSTLPartToSkin(mesh);skinBound=true;}
  catch(bindingError){femaleSTLBindingError=bindingError?.stack||bindingError?.message||String(bindingError);femalePartsRoot.userData.skinBound=false;femalePartsRoot.position.copy(base);bindingErrorText=bindingError?.message||String(bindingError);}
  femalePartsRoot.visible=(activeSection==="female"&&activeLayer==="skin")||(activeSection==="parts"&&partsTargetSelect?.value===item.id);
  femalePartsRoot.updateMatrixWorld(true);applySavedPlacement();
  setStatus(skinBound?item.label+" · bound to Female skin weights and articulation":item.label+" · movable only; skin binding failed: "+bindingErrorText);
 }catch(error){femalePartsRoot.visible=false;setStatus("Female STL could not be loaded: "+(error?.message||String(error)),true);}
}

const partsStatus=$("#parts-editor-status"),partsBrush=$("#parts-brush"),partsOverallScale=$("#parts-overall-scale");
const partsSaveName=$("#control-save-name"),partsSavedSelect=$("#parts-saved-list");
const partsCombineSelect=$("#parts-combine-component"),partsCreatedSelect=$("#parts-created-parts"),partsNewPartName=$("#control-save-name"),partsNewPartCategory=$("#control-save-category"),partsWeldButton=$("#parts-weld-assembly");
const partsCreatedKey="optimum-3d-editor-created-parts-v1";
let combinedPartGroups=[];
const partsJointSelect=$("#parts-joint"),partsJointAxis=$("#parts-joint-axis"),partsJointAngle=$("#parts-joint-angle");
const partsViewToolbar=$("#parts-view-toolbar"),partsRemoveMainButton=$("#parts-remove-main"),partsSkeletonButton=$("#parts-skeleton-toggle");
const partsTransformInputs=[...document.querySelectorAll("[data-part-transform]")];
const modelTransformInputs=[...document.querySelectorAll("[data-model-transform]")];
const modelEditComponent=$("#model-edit-component");
const partsSavesKey="optimum-3d-editor-named-parts-v2";
function partsMessage(message){if(partsStatus)partsStatus.textContent=message;const centreStatus=$("#control-centre-status");if(centreStatus)centreStatus.textContent=message;}
function isMainBodyPartsTarget(){return partsTargetSelect?.value==="male-body"||partsTargetSelect?.value==="female-body";}
function getPartsRoot(){
 if(!partsTargetSelect||partsTargetSelect.value==="none")return null;
 if(partsTargetSelect.value==="assembly")return partsAssemblyRoot;
 if(partsTargetSelect.value==="legacy-1")return legacyAnatomyRoot;
 if(partsTargetSelect.value==="male-body")return maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene||null:maleStaticModels.get(maleBodyModelId)?.scene||null;
 if(partsTargetSelect.value==="female-body"){
  return femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"?femalePosingBody?.scene||null:femaleStaticModels.get(femaleBodyModelId)?.scene||null;
 }
 if(partsTargetSelect.value.startsWith("stl-"))return partsSTLRoot;
 return externalAnatomyRoot;
}
function getPartsMeshes(root=getPartsRoot()){
 const meshes=[];root?.traverse(object=>{if(object.isMesh&&object.visible&&object.geometry?.attributes?.position&&!object.userData?.modelEditSourceHidden&&!object.userData?.overlaySourceHidden)meshes.push(object);});
 // Include bone-parented saved/welded groups that sit beside the selected
 // Legacy 1 assembly or body root. They must remain attached to their bone,
 // but still participate in every Parts editor list and assembly operation.
 if(root&&root===getPartsRoot()){
  const target=partsTargetSelect?.value||"none";
  const activeModelId=target==="female-body"?femaleBodyModelId:target==="male-body"||target==="legacy-1"?maleBodyModelId:"";
  for(const group of combinedPartGroups){
   if(group.userData?.anchorTarget!==target)continue;
   if(group.userData?.anchorModelId&&activeModelId&&group.userData.anchorModelId!==activeModelId)continue;
   group.traverse(object=>{if(object.isMesh&&object.visible&&object.geometry?.attributes?.position&&!object.userData?.modelEditSourceHidden&&!object.userData?.overlaySourceHidden)meshes.push(object);});
  }
 }
 return [...new Set(meshes)];
}
function makeIndependentEditableCopy(source){
 if(source.userData?.modelEditCopy)return source;
 const existing=modelEditCopies.get(source);if(existing)return existing;
 // SkinnedMesh.clone(false) preserves the source skeleton/bind matrices while
 // geometry and materials are copied below. The live source remains untouched.
 const copy=source.clone(false);
 copy.name=source.name;
 copy.geometry=source.geometry.clone();
 copy.geometry.computeBoundingBox();copy.geometry.computeBoundingSphere();
 copy.material=Array.isArray(source.material)?source.material.map(item=>item.clone()):source.material.clone();
 copy.userData={...source.userData,modelEditCopy:true,modelEditSourceHidden:false};
 copy.visible=true;
 source.userData.modelEditSourceHidden=true;
 modelEditCopies.set(source,copy);
 source.visible=false;
 source.parent?.add(copy);
 copy.updateMatrixWorld(true);
 return copy;
}
function getCurrentEditableMeshes(){
 if(activeSection==="parts"){
  const target=partsTargetSelect?.value||"none";
  const rootMeshes=getPartsMeshes();
  // Bone-attached groups can live beside (rather than inside) the Legacy 1
  // selectable assembly. Include those meshes in the Parts selector without
  // reparenting them, so their skeleton attachment and world placement remain.
  const activeModelId=target==="female-body"?femaleBodyModelId:target==="male-body"||target==="legacy-1"?maleBodyModelId:"";
  const anchoredMeshes=combinedPartGroups
   .filter(group=>group.userData?.anchorTarget===target&&(!group.userData?.anchorModelId||!activeModelId||group.userData.anchorModelId===activeModelId))
   .flatMap(group=>getPartsMeshes(group));
  const meshes=[...new Set([...rootMeshes,...anchoredMeshes])];
  return isMainBodyPartsTarget()
   ?meshes.map(mesh=>mesh.userData?.isWeldedPart?mesh:makeIndependentEditableCopy(mesh))
   :meshes;
 }
 const sources=activeSection==="female"&&femaleBodyModelId==="female-overlay-v1"
  ?(femaleOverlayVariant?.visibleMeshes()||[])
  :activeSection==="male"&&maleBodyModelId==="male-overlay-v1"
   ?(maleOverlayVariant?.visibleMeshes()||[])
   :activeSection==="female"&&femaleBodyModelId!=="base-female-v1"
    ?(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[])
    :activeSection==="male"&&maleBodyModelId!=="base-male-v1"
     ?(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[])
     :(activeSection==="female"?femalePosingBody:activeSection==="male"?malePosingBody:null)?.visibleMeshes||[];
 return sources.map(makeIndependentEditableCopy);
}
function getCurrentAppearanceSelectableRoots(){
 const roots=(activeSection==="female"?femaleAppearance:maleAppearance)?.roots;
 if(!roots)return [];
 return [roots.hair,roots.eyes].filter(group=>group?.visible&&group.children.some(child=>child.visible!==false))
  .concat(roots.clothing?.visible?(roots.clothing.children||[]).filter(group=>group.visible&&group.children.length):[]);
}
function resolveAppearanceSelectionTarget(object){
 const roots=(activeSection==="female"?femaleAppearance:maleAppearance)?.roots;
 if(!roots||!object)return null;
 for(const kind of ["hair","eyes"]){
  const root=roots[kind];if(!root?.visible)continue;
  for(let node=object;node;node=node.parent)if(node===root)return root;
 }
 const clothing=roots.clothing;
 if(clothing?.visible){
  for(let node=object;node&&node!==clothing;node=node.parent)if(node.parent===clothing)return node;
 }
 return null;
}
function resetIndependentEditableCopy(source){
 const copy=makeIndependentEditableCopy(source);
 if(copy.userData.partsBaseGeometry)copy.userData.partsBaseGeometry.dispose();
 copy.geometry.dispose();copy.geometry=source.geometry.clone();
 delete copy.userData.partsBaseGeometry;delete copy.userData.partsErasedFaces;delete copy.userData.partsHiddenFaces;delete copy.userData.partsCurrentFaceMap;delete copy.userData.modelCreatorBasePositions;delete copy.userData.modelCreatorComponentWidths;
 copy.position.copy(source.position);copy.rotation.copy(source.rotation);copy.scale.copy(source.scale);
 copy.visible=true;source.visible=false;
 if(copy.userData?.overlayVariant)syncOverlayEditableCopies(copy.userData.overlayKind==="female"?femaleOverlayVariant:maleOverlayVariant);
 copy.updateMatrixWorld(true);
 return copy;
}
function syncModelEditComponentOptions(){
 const select=$("#model-edit-component");if(!select)return;
 const meshes=getCurrentEditableMeshes(),current=meshes.indexOf(selectedPartMesh);select.innerHTML="";
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent=meshes.length?"Choose skin component…":"No editable skin loaded";select.append(placeholder);
 meshes.forEach((mesh,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=mesh.name||("Skin component "+(index+1));select.append(option);});
 select.disabled=!meshes.length;if(current>=0)select.value=String(current);
}
function ensurePartsBase(mesh){
 mesh.userData.partsHiddenFaces ||= new Set();
 if(!mesh.userData.partsBaseGeometry){
  mesh.userData.partsBaseGeometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
  mesh.userData.partsErasedFaces=new Set();
  mesh.userData.partsHiddenFaces=new Set();
  mesh.userData.partsCurrentFaceMap=Array.from({length:mesh.userData.partsBaseGeometry.getAttribute("position").count/3},(_,index)=>index);
 }
 const basePosition=mesh.userData.partsBaseGeometry?.getAttribute("position");
 if(basePosition&&!mesh.userData.partsBasePaintMask)mesh.userData.partsBasePaintMask=new Uint8Array(basePosition.count);
}
function rebuildPartsGeometry(mesh){
 ensurePartsBase(mesh);
 const base=mesh.userData.partsBaseGeometry,position=base.getAttribute("position"),erased=mesh.userData.partsErasedFaces;
 const indices=[],faceMap=[];
 for(let face=0;face<position.count/3;face++)if(!erased.has(face)&&!mesh.userData.partsHiddenFaces?.has(face)){indices.push(face*3,face*3+1,face*3+2);faceMap.push(face);}
 const geometry=base.clone();geometry.setIndex(indices);if(eraserSoftEdges)geometry.computeVertexNormals();else if(base.getAttribute("normal"))geometry.setAttribute("normal",base.getAttribute("normal").clone());geometry.computeBoundingBox();geometry.computeBoundingSphere();
 mesh.userData.partsCurrentFaceMap=faceMap;
 mesh.geometry.dispose();mesh.geometry=geometry;mesh.geometryNeedsUpdate=true;
 if(mesh.userData.partsBasePaintMask?.some(value=>value))mesh.userData.paintMask=new Uint8Array(mesh.userData.partsBasePaintMask);else delete mesh.userData.paintMask;
}
function populateCombineSelect(){
 if(!partsCombineSelect)return;
 const meshes=getPartsMeshes();partsCombineSelect.innerHTML="";
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose second piece…";partsCombineSelect.append(placeholder);
 meshes.forEach((mesh,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=mesh.name||("Component "+(index+1));partsCombineSelect.append(option);});
}
function duplicateSelectedPart(){
 const root=getPartsRoot();if(!root||!selectedPartMesh){partsMessage("Select a component to duplicate first.");return;}
 const source=selectedPartMesh;ensurePartsBase(source);
 const sourceIndex=getPartsMeshes(root).filter(mesh=>!mesh.userData.isIndependentDuplicate).indexOf(source)>=0?getPartsMeshes(root).filter(mesh=>!mesh.userData.isIndependentDuplicate).indexOf(source):Number(source.userData.partsSourceIndex??-1);
 const clone=source.clone(true);clone.name=(source.name||"Part")+" · Copy";
 clone.geometry=source.geometry.clone();
 clone.material=Array.isArray(source.material)?source.material.map(m=>m.clone()):source.material.clone();
 clone.position.copy(source.position);clone.rotation.copy(source.rotation);clone.scale.copy(source.scale);
 clone.position.x+=.08;
 clone.userData={...source.userData,partsBaseGeometry:source.userData.partsBaseGeometry.clone(),partsErasedFaces:new Set(source.userData.partsErasedFaces||[]),partsHiddenFaces:new Set(source.userData.partsHiddenFaces||[]),partsCurrentFaceMap:[...(source.userData.partsCurrentFaceMap||[])],isIndependentDuplicate:true,partsSourceIndex:sourceIndex,duplicateSourceName:source.name||"Part"};
 root.add(clone);rebuildPartsGeometry(clone);refreshPartsEditor();selectPartsMesh(clone);populateCombineSelect();
 partsMessage("Created an independent copy. Changes to this copy will not change the original.");
}
function connectSelectedParts(){
 const root=getPartsRoot(),first=selectedPartMesh,target=partsTargetSelect?.value||"none";
 const activeModelId=target==="female-body"?femaleBodyModelId:target==="male-body"||target==="legacy-1"?maleBodyModelId:"";
 // An empty select value converts to Number("") === 0. Require an explicit
 // second-piece choice so tapping Add cannot silently grab the first library mesh.
 if(!partsCombineSelect||partsCombineSelect.value===""){partsMessage("Choose the second piece from the list before adding it to the assembly.");return;}
 const second=getPartsMeshes()[Number(partsCombineSelect.value)];
 if(!root||!first||!second||first===second){partsMessage("Choose two different pieces to connect.");return;}
 const groupFor=mesh=>combinedPartGroups.find(group=>group.getObjectById(mesh.id)===mesh);
 let firstGroup=groupFor(first),secondGroup=groupFor(second),group=firstGroup||secondGroup;
 if(firstGroup&&firstGroup===secondGroup){partsMessage("That component is already in this assembly. Select another piece to add.");return;}
 if(!group){
  group=new THREE.Group();group.name="New combined part";group.userData={isCombinedPart:true,anchorTarget:target,anchorModelId:activeModelId};
  group.position.set(0,0,0);group.rotation.set(0,0,0);group.scale.set(1,1,1);root.add(group);
  combinedPartGroups.push(group);group.attach(first);group.attach(second);
 }else if(firstGroup&&secondGroup&&firstGroup!==secondGroup){
  // Both assembly roots are identity transforms, so moving the second group's
  // children into the first preserves each component's local transform.
  for(const child of [...secondGroup.children])group.attach(child);
  secondGroup.removeFromParent();combinedPartGroups=combinedPartGroups.filter(item=>item!==secondGroup);
 }else{
  const addition=firstGroup?second:first;
  group.attach(addition);
 }
 // Reused saved-part groups may have an empty anchorTarget. Stamp the active
 // target whenever pieces are assembled so Weld Mesh can reliably find them.
 group.userData.isCombinedPart=true;group.userData.anchorTarget=target;group.userData.anchorModelId=activeModelId;
 group.userData.meshUnionComplete=false;delete group.userData.weldedTriangleCount;delete group.userData.weldedSourceCount;
 selectedPartMesh=first;
 populateCombineSelect();
 partsMessage("Assembly preview updated with "+group.children.length+" components. Each piece remains independently adjustable; weld again before saving.");
}

function resolveCategoryAnchorBone(root,category,preferredBoneName=""){
 if(!root)return null;
 const meshes=getPartsMeshes(root),skeleton=root.userData?.skinSkeleton||root.userData?.maleSkinSkeleton||meshes.find(mesh=>mesh.isSkinnedMesh&&mesh.skeleton)?.skeleton;
 const bones=skeleton?.bones||[];
 if(!bones.length)return null;
 const normalized=bone=>String(bone?.name||"").toLowerCase().replace(/[^a-z0-9]+/g,"");
 const rules={genitalia:["pelvis","root","hips","hip"],breasts:["chest","spine"],hair:["head","neck"],eyes:["head","neck"],clothing:["pelvis","hips","hip","root","spine"],"body-parts":["pelvis","root","spine","hips"],other:["pelvis","root","spine","hips"]};
 if(preferredBoneName){const exact=bones.find(bone=>bone.name===preferredBoneName);if(exact)return exact;}
 for(const token of rules[category]||rules.other){const found=bones.find(bone=>normalized(bone).includes(token));if(found)return found;}
 return null;
}
async function weldSelectedAssembly(){
 const root=getPartsRoot();const target=partsTargetSelect?.value||"none",activeModelId=target==="female-body"?femaleBodyModelId:target==="male-body"||target==="legacy-1"?maleBodyModelId:"";
 // Recover assemblies from the active scene as well as the runtime registry.
 // The registry can become stale when a tab/selector refresh replaces the
 // selected mesh, but the assembly group itself may still be safely attached.
 const sceneGroups=[];
 if(root)root.traverse(object=>{
  if(!object.isGroup||!object.userData?.isCombinedPart)return;
  let visibleMeshes=0;object.traverse(child=>{if(child.isMesh&&child.visible&&child.geometry?.attributes?.position)visibleMeshes++;});
  if(visibleMeshes>=2)sceneGroups.push(object);
 });
 const knownGroups=[...new Set([...combinedPartGroups,...sceneGroups])].filter(item=>root&&root.getObjectById(item.id)===item);
 // Resolve by selected mesh first, without depending on stale target metadata.
 let group=knownGroups.find(item=>selectedPartMesh&&item.getObjectById(selectedPartMesh.id)===selectedPartMesh&&(!item.userData.anchorModelId||!activeModelId||item.userData.anchorModelId===activeModelId));
 // If selection was lost, recover only when exactly one matching assembly exists.
 if(!group&&root){
  const candidates=knownGroups.filter(item=>{
   if(item.userData?.anchorTarget!==target)return false;
   if(item.userData?.anchorModelId&&activeModelId&&item.userData.anchorModelId!==activeModelId)return false;
   return sceneGroups.includes(item)||combinedPartGroups.includes(item);
  });
  if(candidates.length===1){
   group=candidates[0];
   if(!combinedPartGroups.includes(group))combinedPartGroups.push(group);
   let recovered=null;group.traverse(object=>{if(!recovered&&object.isMesh&&object.visible&&object.geometry?.attributes?.position)recovered=object;});
   if(recovered)selectedPartMesh=recovered;
  }
 }
 if(group){if(!combinedPartGroups.includes(group))combinedPartGroups.push(group);group.userData.isCombinedPart=true;group.userData.anchorTarget=target;group.userData.anchorModelId=activeModelId;}
 if(!root){partsMessage("Choose a model before welding or attaching a part.");return;}
 if(!group){
  const source=selectedPartMesh;
  if(!source?.isMesh||root.getObjectById(source.id)!==source){partsMessage("Select a part in the model or add pieces to an assembly before welding.");return;}
  const category=partsNewPartCategory?.value||"";
  if(!category&&(isMainBodyPartsTarget()||partsTargetSelect.value==="legacy-1")){partsMessage("Choose the new part's category before welding so the correct skeleton bone can be selected.");return;}
  const anchorBone=resolveCategoryAnchorBone(root,category||"other");
  if((isMainBodyPartsTarget()||partsTargetSelect.value==="legacy-1")&&!anchorBone){partsMessage("The selected model's skeleton could not provide a safe attachment bone for "+(category||"this part")+". Nothing was changed.");return;}
  const mesh=makeIndependentEditableCopy(source),geometry=mesh.geometry;
  group=new THREE.Group();group.name="Welded single-part assembly";group.userData={isCombinedPart:true,meshUnionComplete:true,weldedTriangleCount:(geometry.index?.count||geometry.getAttribute("position")?.count||0)/3,weldedSourceCount:1};
  root.updateWorldMatrix(true,true);root.add(group);group.attach(mesh);
  mesh.userData={...mesh.userData,isWeldedPart:true,partsBaseGeometry:geometry.clone(),partsErasedFaces:new Set(),partsHiddenFaces:new Set(),partsCurrentFaceMap:Array.from({length:geometry.getAttribute("position").count/3},(_,index)=>index),isIndependentDuplicate:true,partsSourceIndex:-1};
  combinedPartGroups.push(group);
  if(anchorBone){anchorBone.updateWorldMatrix(true,false);anchorBone.attach(group);group.userData.anchorBoneName=anchorBone.name;group.userData.anchorCategory=category;group.userData.anchorTarget=partsTargetSelect.value;group.userData.anchorModelId=partsTargetSelect.value==="female-body"?femaleBodyModelId:maleBodyModelId;group.updateMatrixWorld(true);}
  selectedPartMesh=mesh;refreshPartsEditor();populateCombineSelect();
  partsMessage("Single part attached to "+(anchorBone?.name||"the model")+" at its placed position. The original source remains unchanged. Enter a name and save this new part.");
  return;
 }
 if(group.userData.meshUnionComplete){partsMessage("This assembly is already welded into one mesh.");return;}
 const category=partsNewPartCategory?.value||"";
 if(!category&&(isMainBodyPartsTarget()||partsTargetSelect.value==="legacy-1")){partsMessage("Choose the new part's category before welding so the correct skeleton bone can be selected.");return;}
 const anchorBone=resolveCategoryAnchorBone(root,category||"other");
 if((isMainBodyPartsTarget()||partsTargetSelect.value==="legacy-1")&&!anchorBone){partsMessage("The selected model's skeleton could not provide a safe attachment bone for "+(category||"this part")+". Nothing was welded.");return;}
 const skeleton=root.userData?.skinSkeleton||root.userData?.maleSkinSkeleton||getPartsMeshes(root).find(mesh=>mesh.isSkinnedMesh&&mesh.skeleton)?.skeleton||null;
 root.updateWorldMatrix(true,true);
 const bindMatrix=root.matrixWorld.clone();
 let geometryToRigRoot=null;
 if(skeleton){try{geometryToRigRoot=getGroupToRigRootBindMatrix(THREE,root,group,skeleton);}catch(error){partsMessage(error?.message||"The assembly could not be aligned to the rig bind pose. Nothing was changed.");return;}}
 const staticBoneIndex=skeleton&&anchorBone?skeleton.bones.indexOf(anchorBone):-1;
 partsMessage("Welding the selected pieces and transferring articulation weights…");
 let result;
 try{
  result=await weldAssemblyMeshes(THREE,group,{skeleton,staticBoneIndex,onProgress:progress=>partsMessage("Transferring bone weights to welded surface · "+Math.round(progress*100)+"%")});
 }catch(error){partsMessage("Weld failed safely: "+(error?.message||String(error))+". The separate pieces have been kept unchanged.");return;}
 if(!result.valid){partsMessage(result.reason||"The parts could not be welded into one solid mesh.");return;}
 if(result.skeleton&&geometryToRigRoot){
  result.geometry.applyMatrix4(geometryToRigRoot);
  result.geometry.computeVertexNormals();result.geometry.computeBoundingBox();result.geometry.computeBoundingSphere();
 }
 const sourceChildren=[...group.children];
 // Keep the independent source copies intact for recovery, but hide them once
 // the single welded surface replaces the assembly in the viewer.
 for(const child of sourceChildren){root.attach(child);child.visible=false;}
 const material=Array.isArray(result.material)?result.material[0]:result.material;
 if(result.skinIndex&&result.skinWeight){
  result.geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(result.skinIndex,4));
  result.geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(result.skinWeight,4));
 }
 const defaultMaterial=material?.clone?.()||new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72,metalness:0});
 const welded=result.skeleton?new THREE.SkinnedMesh(result.geometry,defaultMaterial):new THREE.Mesh(result.geometry,defaultMaterial);
 welded.name="Welded assembly mesh";welded.castShadow=true;welded.receiveShadow=true;welded.frustumCulled=false;
 welded.userData={isWeldedPart:true,partsBaseGeometry:result.geometry.clone(),partsErasedFaces:new Set(),partsHiddenFaces:new Set(),partsCurrentFaceMap:Array.from({length:result.geometry.getAttribute("position").count/3},(_,index)=>index),isIndependentDuplicate:true,partsSourceIndex:-1,skinWeightTransfer:result.skinTransfer||null};
 group.add(welded);group.updateWorldMatrix(true,true);
 if(result.skeleton)welded.bind(result.skeleton,bindMatrix);
 group.userData.meshUnionComplete=true;group.userData.weldedTriangleCount=result.triangleCount;group.userData.weldedSourceCount=result.sourceCount;
 if(anchorBone){
  if(result.skeleton){
   root.add(group);group.position.set(0,0,0);group.quaternion.identity();group.scale.set(1,1,1);group.updateMatrix();
  }else{root.updateWorldMatrix(true,true);anchorBone.updateWorldMatrix(true,false);anchorBone.attach(group);}
  group.userData.anchorBoneName=anchorBone.name;group.userData.anchorCategory=category;group.userData.anchorTarget=partsTargetSelect.value;group.userData.anchorModelId=partsTargetSelect.value==="female-body"?femaleBodyModelId:maleBodyModelId;group.updateMatrixWorld(true);
 }
 selectedPartMesh=welded;refreshPartsEditor();populateCombineSelect();
 partsMessage("Weld complete: "+result.sourceCount+" pieces joined into one mesh"+(result.skeleton?" with transferred skeleton weights":"")+" and attached to "+(anchorBone?.name||"the assembly")+". Original source pieces remain unchanged.");
}

function removeSelectedFromAssembly(){
 const root=getPartsRoot(),mesh=selectedPartMesh;
 if(!root||!mesh){partsMessage("Select a component in the assembly first.");return;}
 const group=combinedPartGroups.find(item=>item.getObjectById(mesh.id)===mesh);
 if(!group){partsMessage("The selected component is not part of an assembly.");return;}
 // Object3D.attach preserves the component's world transform while returning it
 // to the editable root, so removing it does not visually jump the part.
 root.attach(mesh);
 group.userData.meshUnionComplete=false;delete group.userData.weldedTriangleCount;delete group.userData.weldedSourceCount;
 if(group.children.length===0){group.removeFromParent();combinedPartGroups=combinedPartGroups.filter(item=>item!==group);}
 refreshPartsEditor();selectPartsMesh(mesh);populateCombineSelect();
 partsMessage("Component removed from the assembly and returned as an independent part. Original library items remain unchanged.");
}
function readCreatedParts(){try{const v=JSON.parse(localStorage.getItem(partsCreatedKey)||"[]");return Array.isArray(v)?v:[];}catch(_){return[];}}
const partsCreatedCategoryFilter=$("#parts-created-category-filter"),partsCreatedSexFilter=$("#parts-created-sex-filter");
function populateCreatedParts(){
 if(!partsCreatedSelect)return;const parts=readCreatedParts(),category=partsCreatedCategoryFilter?.value||"all",sex=partsCreatedSexFilter?.value||"all",previous=partsCreatedSelect.value;partsCreatedSelect.innerHTML="";
 const visible=parts.map((part,index)=>({part,index})).filter(({part})=>{
  const partCategory=part.category||"body-parts",partSex=part.sex||(part.target==="male-body"||part.target==="legacy-1"?"male":part.target==="female-body"?"female":"other");
  const activeModelId=partsTargetSelect?.value==="female-body"?femaleBodyModelId:partsTargetSelect?.value==="male-body"||partsTargetSelect?.value==="legacy-1"?maleBodyModelId:"";
  return(category==="all"||partCategory===category)&&(sex==="all"||partSex===sex)&&(!part.modelId||!activeModelId||part.modelId===activeModelId);
 });
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent=visible.length?"Choose a created part":parts.length?"No parts match these filters":"No created parts yet";partsCreatedSelect.append(placeholder);
 visible.forEach(({part,index})=>{const option=document.createElement("option");option.value=String(index);option.textContent=(part.name||"Unnamed part")+" · "+(part.category||"Body Parts");partsCreatedSelect.append(option);});
 if([...partsCreatedSelect.options].some(option=>option.value===previous))partsCreatedSelect.value=previous;
}
const bodyPartsKey="optimum-3d-editor-body-components-v1";
const bodyComponentPayloadDbName="optimum-3d-editor-body-payloads-v1";
let bodyComponentPayloadDbPromise=null;
function openBodyComponentPayloadDb(){
 if(!("indexedDB" in window))return Promise.reject(new Error("This browser does not support IndexedDB for large offline body-component saves."));
 if(!bodyComponentPayloadDbPromise)bodyComponentPayloadDbPromise=new Promise((resolve,reject)=>{
  let blocked=false,settled=false;
  const fail=error=>{if(settled)return;settled=true;bodyComponentPayloadDbPromise=null;reject(error);};
  const request=indexedDB.open(bodyComponentPayloadDbName,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("payloads"))db.createObjectStore("payloads",{keyPath:"id"});};
  request.onblocked=()=>{blocked=true;fail(new Error("Offline component storage is blocked by another open editor tab. Close other Optimum 3D Editor tabs, then try again."));};
  request.onsuccess=()=>{const db=request.result;if(blocked||settled){db.close();return;}settled=true;db.onversionchange=()=>{db.close();bodyComponentPayloadDbPromise=null;};resolve(db);};
  request.onerror=()=>fail(request.error||new Error("Could not open offline component storage."));
 });
 return bodyComponentPayloadDbPromise;
}
async function storeBodyComponentPayload(id,payload){
 const db=await openBodyComponentPayloadDb();
 await new Promise((resolve,reject)=>{const tx=db.transaction("payloads","readwrite");tx.objectStore("payloads").put({id,payload});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("Could not write the component payload."));tx.onabort=()=>reject(tx.error||new Error("The component payload write was cancelled."));});
}
async function readBodyComponentPayload(id){
 const db=await openBodyComponentPayloadDb();
 return new Promise((resolve,reject)=>{const tx=db.transaction("payloads","readonly"),request=tx.objectStore("payloads").get(id);request.onsuccess=()=>resolve(request.result?.payload||null);request.onerror=()=>reject(request.error||new Error("Could not read the saved component payload."));});
}
async function deleteBodyComponentPayload(id){
 if(!id)return;const db=await openBodyComponentPayloadDb();
 await new Promise((resolve,reject)=>{const tx=db.transaction("payloads","readwrite");tx.objectStore("payloads").delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("Could not clean up the old component payload."));});
}
const bodyPartName=$("#control-save-name"),bodyPartList=$("#parts-body-component-list");
function readBodyComponents(){try{const value=JSON.parse(localStorage.getItem(bodyPartsKey)||"[]");return Array.isArray(value)?value:[];}catch(_){return[];}}
function populateBodyComponents(){
 if(!bodyPartList)return;const records=readBodyComponents(),category=partsCreatedCategoryFilter?.value||"all",sex=partsCreatedSexFilter?.value||"all",previous=bodyPartList.value;bodyPartList.innerHTML="";
 const visible=records.map((record,index)=>({record,index})).filter(({record})=>{
  const recordCategory=record.category||"body-parts",recordSex=record.sex||(record.target==="male-body"?"male":record.target==="female-body"?"female":"other");
  return(category==="all"||recordCategory===category)&&(sex==="all"||recordSex===sex);
 });
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent=visible.length?"Choose a saved body component":records.length?"No components match these filters":"No saved body components";bodyPartList.append(placeholder);
 visible.forEach(({record,index})=>{const option=document.createElement("option");option.value=String(index);option.textContent=record.name+" · "+(record.category||"Body Parts")+" · "+record.target.replace("-body","");bodyPartList.append(option);});
 if([...bodyPartList.options].some(option=>option.value===previous))bodyPartList.value=previous;
}
function encodeBodyArray(array){const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);let binary="";for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));return btoa(binary);}
function decodeBodyArray(encoded,Ctor){const binary=atob(encoded),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);if(bytes.byteLength%Ctor.BYTES_PER_ELEMENT!==0)throw new Error("Saved binary attribute has an invalid byte length.");return new Ctor(bytes.buffer);}
async function compressBodyBytes(bytes){
 if(typeof CompressionStream==="undefined")throw new Error("This browser does not support compressed local body-component storage yet.");
 const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
 const packed=new Uint8Array(await new Response(stream).arrayBuffer());
 let binary="";for(let offset=0;offset<packed.length;offset+=0x8000)binary+=String.fromCharCode(...packed.subarray(offset,Math.min(offset+0x8000,packed.length)));
 return btoa(binary);
}
async function decompressBodyBytes(encoded){
 if(typeof DecompressionStream==="undefined")throw new Error("This browser cannot restore compressed body components.");
 const binary=atob(encoded),packed=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)packed[i]=binary.charCodeAt(i);
 const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
function readBodyByteRange(payloadBytes,meta,label,Ctor){
 if(!meta||!Number.isSafeInteger(meta.offset)||!Number.isSafeInteger(meta.byteLength)||meta.offset<0||meta.byteLength<=0||meta.offset+meta.byteLength>payloadBytes.byteLength)throw new Error("Invalid "+label+" byte range in the saved component.");
 if(meta.byteLength%Ctor.BYTES_PER_ELEMENT!==0)throw new Error("Invalid "+label+" element alignment in the saved component.");
 return new Ctor(payloadBytes.slice(meta.offset,meta.offset+meta.byteLength).buffer);
}
function validateBodyComponentPayload(record,payloadBytes,constructors){
 if(!(payloadBytes instanceof Uint8Array)||!Number.isSafeInteger(record.rawByteLength)||record.rawByteLength!==payloadBytes.byteLength||payloadBytes.byteLength>64*1024*1024)throw new Error("The saved component payload size is invalid or exceeds the safe restore limit.");
 if(typeof record.name!=="string"||!record.name.trim()||!["male-body","female-body"].includes(record.target))throw new Error("The saved component identity is invalid.");
 if(!Array.isArray(record.boneNames)||record.boneNames.length>4096||record.boneNames.some(name=>typeof name!=="string"||!name||name.length>256)||new Set(record.boneNames).size!==record.boneNames.length)throw new Error("The saved component rig mapping is invalid or ambiguous.");
 if(record.version>=5){const validMatrix=value=>Array.isArray(value)&&value.length===16&&value.every(Number.isFinite);if(!validMatrix(record.sourceMeshWorldMatrix))throw new Error("The saved component source transform is invalid.");if(!Array.isArray(record.boneInverses)||record.boneInverses.length!==record.boneNames.length||record.boneInverses.some(matrix=>!validMatrix(matrix)))throw new Error("The saved component bind-pose rig matrices are invalid.");}
 const transform=record.transform,validVector=(value,length)=>Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);
 if(!transform||!validVector(transform.position,3)||!validVector(transform.scale,3)||!Array.isArray(transform.rotation)||transform.rotation.length!==4||!transform.rotation.slice(0,3).every(Number.isFinite)||!["XYZ","YZX","ZXY","XZY","YXZ","ZYX"].includes(transform.rotation[3]))throw new Error("The saved component transform is invalid.");
 if(!Array.isArray(record.groups)||!Array.isArray(record.materials)||!record.materials.length)throw new Error("The saved component material or group definitions are invalid.");
 const attributes=record.attributes;if(!attributes||typeof attributes!=="object"||!attributes.position)throw new Error("The saved component has no valid position attribute.");
 let vertexCount=null;
 for(const [key,meta] of Object.entries(attributes)){
  const Ctor=constructors[meta?.arrayType];if(!Ctor||!Number.isInteger(meta.itemSize)||meta.itemSize<1)throw new Error("Invalid "+key+" attribute metadata.");
  const array=readBodyByteRange(payloadBytes,meta,key,Ctor);
  if(array.length%meta.itemSize!==0)throw new Error("Invalid "+key+" vertex count.");
  const count=array.length/meta.itemSize;
  if(vertexCount===null)vertexCount=count;else if(count!==vertexCount)throw new Error("The saved "+key+" attribute does not match the position vertex count.");
 }
 if(attributes.position.itemSize!==3||!vertexCount)throw new Error("The saved component position attribute is invalid.");
 const skinIndexMeta=attributes.skinIndex,skinWeightMeta=attributes.skinWeight;
 if(!!skinIndexMeta!==!!skinWeightMeta)throw new Error("The saved component skin weights are incomplete.");
 if(skinIndexMeta){
  if(skinIndexMeta.itemSize!==4||skinWeightMeta.itemSize!==4||!record.boneNames.length)throw new Error("The saved component skin rig attributes are invalid.");
  const IndexCtor=constructors[skinIndexMeta.arrayType],WeightCtor=constructors[skinWeightMeta.arrayType];
  const skinIndices=readBodyByteRange(payloadBytes,skinIndexMeta,"skin index",IndexCtor),skinWeights=readBodyByteRange(payloadBytes,skinWeightMeta,"skin weight",WeightCtor);
  for(let i=0;i<skinIndices.length;i++)if(!Number.isInteger(skinIndices[i])||skinIndices[i]<0||skinIndices[i]>=record.boneNames.length)throw new Error("The saved component references a bone outside its recorded rig.");
  const normalizedWeights=skinWeightMeta.normalized===true;
  const normalizedWeightMaximum=(WeightCtor===Uint8Array||WeightCtor===Uint8ClampedArray)?255:WeightCtor===Uint16Array?65535:WeightCtor===Uint32Array?4294967295:WeightCtor===Int8Array?127:WeightCtor===Int16Array?32767:WeightCtor===Int32Array?2147483647:1;
  for(let vertex=0;vertex<vertexCount;vertex++){
   let total=0;
   for(let influence=0;influence<4;influence++){
    const storedWeight=skinWeights[vertex*4+influence],weight=normalizedWeights?storedWeight/normalizedWeightMaximum:storedWeight;
    if(!Number.isFinite(weight)||weight<0||weight>1.0001)throw new Error("The saved component contains an invalid skin weight.");
    total+=weight;
   }
   if(!Number.isFinite(total)||Math.abs(total-1)>0.02)throw new Error("The saved component contains skin weights that are not normalized.");
  }
 }
 for(const [key,list] of Object.entries(record.morphAttributes||{})){
  if(!Array.isArray(list))throw new Error("Invalid "+key+" morph attribute list.");
  for(let index=0;index<list.length;index++){
   const meta=list[index],Ctor=constructors[meta?.arrayType];
   if(!Ctor||!Number.isInteger(meta.itemSize)||meta.itemSize<1)throw new Error("Invalid "+key+" morph attribute metadata.");
   const array=readBodyByteRange(payloadBytes,meta,key+" morph "+index,Ctor);
   if(array.length%meta.itemSize!==0||array.length/meta.itemSize!==vertexCount)throw new Error("The saved "+key+" morph attribute does not match the component vertex count.");
  }
 }
 const indexMeta=record.index,indexCtor=indexMeta?constructors[indexMeta.arrayType]:null;
 if(indexMeta&&(!indexCtor||!Number.isSafeInteger(indexMeta.offset)||!Number.isSafeInteger(indexMeta.byteLength)||indexMeta.offset<0||indexMeta.byteLength<=0||indexMeta.byteLength%indexCtor.BYTES_PER_ELEMENT!==0||indexMeta.offset+indexMeta.byteLength>payloadBytes.byteLength))throw new Error("The saved component index metadata is invalid.");
 const elementCount=indexMeta?indexMeta.byteLength/indexCtor.BYTES_PER_ELEMENT:vertexCount;
 const materialCount=record.materials.length;
 for(const group of record.groups||[]){
  if(!Number.isInteger(group.start)||!Number.isInteger(group.count)||!Number.isInteger(group.materialIndex)||group.start<0||group.count<0||group.materialIndex<0||group.materialIndex>=materialCount||group.start%3!==0||group.count%3!==0||group.start+group.count>elementCount)throw new Error("The saved material group is invalid.");
 }
 if(record.index){
  const Ctor=constructors[record.index.arrayType];if(!Ctor)throw new Error("Unsupported saved index type.");
  const indices=readBodyByteRange(payloadBytes,record.index,"index",Ctor);
  if(indices.length%3!==0)throw new Error("The saved component index does not contain complete triangles.");
  for(let i=0;i<indices.length;i++)if(indices[i]>=vertexCount)throw new Error("The saved component index references a missing vertex.");
 }
 return true;
}
function captureBodyComponentMaterials(mesh){
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 return materials.map(material=>({
  color:material?.color?.getHexString?.()||null,
  emissive:material?.emissive?.getHexString?.()||null,
  roughness:Number.isFinite(material?.roughness)?material.roughness:null,
  metalness:Number.isFinite(material?.metalness)?material.metalness:null,
  opacity:Number.isFinite(material?.opacity)?material.opacity:null,
  transparent:typeof material?.transparent==="boolean"?material.transparent:null,
  side:Number.isInteger(material?.side)?material.side:null,
  vertexColors:typeof material?.vertexColors==="boolean"?material.vertexColors:null,
  wireframe:typeof material?.wireframe==="boolean"?material.wireframe:null,
  flatShading:typeof material?.flatShading==="boolean"?material.flatShading:null
 }));
}
function restoreBodyComponentMaterials(mesh,savedMaterials){
 if(!Array.isArray(savedMaterials))return;
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 if(materials.length!==savedMaterials.length)return;
 materials.forEach((material,index)=>{
  const saved=savedMaterials[index];if(!material||!saved)return;
  if(typeof saved.color==="string"&&/^[0-9a-f]{6}$/i.test(saved.color)&&material.color)material.color.set("#"+saved.color);
  if(typeof saved.emissive==="string"&&/^[0-9a-f]{6}$/i.test(saved.emissive)&&material.emissive)material.emissive.set("#"+saved.emissive);
  for(const key of ["roughness","metalness","opacity"])if(Number.isFinite(saved[key]))material[key]=THREE.MathUtils.clamp(saved[key],0,1);
  for(const key of ["transparent","vertexColors","wireframe","flatShading"])if(typeof saved[key]==="boolean")material[key]=saved[key];
  if(Number.isInteger(saved.side)&&[THREE.FrontSide,THREE.BackSide,THREE.DoubleSide].includes(saved.side))material.side=saved.side;
  material.needsUpdate=true;
 });
}
function compactPaintGeometry(source){
 const position=source.getAttribute("position");if(!position)return source.clone();
 const descriptors=[];
 for(const [name,attribute] of Object.entries(source.attributes))descriptors.push({name,attribute});
 for(const [name,list] of Object.entries(source.morphAttributes||{}))for(const attribute of list)descriptors.push({name,attribute});
 const raw=(attribute,vertex,slot)=>{
  const interleaved=attribute.isInterleavedBufferAttribute,data=interleaved?attribute.data:attribute,array=data.array;
  return array[interleaved?vertex*data.stride+attribute.offset+slot:vertex*attribute.itemSize+slot];
 };
 const keyFor=vertex=>{
  const values=[];
  for(const {attribute} of descriptors)for(let slot=0;slot<attribute.itemSize;slot++){
   const value=raw(attribute,vertex,slot),array=attribute.isInterleavedBufferAttribute?attribute.data.array:attribute.array;
   values.push(array instanceof Float32Array||array instanceof Float64Array?(Object.is(value,-0)?"-0":String(value)):String(value));
  }
  return values.join(",");
 };
 const unique=new Map(),sourceVertices=[],indices=new Array(position.count);
 for(let vertex=0;vertex<position.count;vertex++){
  const key=keyFor(vertex);let mapped=unique.get(key);
  if(mapped===undefined){mapped=sourceVertices.length;unique.set(key,mapped);sourceVertices.push(vertex);}
  indices[vertex]=mapped;
 }
 const compact=new THREE.BufferGeometry(),copyAttribute=attribute=>{
  const sourceArray=attribute.isInterleavedBufferAttribute?attribute.data.array:attribute.array;
  const array=new sourceArray.constructor(sourceVertices.length*attribute.itemSize);
  for(let next=0;next<sourceVertices.length;next++)for(let slot=0;slot<attribute.itemSize;slot++)array[next*attribute.itemSize+slot]=raw(attribute,sourceVertices[next],slot);
  return new THREE.BufferAttribute(array,attribute.itemSize,attribute.normalized);
 };
 for(const [name,attribute] of Object.entries(source.attributes))compact.setAttribute(name,copyAttribute(attribute));
 compact.morphAttributes={};
 for(const [name,list] of Object.entries(source.morphAttributes||{}))compact.morphAttributes[name]=list.map(copyAttribute);
 compact.morphTargetsRelative=!!source.morphTargetsRelative;compact.name=source.name;compact.userData={...source.userData};
 for(const group of source.groups)compact.addGroup(group.start,group.count,group.materialIndex);
 compact.setDrawRange(source.drawRange.start,source.drawRange.count);compact.setIndex(indices);
 compact.computeBoundingBox();compact.computeBoundingSphere();return compact;
}
function prepareBodyComponentGeometry(mesh){
 const source=mesh.geometry,geometry=source.index?source.toNonIndexed():source.clone(),mask=mesh.userData.paintMask;
 const paintOverrides=[];
 if(mask&&mesh.userData.paintBaseTone&&geometry.getAttribute("color")){
  const color=geometry.getAttribute("color"),faceCount=Math.floor(geometry.getAttribute("position").count/3);
  for(let face=0;face<faceCount;face++){
   const first=face*3;
   if(!mask[first]&&!mask[first+1]&&!mask[first+2])continue;
   paintOverrides.push([face,...Array.from({length:3},(_,corner)=>{const vertex=first+corner;return[Math.round(color.getX(vertex)*255),Math.round(color.getY(vertex)*255),Math.round(color.getZ(vertex)*255)];}).flat()]);
  }
  // Persist only the changed triangle colours; the unpainted surface can be
  // reconstructed from its base skin tone when the component is reloaded.
  geometry.deleteAttribute("color");
  geometry.deleteAttribute("optimumPaintMask");
 }
 const compact=compactPaintGeometry(geometry);if(compact!==geometry)geometry.dispose();
 return{geometry:compact,paintOverrides};
}
async function saveSelectedBodyComponent(updateRecordIndex=null){
 const target=partsTargetSelect?.value,mesh=selectedPartMesh,name=bodyPartName?.value.trim(),category=partsNewPartCategory?.value||"";
 if(target!=="male-body"&&target!=="female-body"){partsMessage("Choose the male or female body before saving a component.");return;}
 if(!mesh||!mesh.userData?.modelEditCopy){partsMessage("Select an editable body component first.");return;}
 if(!name){partsMessage("Enter a name for this body component.");bodyPartName?.focus();return;}if(!category){partsMessage("Choose a category before saving this body component.");partsNewPartCategory?.focus();return;}
 partsMessage("Packing and compressing the selected body component…");
 try{
  const prepared=prepareBodyComponentGeometry(mesh),geometry=prepared.geometry,paintOverrides=prepared.paintOverrides,segments=[],attributes={};let totalBytes=0;
  const packAttribute=(attribute,label)=>{
   if(attribute.isInterleavedBufferAttribute)throw new Error("The "+label+" attribute uses an interleaved format that cannot be saved safely yet.");
   const array=attribute.array,bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength),alignment=array.BYTES_PER_ELEMENT;
   totalBytes=Math.ceil(totalBytes/alignment)*alignment;
   const meta={itemSize:attribute.itemSize,normalized:attribute.normalized,arrayType:array.constructor.name,offset:totalBytes,byteLength:bytes.byteLength};
   segments.push({offset:totalBytes,bytes});totalBytes+=bytes.byteLength;return meta;
  };
  // Preserve every geometry attribute, including future/custom skin and editor data; never silently omit an attribute during a component save.
  for(const [key,attribute] of Object.entries(geometry.attributes))attributes[key]=packAttribute(attribute,key);
  const morphAttributes={};
  for(const [key,list] of Object.entries(geometry.morphAttributes||{}))morphAttributes[key]=list.map((attribute,index)=>packAttribute(attribute,key+" morph "+index));
  if(!attributes.position)throw new Error("The selected component has no position data.");
  const index=geometry.getIndex();let indexMeta=null;
  if(index){const array=index.array,bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength),alignment=array.BYTES_PER_ELEMENT;totalBytes=Math.ceil(totalBytes/alignment)*alignment;indexMeta={arrayType:array.constructor.name,offset:totalBytes,byteLength:bytes.byteLength};segments.push({offset:totalBytes,bytes});totalBytes+=bytes.byteLength;}
  const packed=new Uint8Array(totalBytes);for(const segment of segments)packed.set(segment.bytes,segment.offset);
  const compressed=await compressBodyBytes(packed);
  mesh.updateMatrixWorld(true);const sourceMeshWorldMatrix=mesh.matrixWorld.toArray(),boneInverses=mesh.skeleton?.boneInverses?.map(matrix=>matrix.toArray())||[];
   const sex=target==="male-body"?"male":"female",payloadKey="body-component-"+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2)),record={version:7,encoding:"gzip-binary-base64",payloadStorage:"indexeddb",payloadKey,rawByteLength:packed.byteLength,name,category,sex,target,meshName:mesh.name,paintBaseTone:mesh.userData.paintBaseTone||null,paintOverrides,extractedSurface:!!mesh.userData.extractedSurface,rigSourceMeshName:mesh.userData.rigSourceMeshName||mesh.name,groups:geometry.groups.map(group=>({start:group.start,count:group.count,materialIndex:group.materialIndex})),boneNames:mesh.skeleton?.bones?.map(bone=>bone.name)||[],boneInverses,sourceMeshWorldMatrix,attributes,morphAttributes,morphTargetsRelative:!!geometry.morphTargetsRelative,index:indexMeta,materials:captureBodyComponentMaterials(mesh),transform:{position:mesh.position.toArray(),rotation:mesh.rotation.toArray(),scale:mesh.scale.toArray()},savedAt:new Date().toISOString()};
  const records=readBodyComponents(),existing=Number.isInteger(updateRecordIndex)&&updateRecordIndex>=0&&updateRecordIndex<records.length?updateRecordIndex:records.findIndex(item=>item.name.toLowerCase()===name.toLowerCase()&&item.target===target&&item.meshName===mesh.name),oldPayloadKey=existing>=0?records[existing].payloadKey:null;
  await storeBodyComponentPayload(payloadKey,compressed);
  if(existing>=0)records[existing]=record;else records.push(record);
  try{localStorage.setItem(bodyPartsKey,JSON.stringify(records));}catch(storageError){try{await deleteBodyComponentPayload(payloadKey);}catch(cleanupError){console.warn("Could not remove the unreferenced component payload after metadata save failed.",cleanupError);}throw new Error("Component metadata could not be saved locally: "+(storageError?.message||String(storageError)));}
  if(oldPayloadKey&&oldPayloadKey!==payloadKey){try{await deleteBodyComponentPayload(oldPayloadKey);}catch(cleanupError){console.warn("The replacement component is saved, but its previous offline payload could not be cleaned up.",cleanupError);}}
  populateBodyComponents();bodyPartList.value=String(records.findIndex(item=>item.name===name&&item.target===target&&item.meshName===mesh.name));
  window.dispatchEvent(new Event("optimum-created-parts-updated"));partsMessage("Saved “"+name+"” with compressed geometry, skin weights and rig-bone mapping on this device.");
 }catch(error){partsMessage("Could not save this component safely: "+(error?.message||String(error)));}
}
function retargetBodyComponentGeometry(geometry,record,targetMesh){
 const position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
 if(!position||!skinIndex||!skinWeight||skinIndex.itemSize!==4||skinWeight.itemSize!==4)throw new Error("Cross-model attachment requires a skinned source component with four valid bone influences.");
 if(Object.values(geometry.morphAttributes||{}).some(list=>Array.isArray(list)&&list.length))throw new Error("Cross-model attachment of morph-target components is not supported yet; nothing was changed.");
 const component=(attribute,vertex,slot)=>slot===0?attribute.getX(vertex):slot===1?attribute.getY(vertex):slot===2?attribute.getZ(vertex):attribute.getW(vertex);
 const sourceBoneInverses=record.boneInverses.map(matrix=>new THREE.Matrix4().fromArray(matrix));
 const sourceMeshWorld=new THREE.Matrix4().fromArray(record.sourceMeshWorldMatrix);
 const targetSkeleton=targetMesh.skeleton,targetBones=targetSkeleton?.bones||[],targetInverses=targetSkeleton?.boneInverses||[];
 if(!targetSkeleton||!targetBones.length||targetInverses.length!==targetBones.length)throw new Error("The target body does not expose a complete bind-pose skeleton.");
 const usedBoneIndices=new Set();
 for(let vertex=0;vertex<position.count;vertex++)for(let slot=0;slot<4;slot++){
  if(component(skinWeight,vertex,slot)>1e-7)usedBoneIndices.add(Math.round(component(skinIndex,vertex,slot)));
 }
 const targetIndexByName=new Map(),ambiguousTargetNames=new Set();
 targetBones.forEach((bone,index)=>{
  if(targetIndexByName.has(bone.name))ambiguousTargetNames.add(bone.name);
  else targetIndexByName.set(bone.name,index);
 });
 const retargetPlan=buildBodyRigRetargetPlan(record.boneNames,targetBones.map(bone=>bone.name),[...usedBoneIndices]);
 const sourceToTarget={...retargetPlan.sourceToTarget};
 const unsupported=[];
 for(const item of retargetPlan.unsupported){
  const exactIndex=targetIndexByName.get(item.name);
  if(item.reason==="no approved semantic mapping"&&Number.isInteger(exactIndex)&&!ambiguousTargetNames.has(item.name))sourceToTarget[item.index]=exactIndex;
  else unsupported.push(item);
 }
 if(unsupported.length){
  const missing=unsupported.map(item=>item.name+" ("+item.reason+")").join(", ");
  throw new Error("The target rig cannot safely represent this component: "+missing);
 }
 const targetBindWorld=targetInverses.map(matrix=>matrix.clone().invert());
 const parent=targetMesh.parent||getPartsRoot();
 if(!parent)throw new Error("The target body root is unavailable.");
 parent.updateMatrixWorld(true);
 const targetRootInverse=parent.matrixWorld.clone().invert();
 const count=position.count,outPositions=new Float32Array(count*3),outIndices=new Uint16Array(count*4),outWeights=new Float32Array(count*4);
 for(let vertex=0;vertex<count;vertex++){
  const sourceWorld=new THREE.Vector3(position.getX(vertex),position.getY(vertex),position.getZ(vertex)).applyMatrix4(sourceMeshWorld);
  const targetLocal=new THREE.Vector3();let totalWeight=0;
  for(let slot=0;slot<4;slot++){
   const weight=component(skinWeight,vertex,slot);
   if(weight<=1e-7)continue;
   const sourceIndex=Math.round(component(skinIndex,vertex,slot)),sourceName=record.boneNames[sourceIndex],targetIndex=sourceToTarget[sourceIndex];
   if(!Number.isInteger(sourceIndex)||sourceIndex<0||sourceIndex>=sourceBoneInverses.length||!Number.isInteger(targetIndex))throw new Error("The target rig is missing a safe semantic mapping for used source bone: "+String(sourceName));
   const boneLocal=sourceWorld.clone().applyMatrix4(sourceBoneInverses[sourceIndex]);
   const targetWorld=boneLocal.applyMatrix4(targetBindWorld[targetIndex]);
   targetLocal.addScaledVector(targetWorld.applyMatrix4(targetRootInverse),weight);
   outIndices[vertex*4+slot]=targetIndex;outWeights[vertex*4+slot]=weight;totalWeight+=weight;
  }
  if(totalWeight<.98||totalWeight>1.02)throw new Error("A retargeted vertex has invalid or incomplete skin weights.");
  targetLocal.multiplyScalar(1/totalWeight);
  if(!Number.isFinite(targetLocal.x)||!Number.isFinite(targetLocal.y)||!Number.isFinite(targetLocal.z))throw new Error("Cross-model retargeting produced a non-finite vertex position.");
  outPositions[vertex*3]=targetLocal.x;outPositions[vertex*3+1]=targetLocal.y;outPositions[vertex*3+2]=targetLocal.z;
  for(let slot=0;slot<4;slot++)outWeights[vertex*4+slot]/=totalWeight;
 }
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(outPositions,3));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(outIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(outWeights,4));
 geometry.deleteAttribute("normal");geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return{parent,targetSkeleton,rigSourceMeshName:targetMesh.name};
}
let loadBodyComponentIndependently=false;
async function loadSelectedBodyComponent(){
 let record=readBodyComponents()[Number(bodyPartList?.value)];const target=partsTargetSelect?.value;
 if(loadBodyComponentIndependently&&record)record={...record,extractedSurface:true};
 if(!record){partsMessage("Choose a saved body component first.");return;}
 const crossTarget=record.target!==target;
 if(crossTarget&&record.version<5){partsMessage("This older component has no saved bind-pose data for safe cross-model attachment. Restore it to its original body first.");return;}
 const meshes=getCurrentEditableMeshes();
 const rigSource=meshes.find(item=>item.name===(record.rigSourceMeshName||record.meshName)&&item.userData?.modelEditCopy);
 const existing=record.extractedSurface?null:meshes.find(item=>item.name===record.meshName&&item.userData?.modelEditCopy);
 const mesh=crossTarget?meshes.find(item=>item.userData?.modelEditCopy&&!item.userData?.extractedSurface&&item.skeleton):record.extractedSurface?rigSource:existing;
 if(!mesh){partsMessage("The target body rig is not available for this component.");return;}
 const bones=mesh.skeleton?.bones?.map(bone=>bone.name)||[];
 if(!crossTarget&&JSON.stringify(bones)!==JSON.stringify(record.boneNames)){partsMessage("The rig mapping does not match this model. Nothing was changed.");return;}
 const constructors={Float32Array,Float64Array,Uint16Array,Uint32Array,Int16Array,Int32Array,Int8Array,Uint8Array,Uint8ClampedArray};
 try{
  partsMessage("Restoring saved body component…");
  let geometry=mesh.geometry.clone();let payloadBytes=null,payload=null;
  if(record.version>=4){const encodedPayload=record.payloadStorage==="indexeddb"?await readBodyComponentPayload(record.payloadKey):record.payload;if(typeof encodedPayload!=="string"||!encodedPayload)throw new Error("The saved body-component payload is missing from offline storage.");payloadBytes=await decompressBodyBytes(encodedPayload);validateBodyComponentPayload(record,payloadBytes,constructors);}
  else payload=record.version>=3?await (async()=>{const binary=atob(record.payload),packed=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)packed[i]=binary.charCodeAt(i);const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));return JSON.parse(await new Response(stream).text());})():{attributes:record.attributes,index:record.index};
  const sourceAttributes=record.version>=4?record.attributes:payload.attributes;
  if(record.version>=4)for(const key of Object.keys(geometry.attributes))geometry.deleteAttribute(key);
  for(const [key,data] of Object.entries(sourceAttributes||{})){
   const Ctor=constructors[data.arrayType];if(!Ctor)throw new Error("Invalid "+key+" attribute type.");
   let array;
   if(record.version>=4)array=readBodyByteRange(payloadBytes,data,key,Ctor);
   else array=data.dataBase64?decodeBodyArray(data.dataBase64,Ctor):Array.isArray(data.data)?new Ctor(data.data):null;
   if(!array||array.length%data.itemSize!==0)throw new Error("Invalid "+key+" attribute data.");
   geometry.setAttribute(key,new THREE.BufferAttribute(array,data.itemSize,!!data.normalized));
  }
  const savedIndex=record.version>=4?record.index:payload.index;
  if(savedIndex){const Ctor=constructors[savedIndex.arrayType];if(!Ctor)throw new Error("Unsupported index format.");let array;if(record.version>=4)array=readBodyByteRange(payloadBytes,savedIndex,"index",Ctor);else array=savedIndex.dataBase64?decodeBodyArray(savedIndex.dataBase64,Ctor):Array.isArray(savedIndex.data)?new Ctor(savedIndex.data):null;if(!array)throw new Error("Invalid index data.");geometry.setIndex(new THREE.BufferAttribute(array,1));}else geometry.setIndex(null);
  if(!geometry.getAttribute("position"))throw new Error("Position data is missing.");
  geometry.morphAttributes={};
  for(const [key,list] of Object.entries(record.morphAttributes||{})){
   geometry.morphAttributes[key]=list.map((data,index)=>{
    const Ctor=constructors[data.arrayType];if(!Ctor)throw new Error("Invalid "+key+" morph attribute type.");
    const array=readBodyByteRange(payloadBytes,data,key+" morph "+index,Ctor);
    if(array.length%data.itemSize!==0)throw new Error("Invalid "+key+" morph attribute data.");
    return new THREE.BufferAttribute(array,data.itemSize,!!data.normalized);
   });
  }
  geometry.morphTargetsRelative=!!record.morphTargetsRelative;
  if(record.version>=6&&Array.isArray(record.paintOverrides)&&record.paintOverrides.length){
   const expanded=geometry.index?geometry.toNonIndexed():geometry.clone();
   geometry.dispose();geometry=expanded;
   const position=geometry.getAttribute("position"),tone=new THREE.Color(record.paintBaseTone||"#c9917c"),colors=new Uint8Array(position.count*3),mask=new Uint8Array(position.count);
   for(let vertex=0;vertex<position.count;vertex++){colors[vertex*3]=Math.round(tone.r*255);colors[vertex*3+1]=Math.round(tone.g*255);colors[vertex*3+2]=Math.round(tone.b*255);}
   for(const entry of record.paintOverrides){
    const legacy=record.version<7&&Array.isArray(entry)&&entry.length===4,valid=Array.isArray(entry)&&entry.length===(legacy?4:10)&&entry.slice(1).every(value=>Number.isInteger(value)&&value>=0&&value<=255);
    if(!valid)throw new Error("Invalid saved triangle paint entry.");
    const face=Number(entry[0]),first=face*3;
    if(!Number.isInteger(face)||face<0||first+2>=position.count)throw new Error("Saved triangle paint points outside the component geometry.");
    for(let corner=0;corner<3;corner++){const vertex=first+corner,offset=legacy?1:1+corner*3;colors[vertex*3]=entry[offset];colors[vertex*3+1]=entry[offset+1];colors[vertex*3+2]=entry[offset+2];mask[vertex]=1;}
   }
   geometry.setAttribute("color",new THREE.Uint8BufferAttribute(colors,3,true));
   geometry.setAttribute("optimumPaintMask",new THREE.Uint8BufferAttribute(mask,1));
  }
  geometry.clearGroups();
  for(const group of record.groups||[])geometry.addGroup(group.start,group.count,group.materialIndex);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const retargeted=crossTarget?retargetBodyComponentGeometry(geometry,record,mesh):null;
  const savedPaintMask=geometry.getAttribute("optimumPaintMask")?new Uint8Array(geometry.getAttribute("optimumPaintMask").array):null,savedPaintBaseTone=record.paintBaseTone||null;
  const baseGeometry=geometry.index?geometry.toNonIndexed():geometry.clone();
  const basePaintMask=baseGeometry.getAttribute("optimumPaintMask")?new Uint8Array(baseGeometry.getAttribute("optimumPaintMask").array):null;
  geometry.deleteAttribute("optimumPaintMask");baseGeometry.deleteAttribute("optimumPaintMask");
  let restored=mesh;
  if(record.extractedSurface||crossTarget){
   const materials=Array.isArray(mesh.material)?mesh.material.map(item=>item.clone()):mesh.material.clone();
   const extracted=new THREE.SkinnedMesh(geometry,materials);
   restoreBodyComponentMaterials(extracted,record.materials);
   if(geometry.getAttribute("color"))for(const material of (Array.isArray(extracted.material)?extracted.material:[extracted.material]))if(material){material.vertexColors=true;material.color?.set("#ffffff");material.needsUpdate=true;}
   extracted.name=record.name;
   const parent=retargeted?.parent||mesh.parent||getPartsRoot();
   extracted.bind(retargeted?.targetSkeleton||mesh.skeleton,retargeted?parent.matrixWorld:mesh.bindMatrix);
   if(crossTarget){extracted.position.set(0,0,0);extracted.rotation.set(0,0,0);extracted.scale.set(1,1,1);}
   else{extracted.position.fromArray(record.transform.position);extracted.rotation.fromArray(record.transform.rotation);extracted.scale.fromArray(record.transform.scale);}
   const rigSourceName=retargeted?.rigSourceMeshName||record.rigSourceMeshName||record.meshName;
   extracted.userData={modelEditCopy:true,extractedSurface:true,restoredBodyComponentName:record.name,rigSourceMeshName:rigSourceName,partsBaseGeometry:baseGeometry,partsBasePaintMask:basePaintMask,paintMask:savedPaintMask||undefined,paintBaseTone:savedPaintBaseTone||undefined,partsErasedFaces:new Set(),partsHiddenFaces:new Set(),partsCurrentFaceMap:Array.from({length:baseGeometry.getAttribute("position").count/3},(_,i)=>i)};
   // Loading the same saved component twice replaces its prior restored copy
   // instead of stacking identical meshes in the viewport.
   const previous=getPartsMeshes(parent).find(item=>item!==mesh&&item.userData?.restoredBodyComponentName===record.name&&item.userData?.rigSourceMeshName===rigSourceName);
   if(previous){
    previous.removeFromParent();
    previous.userData.partsBaseGeometry?.dispose();
    previous.geometry?.dispose();
    for(const item of (Array.isArray(previous.material)?previous.material:[previous.material]))item?.dispose?.();
   }
   parent?.add(extracted);restored=extracted;
  }else{
   mesh.geometry.dispose();mesh.geometry=geometry;
   restoreBodyComponentMaterials(mesh,record.materials);
   if(geometry.getAttribute("color")){const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];for(const material of materials)if(material){material.vertexColors=true;material.color?.set("#ffffff");material.needsUpdate=true;}}
   mesh.position.fromArray(record.transform.position);mesh.rotation.fromArray(record.transform.rotation);mesh.scale.fromArray(record.transform.scale);
   mesh.userData.partsBaseGeometry=baseGeometry;mesh.userData.partsBasePaintMask=basePaintMask;if(savedPaintMask)mesh.userData.paintMask=savedPaintMask;else delete mesh.userData.paintMask;if(savedPaintBaseTone)mesh.userData.paintBaseTone=savedPaintBaseTone;else delete mesh.userData.paintBaseTone;mesh.userData.partsErasedFaces=new Set();mesh.userData.partsHiddenFaces=new Set();mesh.userData.partsCurrentFaceMap=Array.from({length:baseGeometry.getAttribute("position").count/3},(_,i)=>i);
  }
  restored.updateMatrixWorld(true);selectPartsMesh(restored);populateCombineSelect();partsMessage((crossTarget?"Retargeted ":"Restored ")+ "“"+record.name+"” as a separate "+(crossTarget||record.extractedSurface?"articulated part":"body component")+" on the "+target.replace("-body","")+" rig.");return restored;
 }catch(error){partsMessage("Could not restore this component safely: "+(error?.message||String(error)));}
}
function saveCombinedPart(){
 const root=getPartsRoot(),name=partsNewPartName?.value.trim(),target=partsTargetSelect?.value||"none",activeModelId=target==="female-body"?femaleBodyModelId:target==="male-body"||target==="legacy-1"?maleBodyModelId:"",group=combinedPartGroups.find(g=>selectedPartMesh&&g.getObjectById(selectedPartMesh.id)===selectedPartMesh&&g.userData.meshUnionComplete&&g.userData.anchorTarget===target&&(!g.userData.anchorModelId||!activeModelId||g.userData.anchorModelId===activeModelId));
 if(!root||!group){partsMessage("Add and arrange components in the assembly preview first.");return;}
 if(!group.userData.meshUnionComplete){partsMessage("Weld the assembly into one solid mesh before saving.");return;}
 if(!name){partsMessage("Enter a name for the new part.");partsNewPartName?.focus();return;}
 const welded=group.children.find(child=>child.isMesh&&child.userData?.isWeldedPart);
 const position=welded?.geometry?.getAttribute("position");
 if(!welded||!position){partsMessage("The welded mesh is missing. Weld the assembly again before saving.");return;}
 const category=partsNewPartCategory?.value||"";
 if(!category){partsMessage("Choose a category before saving this part.");partsNewPartCategory?.focus();return;}
 try{
  const sex=target==="male-body"||target==="legacy-1"?"male":target==="female-body"?"female":"other",modelId=sex==="male"?maleBodyModelId:sex==="female"?femaleBodyModelId:"",color=welded.geometry.getAttribute("color"),skinIndices=welded.isSkinnedMesh?welded.geometry.getAttribute("skinIndex").array:null,skinWeights=welded.isSkinnedMesh?welded.geometry.getAttribute("skinWeight").array:null,skeletonBoneNames=welded.isSkinnedMesh?welded.skeleton.bones.map(bone=>bone.name):[],materials=captureBodyComponentMaterials(welded),colorData=color?{colorItemSize:color.itemSize,colorNormalized:!!color.normalized,colorArrayType:color.array.constructor.name}:{};
  const currentParts=readCreatedParts(),old=currentParts.findIndex(p=>p.name.toLowerCase()===name.toLowerCase()&&(p.category||"body-parts")===category&&p.target===target),retainedLength=JSON.stringify(currentParts.filter((part,index)=>index!==old)).length;
  const packedCharacters=[position.array,color?.array,skinIndices,skinWeights].filter(Boolean).reduce((total,array)=>total+4*Math.ceil(array.byteLength/3),0);
  const recordBase={version:7,name,category,sex,target,modelId,anchorBoneName:group.userData.anchorBoneName||"",anchorCategory:group.userData.anchorCategory||category,anchorTransform:group.userData.anchorBoneName?{position:group.position.toArray(),quaternion:group.quaternion.toArray(),scale:group.scale.toArray()}:null,geometry:{...colorData,skeletonBoneNames},materials,triangleCount:position.count/3,sourceCount:group.userData.weldedSourceCount||0};
  if(retainedLength+JSON.stringify(recordBase).length+packedCharacters+256>3500000){partsMessage("This saved part would exceed the safe on-device storage limit, even in compact form. Remove more faces or reduce its detail before saving.");return;}
  const record={...recordBase,geometry:{...recordBase.geometry,packed:packWeldedGeometry({positions:position.array,colors:color?.array||null,skinIndices,skinWeights})}};
  if(old>=0)currentParts[old]=record;else currentParts.push(record);
  const serialized=JSON.stringify(currentParts);
  if(serialized.length>3500000){partsMessage("This saved part would exceed the safe local storage limit. Reduce the mesh detail before saving.");return;}
  localStorage.setItem(partsCreatedKey,serialized);populateCreatedParts();partsCreatedSelect.value=String(currentParts.findIndex(p=>p.name.toLowerCase()===name.toLowerCase()&&(p.category||"body-parts")===category&&p.target===target));window.dispatchEvent(new Event("optimum-created-parts-updated"));partsMessage("Saved “"+name+"” under "+category.replace(/-/g," ")+" on this device. Original library parts remain available.");
 }catch(error){partsMessage("Could not save this part on this device: "+(error?.message||String(error)));}
}
function loadCreatedPart(){
 const record=readCreatedParts()[Number(partsCreatedSelect?.value)];
 if(!record||!getPartsRoot()){partsMessage("Select a saved part and an editing target first.");return;}
 let savedGeometry;
 try{savedGeometry=unpackWeldedGeometry(record.geometry);}
 catch(error){partsMessage("Could not decode saved part “"+record.name+"”: "+(error?.message||String(error)));return;}
 if(!savedGeometry.positions?.length||savedGeometry.positions.length%9!==0||savedGeometry.positions.some(value=>!Number.isFinite(value))){partsMessage("Saved part “"+record.name+"” has missing or invalid vertex data. The saved copy was not added.");return;}
 const standaloneAssembly=partsTargetSelect.value==="assembly";
 if(!standaloneAssembly&&record.target!==partsTargetSelect.value){partsMessage("Choose the same editing target used when the part was saved.");return;}
 if(standaloneAssembly&&((record.target==="female-body"?"female":"male")!==viewerPartsSex)){partsMessage("Switch the Parts selector to the matching model before adding this saved part.");return;}
 const root=getPartsRoot(),activeModelId=partsTargetSelect.value==="female-body"?femaleBodyModelId:partsTargetSelect.value==="male-body"||partsTargetSelect.value==="legacy-1"?maleBodyModelId:"";
 if(record.modelId&&activeModelId&&record.modelId!==activeModelId){partsMessage("This part was saved for a different model version. Select that model before loading it.");return;}
 const anchorBone=!standaloneAssembly&&record.anchorBoneName?resolveCategoryAnchorBone(root,record.anchorCategory||record.category,record.anchorBoneName):null;
 if(!standaloneAssembly&&record.anchorBoneName&&!anchorBone){partsMessage("The saved attachment bone is not available on this model.");return;}
 const group=new THREE.Group();group.name=record.name;group.userData={isCombinedPart:true,anchorBoneName:standaloneAssembly?"":record.anchorBoneName||"",anchorCategory:record.anchorCategory||record.category||"other",anchorTarget:!standaloneAssembly&&record.anchorBoneName?partsTargetSelect.value:"",anchorModelId:standaloneAssembly?"":record.modelId||""};
 (savedGeometry.skinIndices?root:(anchorBone||root)).add(group);if(record.anchorTransform){group.position.fromArray(record.anchorTransform.position||[0,0,0]);group.quaternion.fromArray(record.anchorTransform.quaternion||[0,0,0,1]);group.scale.fromArray(record.anchorTransform.scale||[1,1,1]);}
 if(savedGeometry.positions?.length){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(savedGeometry.positions,3));if(savedGeometry.colors!==null){const colorTypes={Uint8Array,Uint8ClampedArray,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array,Float32Array,Float64Array},ColorArray=colorTypes[record.geometry.colorArrayType],itemSize=record.geometry.colorItemSize;if(!ColorArray||!Number.isInteger(itemSize)||itemSize<3||itemSize>4||!(ArrayBuffer.isView(savedGeometry.colors)||Array.isArray(savedGeometry.colors))||savedGeometry.colors.length!==geometry.getAttribute("position").count*itemSize){partsMessage("The saved part colour data is incomplete or unsupported. The part was not loaded.");return;}geometry.setAttribute("color",new THREE.BufferAttribute(new ColorArray(savedGeometry.colors),itemSize,!!record.geometry.colorNormalized));}geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const source=getPartsMeshes(root).find(mesh=>mesh!==undefined&&!mesh.userData?.isWeldedPart);
  const material=source?(Array.isArray(source.material)?source.material[0].clone():source.material.clone()):new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72});
  material.side=THREE.DoubleSide;material.polygonOffset=true;material.polygonOffsetFactor=-1;material.polygonOffsetUnits=-1;material.needsUpdate=true;
  let mesh,loadedSkeleton=null;
  if(savedGeometry.skinIndices&&savedGeometry.skinWeights){
   const skeleton=root.userData?.skinSkeleton||root.userData?.maleSkinSkeleton||getPartsMeshes(root).find(item=>item.isSkinnedMesh&&item.skeleton)?.skeleton||null;
   const boneNames=skeleton?.bones?.map(bone=>bone.name)||[];
   if(!skeleton||JSON.stringify(boneNames)!==JSON.stringify(record.geometry.skeletonBoneNames||[])){partsMessage("This saved welded part uses a different skeleton. Select its original model version before loading.");return;}
   if(savedGeometry.skinIndices.length!==geometry.getAttribute("position").count*4||savedGeometry.skinWeights.length!==savedGeometry.skinIndices.length){partsMessage("The saved skin-weight data is incomplete. The part was not loaded.");return;}
   geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(savedGeometry.skinIndices,4));
   geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(savedGeometry.skinWeights,4));
   loadedSkeleton=skeleton;mesh=new THREE.SkinnedMesh(geometry,material);mesh.frustumCulled=false;
  }else mesh=new THREE.Mesh(geometry,material);
  restoreBodyComponentMaterials(mesh,record.materials);if(geometry.getAttribute("color"))for(const item of (Array.isArray(mesh.material)?mesh.material:[mesh.material]))if(item){item.vertexColors=true;item.color?.set("#ffffff");item.needsUpdate=true;}mesh.name=record.name;mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData={isWeldedPart:true,isIndependentDuplicate:true,partsSourceIndex:-1,partsBaseGeometry:geometry.clone(),partsErasedFaces:new Set(),partsHiddenFaces:new Set(),partsCurrentFaceMap:Array.from({length:geometry.getAttribute("position").count/3},(_,index)=>index)};
  group.add(mesh);group.updateWorldMatrix(true,true);if(loadedSkeleton){mesh.updateMatrixWorld(true);mesh.bind(loadedSkeleton,mesh.matrixWorld.clone());}group.userData.meshUnionComplete=true;
 }else{
  const baseMeshes=getPartsMeshes(root).filter(mesh=>!mesh.userData.isIndependentDuplicate);
  for(const data of record.components||[]){
   const source=baseMeshes[data.sourceIndex];if(!source)continue;
   const mesh=source.clone(true);mesh.geometry=source.geometry.clone();mesh.material=Array.isArray(source.material)?source.material.map(m=>m.clone()):source.material.clone();
   mesh.name=data.name;mesh.position.fromArray(data.position);mesh.rotation.fromArray(data.rotation);mesh.scale.fromArray(data.scale);
   mesh.userData={...source.userData,partsBaseGeometry:source.geometry.index?source.geometry.toNonIndexed():source.geometry.clone(),partsErasedFaces:new Set(data.erased||[]),partsHiddenFaces:new Set(data.hidden||[]),isIndependentDuplicate:true};
   group.add(mesh);rebuildPartsGeometry(mesh);
  }
 }
 group.visible=true;group.traverse(object=>{if(object.isMesh){object.visible=true;object.frustumCulled=false;object.renderOrder=20;}});combinedPartGroups.push(group);applyPartsVisibility();refreshPartsEditor();populateCombineSelect();if(activeSection==="parts"){framePartsObject(group);verifyPartsViewerRender(group,"created-part",partsTargetSelect.value,record.name);}partsMessage(record.geometry?"Loaded “"+record.name+"” as one welded mesh · "+Math.round(savedGeometry.positions.length/9).toLocaleString()+" triangles.":"Loaded “"+record.name+"” as an editable legacy assembly preview.");
}
function getControlCentreSelectedItem(){return explicitlySelectedObject&&explicitlySelectedSection===activeSection?explicitlySelectedObject:selectedPartMesh;}
function syncControlCentreItemSize(){const slider=$("#control-centre-item-size"),output=$("#control-centre-item-size-value"),target=getControlCentreSelectedItem(),supported=!!target&&(activeSection==="parts"||activeSection==="male"||activeSection==="female");if(!slider)return;slider.disabled=!supported;if(supported){const scale=Math.cbrt(Math.abs(target.scale.x*target.scale.y*target.scale.z))||1;slider.value=String(THREE.MathUtils.clamp(scale,Number(slider.min),Number(slider.max)));if(output)output.textContent=scale.toFixed(2)+"×";}else if(output)output.textContent="—";}
function selectPartsMesh(mesh){
 selectedPartMesh=mesh||null;
 const meshes=getCurrentEditableMeshes(),index=meshes.indexOf(selectedPartMesh);
 if(partsComponentSelect){partsComponentSelect.innerHTML="";meshes.forEach((item,i)=>{const option=document.createElement("option");option.value=String(i);option.textContent=item.name||("Component "+(i+1));partsComponentSelect.append(option);});partsComponentSelect.disabled=!meshes.length;if(index>=0)partsComponentSelect.value=String(index);}
 if(mesh&&!mesh.userData.modelEditRestTransform)mesh.userData.modelEditRestTransform={position:mesh.position.clone(),rotation:mesh.rotation.clone(),scale:mesh.scale.clone()};
 syncModelEditComponentOptions();syncPartTransformControls();syncControlCentreItemSize();
 if(mesh){const message="Selected "+(mesh.name||"component")+". Adjust its local position, orientation or scale.";partsMessage(message);const status=$("#model-edit-status");if(status&&activeSection!=="parts")status.textContent=message;}
}
function syncPartTransformControls(){
 if(!selectedPartMesh)return;
 for(const input of partsTransformInputs){
  const type=input.dataset.partTransform,axis=input.dataset.axis;
  const value=type==="position"?selectedPartMesh.position[axis]:type==="rotation"?THREE.MathUtils.radToDeg(selectedPartMesh.rotation[axis]):selectedPartMesh.scale[axis];
  input.value=String(THREE.MathUtils.clamp(value,Number(input.min),Number(input.max)));
  const output=$("#"+input.id+"-value");if(output)output.textContent=type==="rotation"?Math.round(value)+"°":value.toFixed(3);
 }
 for(const input of modelTransformInputs){
  const type=input.dataset.modelTransform,axis=input.dataset.axis;
  const value=type==="position"?selectedPartMesh.position[axis]:type==="rotation"?THREE.MathUtils.radToDeg(selectedPartMesh.rotation[axis]):selectedPartMesh.scale.x;
  input.value=String(THREE.MathUtils.clamp(value,Number(input.min),Number(input.max)));
  const output=$("#"+input.id+"-value");if(output)output.textContent=type==="rotation"?Math.round(value)+"°":type==="scale"?value.toFixed(2)+"×":value.toFixed(3);
 }
}
function refreshPartsEditor(){
 if(!partsTargetSelect)return;
 const root=getPartsRoot();
 if(!root){selectedPartMesh=null;selectPartsMesh(null);applyPartsVisibility();return;}
 applyPartsVisibility();
 const meshes=getCurrentEditableMeshes();
 if(selectedPartMesh&&!meshes.includes(selectedPartMesh))selectedPartMesh=null;
 selectPartsMesh(selectedPartMesh||meshes[0]||null);
 partsOverallScale.value=String(THREE.MathUtils.clamp(root.scale.x,.25,1.75));
 $("#parts-overall-scale-value").textContent=root.scale.x.toFixed(2)+"×";
 applyPartsVisibility();
}
function syncPartsEmptyState(){
 if(activeSection!=="parts")return;
 const target=partsTargetSelect?.value||"none",empty=target==="none",femaleSTL=target.startsWith("stl-female-"),assembly=target==="assembly";
 syncPartsMainModelSelector();
 const placeholder=$("#other-placeholder"),title=$("#other-title"),description=$("#other-description");
 canvas.style.display=empty?"none":"block";
 if(placeholder)placeholder.hidden=!empty;
 const bodyTarget=target==="male-body"||target==="female-body";
 const assemblyTools=$("#parts-assembly-tools");if(assemblyTools)assemblyTools.hidden=bodyTarget;
 const bodyComponentTools=$("#parts-body-component-tools");if(bodyComponentTools)bodyComponentTools.hidden=!bodyTarget;
 if(title)title.textContent=empty?"Parts & apparel · no object selected":assembly?"Standalone parts assembly · no body":target==="male-body"?"Male body · Parts & apparel":target==="female-body"?"Female body · Parts & apparel":femaleSTL?"Female part · Parts & apparel":"External anatomy · parts & apparel";
 if(description)description.textContent=empty?"Choose an object from “Visible item” to display it here. The model stays hidden until you make a selection.":assembly?"Only the selected hair, eyes, clothing and added parts are shown here. The full body model remains hidden.":bodyTarget?"Edit a protected copy of the selected body's skin components. The original source mesh and articulated rig are preserved.":femaleSTL?"The selected female STL component is shown by itself, separate from the main Female model.":"The selected component is shown by itself. Male-tab clothing and anatomy selections remain separate.";
 const viewLabel=$("#view-label"),viewHint=$("#view-hint");
 if(viewLabel)viewLabel.style.display=empty?"none":"";
 if(viewHint)viewHint.style.display=empty?"none":"";
 maleRoot.visible=assembly?partsPreviewSelection.sex==="male":target==="male-body"||target==="legacy-1"||target==="external";
 femaleRoot.visible=assembly?partsPreviewSelection.sex==="female":!empty&&target==="female-body";
 femalePartsRoot.visible=false;
 // The Parts workspace uses its own scene-level root for both sexes.
 partsSTLRoot.visible=!empty&&!assembly&&!partsBoneView&&target.startsWith("stl-");
 externalAnatomyRoot.visible=!empty&&!assembly&&target==="external"&&!partsBoneView;
 partsAssemblyRoot.visible=assembly&&!partsBoneView;
 if(empty)setStatus("Select an object to begin editing");
}
function syncLegacyPelvicSurfaceVisibility(){
 // The duplicate neutral pelvic mesh is excluded from male-skin.js at source.
 // Keep this compatibility hook for older call sites; it creates or displays
 // no additional pelvic geometry. The continuous body surface remains the
 // only source for this area.
}
function syncLegacyAttachmentParent(){
 const mount=maleRoot.userData.legacyPelvicMount;
 const partsOwnsLegacy=activeSection==="parts"&&partsTargetSelect?.value==="legacy-1";
 const parent=partsOwnsLegacy?maleRoot:mount;
 if(parent&&legacyAnatomyRoot.parent!==parent){parent.attach(legacyAnatomyRoot);legacyAnatomyRoot.updateMatrixWorld(true);}
}
function applyPartsVisibility(){
 if(activeSection!=="parts")return;
 syncLegacyAttachmentParent();
 const target=partsTargetSelect?.value||"none",legacySelected=target==="legacy-1",maleBody=target==="male-body",femaleBody=target==="female-body",femaleSTL=target.startsWith("stl-female-"),assembly=target==="assembly",previewSex=partsPreviewSelection.sex;
 maleRoot.visible=assembly?previewSex==="male":target==="male-body"||target==="legacy-1"||target==="external";
 femaleRoot.visible=femaleBody||(assembly&&previewSex==="female");
 femalePartsRoot.visible=false;
 partsAssemblyRoot.visible=assembly&&!partsBoneView;
 if(malePosingBody?.scene)malePosingBody.scene.visible=maleBody&&(maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1");
 maleOverlayVariant?.setVisible(maleBody&&maleBodyModelId==="male-overlay-v1");syncOverlayEditableCopies(maleOverlayVariant);syncBaseEditableCopies("male",maleBody&&maleBodyModelId==="base-male-v1");
 for(const [id,model] of maleStaticModels)model.scene.visible=maleBody&&id===maleBodyModelId;
 if(femalePosingBody?.scene)femalePosingBody.scene.visible=femaleBody&&(femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1");
 femaleOverlayVariant?.setVisible(femaleBody&&femaleBodyModelId==="female-overlay-v1");syncOverlayEditableCopies(femaleOverlayVariant);syncBaseEditableCopies("female",femaleBody&&femaleBodyModelId==="base-female-v1");
 for(const [id,model] of femaleStaticModels)model.scene.visible=femaleBody&&id===femaleBodyModelId;
 maleRoot.traverse(object=>{
  if(object.userData?.skinLayer){
   const isLegacy=object.userData?.legacyAnatomyPart===true;
   const isPosingBody=object.userData?.posingBody===true;
   const selectedMaleSkin=maleBodyModelId==="base-male-v1"||maleBodyModelId==="male-overlay-v1"?malePosingBody?.scene:maleStaticModels.get(maleBodyModelId)?.scene;
   const belongsToSelectedMaleSkin=selectedMaleSkin?.getObjectById(object.id)===object;
   object.visible=(maleBody&&isPosingBody&&belongsToSelectedMaleSkin&&object.visible&&!object.userData?.modelEditSourceHidden&&!object.userData?.overlaySourceHidden&&(!object.userData?.overlayVariant||(maleBodyModelId==="male-overlay-v1"&&(object.userData.overlayRegion==="limbs"||object.visible))))||(isLegacy&&legacySelected&&!partsBoneView&&!partsLegacyRemoved);
  }
  if(object.userData?.skeletonLayer)object.visible=false;
 });
 femaleRoot.traverse(object=>{if(object.userData?.skeletonLayer)object.visible=false;});
 if(femaleAppearance){const preview=assembly&&previewSex==="female";femaleAppearance.setVisible(preview&&(partsPreviewSelection.kind==="hair"||partsPreviewSelection.kind==="eyes"));femaleAppearance.setClothingVisible(preview&&partsPreviewSelection.kind==="clothing");}
 if(maleAppearance){const preview=assembly&&previewSex==="male";maleAppearance.setVisible(preview&&(partsPreviewSelection.kind==="hair"||partsPreviewSelection.kind==="eyes"));maleAppearance.setClothingVisible(preview&&partsPreviewSelection.kind==="clothing");}
 legacyAnatomyRoot.visible=target!=="none"&&!assembly&&legacySelected&&!partsBoneView&&!partsLegacyRemoved;
 partsSTLRoot.visible=target!=="none"&&!assembly&&!maleBody&&!femaleBody&&target.startsWith("stl-")&&!partsBoneView;
 externalAnatomyRoot.visible=target==="external"&&!partsBoneView;
  femalePartsRoot.visible=false;
 syncLegacyPelvicSurfaceVisibility();
}
function captureEraserState(mesh,includePaint=false){
 ensurePartsBase(mesh);
 const state={mesh,erased:[...mesh.userData.partsErasedFaces],hidden:[...(mesh.userData.partsHiddenFaces||[])]};
 if(includePaint){
  state.geometry=mesh.geometry.clone();
  state.baseGeometry=mesh.userData.partsBaseGeometry?.clone?.()||null;
  state.basePaintMask=mesh.userData.partsBasePaintMask?[...mesh.userData.partsBasePaintMask]:null;
  state.paintMask=mesh.userData.paintMask?[...mesh.userData.paintMask]:null;
  state.paintBaseTone=mesh.userData.paintBaseTone||null;
  state.lastPaintTone=mesh.userData.lastPaintTone||null;
  state.vertexColors=(Array.isArray(mesh.material)?mesh.material:[mesh.material]).map(material=>!!material?.vertexColors);
 }
 return state;
}
function restoreEraserState(state){
 if(!state?.mesh)return;
 state.mesh.userData.partsErasedFaces=new Set(state.erased);
 state.mesh.userData.partsHiddenFaces=new Set(state.hidden);
 if(state.geometry){
  state.mesh.geometry.dispose();state.mesh.geometry=state.geometry.clone();
  if(state.baseGeometry){state.mesh.userData.partsBaseGeometry?.dispose?.();state.mesh.userData.partsBaseGeometry=state.baseGeometry.clone();}
  if(state.basePaintMask)state.mesh.userData.partsBasePaintMask=new Uint8Array(state.basePaintMask);else delete state.mesh.userData.partsBasePaintMask;
  if(state.paintMask)state.mesh.userData.paintMask=new Uint8Array(state.paintMask);else delete state.mesh.userData.paintMask;
  if(state.paintBaseTone)state.mesh.userData.paintBaseTone=state.paintBaseTone;else delete state.mesh.userData.paintBaseTone;
  if(state.lastPaintTone)state.mesh.userData.lastPaintTone=state.lastPaintTone;else delete state.mesh.userData.lastPaintTone;
  (Array.isArray(state.mesh.material)?state.mesh.material:[state.mesh.material]).forEach((material,index)=>{if(material){material.vertexColors=!!state.vertexColors?.[index];material.needsUpdate=true;}});
  state.mesh.geometryNeedsUpdate=true;
 }else rebuildPartsGeometry(state.mesh);
 selectPartsMesh(state.mesh);
}
function pushEraserUndo(){
 if(!eraserStrokeSnapshot)return;
 eraserUndoStack.push(eraserStrokeSnapshot);if(eraserUndoStack.length>40)eraserUndoStack.shift();
 eraserRedoStack=[];eraserStrokeSnapshot=null;
}
function ensurePaintableMesh(mesh,baseTone){
 let geometry=mesh.geometry;
 if(geometry.index){
  const sourceIndex=geometry.index,oldMask=mesh.userData.paintMask;
  let expandedMask=null;
  if(oldMask&&oldMask.length===geometry.getAttribute("position").count){expandedMask=new Uint8Array(sourceIndex.count);for(let i=0;i<sourceIndex.count;i++)expandedMask[i]=oldMask[sourceIndex.getX(i)];}
  const expanded=geometry.toNonIndexed();geometry.dispose();mesh.geometry=geometry=expanded;
  if(expandedMask)mesh.userData.paintMask=expandedMask;
 }
 const position=geometry.getAttribute("position");
 if(!position)return null;
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 // Capture the source material colour before whitening the material for
 // vertex-colour painting. The brush tone is NOT the base surface colour:
 // using it here would recolour every vertex on the first local paint stroke.
 const sourceMaterial=materials.find(material=>material?.color);
 const originalBaseTone=mesh.userData.paintBaseTone||sourceMaterial?.color?.getStyle?.()||baseTone;
 let color=geometry.getAttribute("color");
 if(!color||color.itemSize<3){
  const tone=new THREE.Color(originalBaseTone),colors=new Uint8Array(position.count*3);
  for(let i=0;i<position.count;i++){colors[i*3]=Math.round(tone.r*255);colors[i*3+1]=Math.round(tone.g*255);colors[i*3+2]=Math.round(tone.b*255);}
  color=new THREE.Uint8BufferAttribute(colors,3,true);
  geometry.setAttribute("color",color);
 }else if(!(color.array instanceof Uint8Array&&color.itemSize===3&&color.normalized)){
  // Normalize existing vertex colours before the brush writes 8-bit RGB values.
  // Float attributes are already in 0..1; unnormalized integer attributes use
  // their storage range. This prevents 0..255 brush values corrupting float data.
  const source=color,colors=new Uint8Array(position.count*3);
  const signedInteger=source.array instanceof Int8Array||source.array instanceof Int16Array||source.array instanceof Int32Array;
  const integerScale=ArrayBuffer.isView(source.array)&&!(source.array instanceof Float32Array)&&!(source.array instanceof Float64Array)
   ?(signedInteger?(2**(8*source.array.BYTES_PER_ELEMENT-1))-1:(2**(8*source.array.BYTES_PER_ELEMENT))-1):1;
  for(let i=0;i<position.count;i++){
   const values=[source.getX(i),source.getY(i),source.getZ(i)];
   for(let channel=0;channel<3;channel++){
    const normalized=source.normalized?values[channel]:values[channel]/integerScale;
    colors[i*3+channel]=Math.round(THREE.MathUtils.clamp(normalized,0,1)*255);
   }
  }
  color=new THREE.Uint8BufferAttribute(colors,3,true);
  geometry.setAttribute("color",color);
 }
 for(const material of materials)if(material){
  material.vertexColors=true;
  material.color?.set("#ffffff");
  material.needsUpdate=true;
 }
 if(!mesh.userData.paintMask||mesh.userData.paintMask.length!==position.count)mesh.userData.paintMask=new Uint8Array(position.count);
 mesh.userData.paintBaseTone=originalBaseTone;
 return geometry;
}
let paintStrokeActive=false,paintStrokeMesh=null,paintStrokeSnapshot=null;
function paintPartsAt(event,singleFaceOnly=false){
 const meshes=getCurrentEditableMeshes();if(!meshes.length)return false;
 const ray=partsPointerRay(event);let hit=ray.intersectObjects(paintStrokeMesh?[paintStrokeMesh]:meshes,false)[0];
 // iOS Safari can miss ray intersections on animated/skinned surfaces. Use the
 // nearest projected triangle as a touch-safe fallback, matching the eraser.
 if(!hit){
  const rect=canvas.getBoundingClientRect();camera.updateMatrixWorld(true);
  let nearest=null,nearestPixels=Infinity;
  for(const mesh of meshes){
   const geometry=mesh.geometry,position=geometry?.getAttribute("position"),index=geometry?.getIndex();if(!position)continue;
   mesh.updateWorldMatrix(true,false);const faceCount=(index?.count||position.count)/3,stride=Math.max(1,Math.ceil(faceCount/1800));
   const vertexAt=(face,corner)=>index?index.getX(face*3+corner):face*3+corner;
   for(let face=0;face<faceCount;face+=stride){
    const point=new THREE.Vector3();
    for(let corner=0;corner<3;corner++){const vertex=vertexAt(face,corner);point.add(mesh.getVertexPosition?mesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex));}
    point.multiplyScalar(1/3);mesh.localToWorld(point);const projected=point.clone().project(camera);
    const x=rect.left+(projected.x+1)*rect.width/2,y=rect.top+(1-projected.y)*rect.height/2,pixels=Math.hypot(x-event.clientX,y-event.clientY);
    if(pixels<nearestPixels){nearestPixels=pixels;nearest={object:mesh,faceIndex:face,point};}
   }
  }
  if(nearest&&nearestPixels<=34)hit=nearest;
 }
 if(!hit)return false;
 const mesh=hit.object,sex=activeSection==="female"?"female":activeSection==="male"?"male":partsTargetSelect.value==="female-body"?"female":"male";
 const appearanceState=activeSection==="parts"?window.__optimumAppearance?.partsState?.():window.__optimumAppearance?.state?.();
 const controlPaintColour=$("#control-paint-colour"),wheelWasSelected=controlPaintColour?.dataset.userSelected==="true",controlTone=wheelWasSelected?controlPaintColour.value:(controlPaintColour?.value!=="#c9917c"?controlPaintColour.value:null),tone=controlTone||window.__optimumUniversalPaintTone||appearanceState?.[sex]?.skinTone||controlPaintColour?.value||(sex==="female"?"#d9a18d":"#c9917c"),toneColor=new THREE.Color(tone);
 if(singleFaceOnly){paintStrokeSnapshot=captureEraserState(mesh,true);}
 else if(paintStrokeActive&&!paintStrokeSnapshot){paintStrokeSnapshot=captureEraserState(mesh,true);}
 const geometry=ensurePaintableMesh(mesh,tone),position=geometry.getAttribute("position"),color=geometry.getAttribute("color"),mask=mesh.userData.paintMask;mesh.userData.lastPaintTone=tone;
 if(paintStrokeActive&&!paintStrokeMesh)paintStrokeMesh=mesh;
 mesh.updateWorldMatrix(true,false);const meshWorld=mesh.matrixWorld,center=hit.point.clone(),radius=Number($("#parts-paint-brush")?.value||.025),hitFace=Number.isInteger(hit.faceIndex)?hit.faceIndex:-1;
 const index=geometry.getIndex(),faceCount=index?index.count/3:position.count/3;
 const faceVertices=face=>{const first=face*3;return index?[index.getX(first),index.getX(first+1),index.getX(first+2)]:[first,first+1,first+2];};
 let changed=0,nearestFace=-1,nearestDistance=Infinity;
 const baseGeometry=mesh.userData.partsBaseGeometry,basePosition=baseGeometry?.getAttribute("position");
 let baseColor=baseGeometry?.getAttribute("color");
 if(basePosition&&(!baseColor||!(baseColor.array instanceof Uint8Array&&baseColor.itemSize===3&&baseColor.normalized))){
  const source=baseColor,baseColors=new Uint8Array(basePosition.count*3),signedInteger=source?.array instanceof Int8Array||source?.array instanceof Int16Array||source?.array instanceof Int32Array,integerScale=source&&ArrayBuffer.isView(source.array)&&!(source.array instanceof Float32Array)&&!(source.array instanceof Float64Array)?(signedInteger?(2**(8*source.array.BYTES_PER_ELEMENT-1))-1:(2**(8*source.array.BYTES_PER_ELEMENT))-1):1;
  for(let i=0;i<basePosition.count;i++)for(let channel=0;channel<3;channel++){
   const value=source?(channel===0?source.getX(i):channel===1?source.getY(i):source.getZ(i)):channel===0?toneColor.r:channel===1?toneColor.g:toneColor.b;
   const normalized=source?(source.normalized?value:value/integerScale):value;
   baseColors[i*3+channel]=Math.round(THREE.MathUtils.clamp(normalized,0,1)*255);
  }
  baseColor=new THREE.Uint8BufferAttribute(baseColors,3,true);baseGeometry.setAttribute("color",baseColor);
 }
 const baseMask=mesh.userData.partsBasePaintMask;
 const paintFace=face=>{
  for(const vertex of faceVertices(face)){color.array[vertex*3]=Math.round(toneColor.r*255);color.array[vertex*3+1]=Math.round(toneColor.g*255);color.array[vertex*3+2]=Math.round(toneColor.b*255);mask[vertex]=1;}
  const baseFace=mesh.userData.partsCurrentFaceMap?.[face]??face;
  if(baseColor&&baseMask){for(let corner=0;corner<3;corner++){const vertex=baseFace*3+corner;if(vertex>=basePosition.count)continue;baseColor.array[vertex*3]=Math.round(toneColor.r*255);baseColor.array[vertex*3+1]=Math.round(toneColor.g*255);baseColor.array[vertex*3+2]=Math.round(toneColor.b*255);baseMask[vertex]=1;}baseColor.needsUpdate=true;}
  changed++;mesh.userData.lastPaintFace=face;
 };
 for(let face=0;face<faceCount;face++){
  const vertices=faceVertices(face),centroid=new THREE.Vector3();
  for(const vertex of vertices)centroid.add(mesh.getVertexPosition?mesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex));
  centroid.multiplyScalar(1/3).applyMatrix4(meshWorld);
  const distance=centroid.distanceTo(center);
  if(distance<nearestDistance){nearestDistance=distance;nearestFace=face;}
  if(singleFaceOnly&&face!==hitFace)continue;
  if(!singleFaceOnly&&face!==hitFace&&distance>radius)continue;
  paintFace(face);
 }
 if(!changed&&nearestFace>=0)paintFace(nearestFace);
 if(changed){
  color.needsUpdate=true;$("#parts-paint-status").textContent="Painted "+changed+" surface triangles using "+tone+".";selectPartsMesh(mesh);
  if(singleFaceOnly&&paintStrokeSnapshot){eraserUndoStack.push(paintStrokeSnapshot);if(eraserUndoStack.length>40)eraserUndoStack.shift();eraserRedoStack=[];paintStrokeSnapshot=null;}
 }
 return changed>0;
}
function selectSurfaceAt(event){
 const meshes=getCurrentEditableMeshes();if(!meshes.length)return false;
 const hit=partsPointerRay(event).intersectObjects(meshes,false)[0];if(!hit)return false;
 const mesh=hit.object;ensurePartsBase(mesh);
 if(surfaceSelection.mesh&&surfaceSelection.mesh!==mesh){clearSurfaceSelectionOverlay();surfaceSelection={mesh,faces:new Set()};}
 if(!surfaceSelection.mesh)surfaceSelection.mesh=mesh;
 const base=mesh.userData.partsBaseGeometry,position=base.getAttribute("position");
 const currentFace=Number.isInteger(hit.faceIndex)?hit.faceIndex:-1;
 const baseFace=currentFace>=0?(mesh.userData.partsCurrentFaceMap?.[currentFace]??currentFace):-1;
 const radius=Number($("#parts-extract-brush")?.value||.025);
 const center=hit.point.clone();mesh.updateWorldMatrix(true,false);
 let added=0;
 for(let face=0;face<position.count/3;face++){
  if(mesh.userData.partsErasedFaces?.has(face)||mesh.userData.partsHiddenFaces?.has(face))continue;
  const centroid=new THREE.Vector3().fromBufferAttribute(position,face*3)
   .add(new THREE.Vector3().fromBufferAttribute(position,face*3+1))
   .add(new THREE.Vector3().fromBufferAttribute(position,face*3+2)).multiplyScalar(1/3);
  mesh.localToWorld(centroid);
  if(face===baseFace||centroid.distanceTo(center)<=radius){if(!surfaceSelection.faces.has(face)){surfaceSelection.faces.add(face);added++;}}
 }
 refreshSurfaceSelectionOverlay();
 const status=$("#parts-extract-status");
 if(status)status.textContent=surfaceSelection.faces.size+" triangles selected on "+(mesh.name||"body surface")+". Highlighted area is ready to extract.";
 return added>0;
}
function extractSelectedSurface(){
 const source=surfaceSelection.mesh,faces=[...surfaceSelection.faces].sort((a,b)=>a-b);
 if(!source||!faces.length){partsMessage("Brush over a body surface first to select the area you want to extract.");return false;}
 if(!source.isSkinnedMesh||!source.skeleton){partsMessage("This surface is not attached to an articulated skeleton, so it cannot be extracted as a rigged part.");return false;}
 ensurePartsBase(source);
 const base=source.userData.partsBaseGeometry,position=base.getAttribute("position"),indices=[];
 for(const face of faces){if(!Number.isInteger(face)||face<0||face>=position.count/3)throw new Error("The selected surface contains an invalid triangle.");indices.push(face*3,face*3+1,face*3+2);}
 const geometry=new THREE.BufferGeometry();
 const copySelectedAttribute=(attribute)=>{
  const sourceArray=attribute.array,ArrayType=sourceArray.constructor;
  const extractedArray=new ArrayType(faces.length*3*attribute.itemSize);
  let cursor=0;
  for(const face of faces)for(let vertex=0;vertex<3;vertex++){
   const sourceOffset=(face*3+vertex)*attribute.itemSize;
   for(let component=0;component<attribute.itemSize;component++)extractedArray[cursor++]=sourceArray[sourceOffset+component];
  }
  return new THREE.BufferAttribute(extractedArray,attribute.itemSize,attribute.normalized);
 };
 for(const [key,attribute] of Object.entries(base.attributes))geometry.setAttribute(key,copySelectedAttribute(attribute));
 // Preserve morph targets as well as skin weights so extracted surfaces remain
 // compatible with animated/deforming source meshes.
 geometry.morphTargetsRelative=base.morphTargetsRelative;
 for(const [key,attributes] of Object.entries(base.morphAttributes||{}))geometry.morphAttributes[key]=attributes.map(copySelectedAttribute);
 // A skinned source can use several materials. Rebuild contiguous material
 // groups in the extracted triangle order instead of silently rendering every
 // selected triangle with material slot zero.
 geometry.clearGroups();
 let groupStart=0,groupMaterial=null;
 faces.forEach((face,outputFace)=>{
  const sourceOffset=face*3;
  const sourceGroup=base.groups.find(group=>sourceOffset>=group.start&&sourceOffset<group.start+group.count);
  const materialIndex=sourceGroup?.materialIndex??0;
  if(groupMaterial===null)groupMaterial=materialIndex;
  else if(materialIndex!==groupMaterial){
   geometry.addGroup(groupStart,outputFace*3-groupStart,groupMaterial);
   groupStart=outputFace*3;groupMaterial=materialIndex;
  }
 });
 if(faces.length)geometry.addGroup(groupStart,faces.length*3-groupStart,groupMaterial??0);
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const material=Array.isArray(source.material)?source.material.map(item=>item.clone()):source.material.clone();
 const extracted=source.clone(false);extracted.geometry=geometry;extracted.material=material;
 extracted.name=(source.name||"Body surface")+" · Extracted "+new Date().toISOString().slice(0,10);
 extracted.bind(source.skeleton,source.bindMatrix);
 extracted.position.copy(source.position);extracted.quaternion.copy(source.quaternion);extracted.scale.copy(source.scale);
 extracted.userData={...source.userData,modelEditCopy:true,modelEditSourceHidden:false,extractedSurface:true,rigSourceMeshName:source.name,
  partsBaseGeometry:geometry.clone(),partsErasedFaces:new Set(),partsHiddenFaces:new Set(),
  partsCurrentFaceMap:Array.from({length:faces.length},(_,index)=>index)};
 source.parent?.add(extracted);extracted.updateMatrixWorld(true);
 clearSurfaceSelectionOverlay();surfaceSelection={mesh:null,faces:new Set()};
 selectPartsMesh(extracted);refreshPartsEditor();populateCombineSelect();
 const status=$("#parts-extract-status");if(status)status.textContent="Extracted "+faces.length+" triangles as a separate articulated part. You can rename and save it below.";
 partsMessage("Created a separate skinned part with its original rig connection. The source body was left unchanged.");
 return true;
}
function deleteSingleTriangleAt(event){
 const meshes=getCurrentEditableMeshes();if(!meshes.length)return false;
 const hit=partsPointerRay(event).intersectObjects(meshes,false)[0];if(!hit||!Number.isInteger(hit.faceIndex))return false;
 const mesh=hit.object;ensurePartsBase(mesh);
 const currentFace=hit.faceIndex,baseFace=mesh.userData.partsCurrentFaceMap?.[currentFace]??currentFace;
 const erased=mesh.userData.partsErasedFaces;
 if(baseFace<0||baseFace>=mesh.userData.partsBaseGeometry.getAttribute("position").count/3||erased.has(baseFace))return false;
 const snapshot=captureEraserState(mesh);erased.add(baseFace);
 rebuildPartsGeometry(mesh);selectPartsMesh(mesh);
 eraserUndoStack.push(snapshot);if(eraserUndoStack.length>40)eraserUndoStack.shift();eraserRedoStack=[];
 const message="Deleted exactly one triangle from "+(mesh.name||"the selected surface")+". Use Undo to restore it.";
 if(activeSection==="parts")partsMessage(message);else if($("#model-eraser-status"))$("#model-eraser-status").textContent=message;
 return true;
}
function erasePartsAt(event){
 const meshes=getCurrentEditableMeshes();
 const rect=canvas.getBoundingClientRect(),pointer=new THREE.Vector2(((event.clientX-rect.left)/rect.width)*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
 const raycaster=new THREE.Raycaster();camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);raycaster.setFromCamera(pointer,camera);
 let hit=meshes.length?raycaster.intersectObjects(eraserStrokeMesh?[eraserStrokeMesh]:meshes,false)[0]:null;
 // Some mobile/browser combinations miss the raycast for skinned meshes even
 // when the pointer is placed on a point projected from that exact surface.
 // Fall back to the nearest projected triangle centroid on the selected mesh.
 if(!hit&&!eraserStrokeMesh&&selectedPartMesh&&meshes.includes(selectedPartMesh)){
  const mesh=selectedPartMesh,geometry=mesh.geometry,position=geometry?.getAttribute("position"),index=geometry?.getIndex();
  if(position){
   mesh.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);
   const faceCount=(index?.count||position.count)/3;let nearest=null,nearestPixels=Infinity;
   const stride=Math.max(1,Math.floor(faceCount/2400));
   const readVertex=vertex=>mesh.getVertexPosition?mesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex);
   for(let face=0;face<faceCount;face+=stride){
    const a=index?index.getX(face*3):face*3,b=index?index.getX(face*3+1):face*3+1,c=index?index.getX(face*3+2):face*3+2;
    const point=readVertex(a).add(readVertex(b)).add(readVertex(c)).multiplyScalar(1/3);
    mesh.localToWorld(point);const projected=point.clone().project(camera);
    const x=rect.left+(projected.x+1)*rect.width/2,y=rect.top+(1-projected.y)*rect.height/2;
    const pixels=Math.hypot(x-event.clientX,y-event.clientY);
    if(pixels<nearestPixels){nearestPixels=pixels;nearest={object:mesh,faceIndex:face,point};}
   }
   if(nearest&&nearestPixels<=28)hit=nearest;
  }
 }
 window.__optimumEraserDebug={section:activeSection,tool:activeSection==="parts"?partsTool:modelEditTool,rotateView:eraserRotateView,meshCount:meshes.length,canvasRect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},pointer:{x:event.clientX,y:event.clientY},hit:!!hit,hitName:hit?.object?.name||null,faceIndex:hit?.faceIndex??null,fallback:!!hit&&!hit.distance};
 if(!hit)return false;
 const mesh=hit.object;if(eraserStrokeActive&&!eraserStrokeMesh)eraserStrokeMesh=mesh;ensurePartsBase(mesh);const hitCurrentFace=Number.isInteger(hit.faceIndex)?hit.faceIndex:-1,hitBaseFace=hitCurrentFace>=0?(mesh.userData.partsCurrentFaceMap?.[hitCurrentFace]??hitCurrentFace):-1;
 if(!eraserStrokeSnapshot)eraserStrokeSnapshot=captureEraserState(mesh);
 const base=mesh.userData.partsBaseGeometry,position=base.getAttribute("position");
 const erased=mesh.userData.partsErasedFaces,hidden=mesh.userData.partsHiddenFaces;
 mesh.updateWorldMatrix(true,false);const center=hit.point.clone(),brushInput=activeSection==="parts"?eraserBrush:$("#model-eraser-brush"),radius=Number(brushInput?.value||partsBrush?.value||.012);
 let changed=0;
 const mirrored=center.clone();mirrored.x=-mirrored.x;
 let effectiveHitFace=hitBaseFace;
 if(effectiveHitFace<0){
  let nearestDistance=Infinity;
  for(let face=0;face<position.count/3;face++){
   if(erased.has(face)||hidden.has(face))continue;
   const centroid=new THREE.Vector3().fromBufferAttribute(position,face*3)
    .add(new THREE.Vector3().fromBufferAttribute(position,face*3+1))
    .add(new THREE.Vector3().fromBufferAttribute(position,face*3+2)).multiplyScalar(1/3);
   mesh.localToWorld(centroid);const distance=centroid.distanceToSquared(center);
   if(distance<nearestDistance){nearestDistance=distance;effectiveHitFace=face;}
  }
 }
 for(let face=0;face<position.count/3;face++){
  if(erased.has(face)||hidden.has(face))continue;
  const centroid=new THREE.Vector3()
   .fromBufferAttribute(position,face*3)
   .add(new THREE.Vector3().fromBufferAttribute(position,face*3+1))
   .add(new THREE.Vector3().fromBufferAttribute(position,face*3+2)).multiplyScalar(1/3);
  mesh.localToWorld(centroid);
  const inside=face===effectiveHitFace||centroid.distanceTo(center)<=radius;
  const mirrorInside=eraserSymmetry&&centroid.distanceTo(mirrored)<=radius;
  if(inside||mirrorInside){
   if(eraserMode==="hide")hidden.add(face);else erased.add(face);
   changed++;
  }
 }
 const message=changed?(eraserMode==="hide"?"Temporarily hid ":"Removed ")+changed+" nearby surface triangles from "+(mesh.name||"the selected item")+".":"No surface triangles fell inside the eraser radius. Increase brush size and try again.";
 if(changed){rebuildPartsGeometry(mesh);selectPartsMesh(mesh);}
 if(activeSection==="parts")partsMessage(message);else if($("#model-eraser-status"))$("#model-eraser-status").textContent=message;
 return true;
}
let partsDragState=null;
function partsPointerRay(event){
 const rect=canvas.getBoundingClientRect(),pointer=new THREE.Vector2(((event.clientX-rect.left)/rect.width)*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
 camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
 const raycaster=new THREE.Raycaster();raycaster.setFromCamera(pointer,camera);return raycaster;
}
function handlePartsPointerDown(event){
 if(selectItemMode)return;
 const modelMode=(activeSection==="male"||activeSection==="female")&&activeLayer==="skin";
 if(modelMode&&attachedPartMeshes[activeSection]?.length){
  if(rotateObjectMode)return;
  const candidates=attachedPartSelection?[attachedPartSelection]:attachedPartMeshes[activeSection],hit=partsPointerRay(event).intersectObjects(candidates.filter(Boolean),true).find(item=>item.object.isMesh);
  if(attachedPartSelection){
   if(hit&&hit.object===attachedPartSelection){event.preventDefault();event.stopImmediatePropagation();const normal=camera.getWorldDirection(new THREE.Vector3()).normalize(),mesh=attachedPartSelection;partsDragState={mesh,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),offset:hit.point.clone().sub(mesh.getWorldPosition(new THREE.Vector3())),legacyTarget:false};try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}canvas.style.cursor="grabbing";}
   event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(hit){event.preventDefault();event.stopImmediatePropagation();setAttachedPartSelection(hit.object);const normal=camera.getWorldDirection(new THREE.Vector3()).normalize(),mesh=hit.object;partsDragState={mesh,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),offset:hit.point.clone().sub(mesh.getWorldPosition(new THREE.Vector3())),legacyTarget:false};try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}canvas.style.cursor="grabbing";return;}
 }
 const tool=activeSection==="parts"?partsTool:modelMode?modelEditTool:"off";
 if(!["select","erase","move","paint","paint-face","extract","delete-face"].includes(tool))return;
 if(tool==="extract"){event.preventDefault();event.stopImmediatePropagation();surfaceSelectStrokeActive=true;try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}selectSurfaceAt(event);return;}
 if(tool==="paint"||tool==="paint-face"){
  event.preventDefault();event.stopImmediatePropagation();
  if(tool==="paint-face"){paintPartsAt(event,true);return;}
  paintStrokeActive=true;paintStrokeMesh=null;paintStrokeSnapshot=null;try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}paintPartsAt(event);return;
 }
 if(tool==="delete-face"){event.preventDefault();event.stopImmediatePropagation();deleteSingleTriangleAt(event);return;}
  if(tool==="erase"){if(eraserRotateView)return;event.preventDefault();event.stopImmediatePropagation();eraserStrokeActive=true;eraserStrokeSnapshot=null;eraserStrokeMesh=null;try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}erasePartsAt(event);return;}
 const editableMeshes=getCurrentEditableMeshes(),legacyMeshes=activeSection==="male"&&legacyAnatomyRoot.visible?getPartsMeshes(legacyAnatomyRoot):[];
 const hit=partsPointerRay(event).intersectObjects([...legacyMeshes,...editableMeshes],false)[0];
 if(hit){
  event.preventDefault();event.stopImmediatePropagation();selectPartsMesh(hit.object);
  if(tool==="move"){
   const normal=camera.getWorldDirection(new THREE.Vector3()).normalize();
   const legacyTarget=activeSection==="male"&&hit.object.userData?.legacyAnatomyPart===true;
   const dragObject=legacyTarget?legacyAnatomyRoot:hit.object;
   partsDragState={mesh:dragObject,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),offset:hit.point.clone().sub(dragObject.getWorldPosition(new THREE.Vector3())),legacyTarget};
   if(legacyTarget&&$("#model-edit-status"))$("#model-edit-status").textContent="Legacy 1 selected · drag to reposition the complete component.";
   try{canvas.setPointerCapture?.(event.pointerId);}catch(_){}canvas.style.cursor="grabbing";
  }
 }
}
function moveSelectedPart(event){
 const modelMode=(activeSection==="male"||activeSection==="female")&&activeLayer==="skin";
 if(activeSection!=="parts"&&!modelMode)return;
 if(surfaceSelectStrokeActive){event.preventDefault();event.stopImmediatePropagation();selectSurfaceAt(event);return;}
 if(eraserStrokeActive){event.preventDefault();event.stopImmediatePropagation();erasePartsAt(event);return;}
 if(paintStrokeActive){event.preventDefault();event.stopImmediatePropagation();paintPartsAt(event);return;}
 if(!partsDragState)return;
 event.preventDefault();event.stopImmediatePropagation();
 const point=partsPointerRay(event).ray.intersectPlane(partsDragState.plane,new THREE.Vector3());if(!point)return;
 const worldPosition=point.clone().sub(partsDragState.offset),local=partsDragState.mesh.parent.worldToLocal(worldPosition);
 partsDragState.mesh.position.copy(local);if(!partsDragState.legacyTarget)syncPartTransformControls();
}
function endSelectedPartMove(){surfaceSelectStrokeActive=false;if(eraserStrokeActive){eraserStrokeActive=false;pushEraserUndo();eraserStrokeMesh=null;}if(paintStrokeActive){paintStrokeActive=false;paintStrokeMesh=null;if(paintStrokeSnapshot){eraserUndoStack.push(paintStrokeSnapshot);if(eraserUndoStack.length>40)eraserUndoStack.shift();eraserRedoStack=[];paintStrokeSnapshot=null;}}if(partsDragState){partsDragState=null;canvas.style.cursor="grab";}}
canvas.addEventListener("pointerdown",handlePartsPointerDown,true);
canvas.addEventListener("pointermove",moveSelectedPart,true);
canvas.addEventListener("pointerup",endSelectedPartMove,true);
canvas.addEventListener("pointercancel",endSelectedPartMove,true);
let maleAppearanceDrag=null;
function beginMaleAppearanceDrag(event){
 if(selectItemMode||rotateObjectMode||activeSection!=="male"||!maleAppearance?.roots)return;
 const roots=[maleAppearance.roots.hair,maleAppearance.roots.eyes,maleAppearance.roots.clothing,maleSTLRoot,externalAnatomyRoot,legacyAnatomyRoot].filter(root=>root?.visible);
 const ray=partsPointerRay(event),hit=ray.intersectObjects(roots,true)[0];if(!hit)return;
 let selected=hit.object;
 while(selected.parent&&!roots.includes(selected))selected=selected.parent;
 if(!roots.includes(selected)&&selected.parent===maleAppearance.roots.clothing)selected=selected.parent;
 if(!roots.includes(selected)&&selected.parent?.parent===maleAppearance.roots.clothing)selected=selected.parent;
 if(!roots.includes(selected)&&selected.parent!==maleAppearance.roots.clothing)return;
 if(selected===maleAppearance.roots.clothing){
  let item=hit.object;while(item.parent&&item.parent!==maleAppearance.roots.clothing)item=item.parent;
  if(item.parent===maleAppearance.roots.clothing)selected=item;
 }
 event.preventDefault();event.stopImmediatePropagation();
 const point=hit.point.clone(),normal=camera.getWorldDirection(new THREE.Vector3()).normalize();
 maleAppearanceDrag={object:selected,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,point),offset:point.sub(selected.getWorldPosition(new THREE.Vector3()))};
 canvas.setPointerCapture?.(event.pointerId);canvas.style.cursor="grabbing";
 setStatus("Selected "+(selected.name||"male model component")+" · drag to position");
}
function moveMaleAppearanceDrag(event){
 if(!maleAppearanceDrag||activeSection!=="male")return;
 event.preventDefault();event.stopImmediatePropagation();
 const point=partsPointerRay(event).ray.intersectPlane(maleAppearanceDrag.plane,new THREE.Vector3());if(!point)return;
 const world=point.sub(maleAppearanceDrag.offset),local=maleAppearanceDrag.object.parent.worldToLocal(world);
 maleAppearanceDrag.object.position.copy(local);
}
function endMaleAppearanceDrag(){if(maleAppearanceDrag){maleAppearanceDrag=null;canvas.style.cursor="grab";}}
canvas.addEventListener("pointerdown",beginMaleAppearanceDrag,true);
canvas.addEventListener("pointermove",moveMaleAppearanceDrag,true);
canvas.addEventListener("pointerup",endMaleAppearanceDrag,true);
canvas.addEventListener("pointercancel",endMaleAppearanceDrag,true);
function readPartsSaves(){try{const value=JSON.parse(localStorage.getItem(partsSavesKey)||"[]");return Array.isArray(value)?value:[];}catch(_){return[];}}
function populatePartsSaves(){
 if(!partsSavedSelect)return;const saves=readPartsSaves();partsSavedSelect.innerHTML="";
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent=saves.length?"Choose saved version":"No saved versions yet";partsSavedSelect.append(placeholder);
 saves.forEach((save,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=save.name;partsSavedSelect.append(option);});
}
function capturePartsPaint(mesh){
 ensurePartsBase(mesh);
 const base=mesh.userData.partsBaseGeometry,position=base?.getAttribute("position"),color=base?.getAttribute("color"),mask=mesh.userData.partsBasePaintMask,paintOverrides=[];
 if(position&&color&&mask)for(let face=0;face<Math.floor(position.count/3);face++){
  const first=face*3;if(!mask[first]&&!mask[first+1]&&!mask[first+2])continue;
  paintOverrides.push([face,...Array.from({length:3},(_,corner)=>{const vertex=first+corner;return[Math.round(color.getX(vertex)*255),Math.round(color.getY(vertex)*255),Math.round(color.getZ(vertex)*255)];}).flat()]);
 }
 return{paintBaseTone:mesh.userData.paintBaseTone||null,paintOverrides};
}
function restorePartsPaint(mesh,data){
 ensurePartsBase(mesh);
 const base=mesh.userData.partsBaseGeometry,position=base?.getAttribute("position");if(!position)return;
 const tone=new THREE.Color(data?.paintBaseTone||mesh.userData.paintBaseTone||"#c9917c"),colors=new Uint8Array(position.count*3),mask=new Uint8Array(position.count);
 for(let vertex=0;vertex<position.count;vertex++){colors[vertex*3]=Math.round(tone.r*255);colors[vertex*3+1]=Math.round(tone.g*255);colors[vertex*3+2]=Math.round(tone.b*255);}
 for(const entry of data?.paintOverrides||[]){
  if(!Array.isArray(entry)||entry.length!==10||!Number.isInteger(entry[0])||entry[0]<0||entry[0]*3+2>=position.count||!entry.slice(1).every(value=>Number.isInteger(value)&&value>=0&&value<=255))continue;
  const first=entry[0]*3;for(let corner=0;corner<3;corner++){const vertex=first+corner,offset=1+corner*3;colors[vertex*3]=entry[offset];colors[vertex*3+1]=entry[offset+1];colors[vertex*3+2]=entry[offset+2];mask[vertex]=1;}
 }
 if((data?.paintOverrides||[]).length)base.setAttribute("color",new THREE.Uint8BufferAttribute(colors,3,true));
 else if(base.getAttribute("color")&&mesh.userData.paintBaseTone){const baseColor=base.getAttribute("color");for(let vertex=0;vertex<position.count;vertex++)if(mesh.userData.partsBasePaintMask?.[vertex]){baseColor.setXYZ(vertex,tone.r,tone.g,tone.b);}baseColor.needsUpdate=true;}
 mesh.userData.partsBasePaintMask=mask;mesh.userData.paintMask=new Uint8Array(mask);mesh.userData.paintBaseTone=data?.paintBaseTone||mesh.userData.paintBaseTone||tone.getStyle();
 const hasVertexColors=!!base.getAttribute("color"),materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];for(const material of materials)if(material){material.vertexColors=hasVertexColors;if(hasVertexColors)material.color?.set("#ffffff");material.needsUpdate=true;}
}
function capturePartsState(name){
 const root=getPartsRoot(),meshes=getPartsMeshes(root);
 return{version:3,name,target:partsTargetSelect.value,selectedMeshIndex:meshes.indexOf(selectedPartMesh),preset:externalAnatomySelect.value,rootPosition:root.position.toArray(),rootRotation:root.rotation.toArray(),rootScale:root.scale.toArray(),joints:malePivots.all.map(p=>({name:p.name,rotation:p.rotation.toArray()})),meshes:meshes.map((mesh,index)=>{
  ensurePartsBase(mesh);return{index,name:mesh.name,position:mesh.position.toArray(),rotation:mesh.rotation.toArray(),scale:mesh.scale.toArray(),erased:[...mesh.userData.partsErasedFaces],...capturePartsPaint(mesh)};
 })};
}
function createSavedEditAssemblyItem(save,sourceRoot,sourceMeshes){
 const index=Number.isInteger(save?.selectedMeshIndex)?save.selectedMeshIndex:0,data=(save?.meshes||[]).find(item=>item.index===index),source=sourceMeshes[index];
 if(!source||!data)return null;
 source.updateWorldMatrix(true,false);sourceRoot.updateWorldMatrix(true,false);
 const relativeMatrix=sourceRoot.matrixWorld.clone().invert().multiply(source.matrixWorld);
 const savedPosition=new THREE.Vector3(...(save.rootPosition||[0,0,0])),savedRotation=new THREE.Euler(...(save.rootRotation||[0,0,0])),savedScale=new THREE.Vector3(...(save.rootScale||[1,1,1]));
 const savedRootMatrix=new THREE.Matrix4().compose(savedPosition,new THREE.Quaternion().setFromEuler(savedRotation),savedScale);
 sourceRoot.parent?.updateWorldMatrix(true,false);
 const parentMatrix=sourceRoot.parent?.matrixWorld?.clone()||new THREE.Matrix4();
 const geometry=(source.userData?.partsBaseGeometry||source.geometry).clone();
 if(source.isSkinnedMesh){
  const position=geometry.getAttribute("position"),vertex=new THREE.Vector3();
  if(position)for(let i=0;i<position.count;i++){vertex.fromBufferAttribute(position,i);source.applyBoneTransform(i,vertex);position.setXYZ(i,vertex.x,vertex.y,vertex.z);}
  if(position)position.needsUpdate=true;geometry.computeVertexNormals();
 }
 geometry.applyMatrix4(parentMatrix.multiply(savedRootMatrix).multiply(relativeMatrix));
 const material=Array.isArray(source.material)?source.material.map(item=>item.clone()):source.material?.clone();
 const mesh=new THREE.Mesh(geometry,material);
 mesh.name=save.name||source.name||"Saved edited part";
 mesh.userData={...source.userData,partsBaseGeometry:geometry.clone(),partsBasePaintMask:source.userData?.partsBasePaintMask?.slice?.()||null,partsErasedFaces:new Set(data.erased||[]),userAddedPart:true,savedEditCopy:true};
 mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.set(1,1,1);
 ensurePartsBase(mesh);mesh.userData.partsErasedFaces=new Set(data.erased||[]);
 restorePartsPaint(mesh,data);rebuildPartsGeometry(mesh);
 mesh.castShadow=true;mesh.receiveShadow=true;
 return mesh;
}
function savePartsVersion(){
 if(!getPartsRoot()){partsMessage("Select an object before saving an edited version.");return;}
 const name=partsSaveName.value.trim();if(!name){partsMessage("Enter a name before saving this edited version.");partsSaveName.focus();return;}
 try{const saves=readPartsSaves(),existing=saves.findIndex(item=>item.name.toLowerCase()===name.toLowerCase()&&item.target===partsTargetSelect.value),saveIndex=existing>=0?existing:saves.length;
  const payload=capturePartsState(name);payload.category=partsNewPartCategory?.value||"body-parts";if(existing>=0)saves[existing]=payload;else saves.push(payload);
  localStorage.setItem(partsSavesKey,JSON.stringify(saves));populatePartsSaves();partsSavedSelect.value=String(saveIndex);window.dispatchEvent(new Event("optimum-created-parts-updated"));partsMessage("Saved “"+name+"” as an editable version on this device.");}
 catch(error){partsMessage("Could not save this version in browser storage: "+(error?.message||String(error)));}
}
function loadPartsVersion(){
 const index=Number(partsSavedSelect.value),save=readPartsSaves()[index];if(!save)return;
 if(save.target!==partsTargetSelect.value||partsTargetSelect.value==="none"){partsMessage("Choose the matching edit target before loading this saved version.");return;}
 if(save.target==="external"){
  if(externalAnatomySelect.value==="legacy-1"){externalAnatomySelect.value="none";legacyAnatomyRoot.visible=false;externalAnatomyAttached=false;}
  if(!externalAnatomyRoot.children.length)buildExternalAnatomy(THREE,externalAnatomyRoot,"rest-medium");
  externalAnatomyRoot.visible=true;externalAnatomyAttached=false;
 }
 const root=getPartsRoot();if(!root)return;root.position.fromArray(save.rootPosition||root.position.toArray());root.rotation.fromArray(save.rootRotation||[0,0,0]);root.scale.fromArray(save.rootScale||[1,1,1]);
 const meshes=getPartsMeshes(root);
 (save.meshes||[]).forEach(data=>{
  const mesh=meshes[data.index];if(!mesh)return;ensurePartsBase(mesh);
  mesh.position.fromArray(data.position||[0,0,0]);mesh.rotation.fromArray(data.rotation||[0,0,0]);mesh.scale.fromArray(data.scale||[1,1,1]);
  mesh.userData.partsErasedFaces=new Set(data.erased||[]);restorePartsPaint(mesh,data);rebuildPartsGeometry(mesh);
 });
 (save.joints||[]).forEach((data,index)=>{const pivot=malePivots.all[index];if(pivot&&pivot.name===data.name)pivot.rotation.fromArray(data.rotation);});
 selectPartsMesh(meshes[0]||null);refreshPartsEditor();partsMessage("Loaded “"+save.name+"”. You can continue editing and save it under another name.");
}
externalAnatomySelect.addEventListener("change",()=>{if(activeSection==="parts"&&partsTargetSelect){partsTargetSelect.value=externalAnatomySelect.value==="legacy-1"?"legacy-1":"external";refreshPartsEditor();}});
async function activatePartsTarget(target){
 if(!String(target).startsWith("stl-"))partsSTLLoadSequence++;
 selectedPartMesh=null;
 partsTargetSelect.value=target;
 syncPartsMainModelSelector();
 if(target==="male-body"&&!maleSkinReady){const ready=await loadMaleSkin();if(!ready){partsTargetSelect.value="none";refreshPartsEditor();syncPartsEmptyState();partsMessage("Could not load the male body skin for editing.");return;}}
 if(target==="female-body"&&!femaleReady){const ready=await loadFemaleModel();if(!ready){partsTargetSelect.value="none";refreshPartsEditor();syncPartsEmptyState();partsMessage("Could not load the female body skin for editing.");return;}}
 if(target==="female-body"&&femaleBodyModelId!=="base-female-v1"&&femaleBodyModelId!=="female-overlay-v1"&&!femaleStaticModels.has(femaleBodyModelId)){
  try{await loadStaticFemaleModel(femaleBodyModelId);}
  catch(error){partsTargetSelect.value="none";refreshPartsEditor();syncPartsEmptyState();partsMessage("Could not load the selected female skin: "+(error?.message||String(error)));return;}
 }
 if(target==="none"){
  legacyAnatomyRoot.visible=false;externalAnatomyRoot.visible=false;femalePartsRoot.visible=false;partsAssemblyRoot.visible=false;
 }else if(target==="assembly"){
  // Keep the selected appearance preview in its model rig while all body surfaces stay hidden.
  partsAssemblyRoot.visible=true;
 }else if(target==="external"){
  if(!getPartsMeshes(externalAnatomyRoot).length||externalAnatomyRoot.children.every(child=>child.userData?.stlPart)){
   externalAnatomyRoot.clear();buildExternalAnatomy(THREE,externalAnatomyRoot,"rest-medium");
  }
 }else if(target==="male-body"||target==="female-body"){
  // Main-body editing uses independent mesh/material copies; no source geometry is modified.
 }else if(target.startsWith("stl-")){
  const item=[...maleSTLPartCatalog,...femaleSTLPartCatalog].find(entry=>entry.id===target);
  try{const loaded=await loadSTLIntoPartsWorkspace(item);if(!loaded||partsTargetSelect.value!==target)return;}
  catch(error){if(partsTargetSelect.value!==target)return;partsTargetSelect.value="none";externalAnatomyRoot.visible=false;femalePartsRoot.visible=false;refreshPartsEditor();syncPartsEmptyState();partsMessage("STL conversion stopped safely: "+(error?.message||String(error)));return;}
 }else if(target==="legacy-1"){
  externalAnatomySelect.value="legacy-1";
  selectExternalAnatomy();
  legacyAnatomyRoot.visible=legacyAnatomyRoot.children.length>0&&!partsLegacyRemoved;
 }
 applyPartsVisibility();
 // Create protected editable copies from the selected model’s actual source list.
 // This is explicit because a model can be loaded while its skin tab is hidden;
 // the Parts workspace must not depend on a previous tab visit to initialize copies.
 if(target==="male-body"||target==="female-body"){
  const sources=target==="male-body"
   ?(maleBodyModelId==="base-male-v1"?(malePosingBody?.visibleMeshes||[]):(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[]))
   :(femaleBodyModelId==="base-female-v1"?(femalePosingBody?.visibleMeshes||[]):(femaleBodyModelId==="female-overlay-v1"?(femaleOverlayVariant?.visibleMeshes()||[]):(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[])));
  for(const source of sources){if(source?.isMesh&&!modelEditCopies.has(source)){source.visible=true;makeIndependentEditableCopy(source);}}
 }
 refreshPartsEditor();syncPartsEmptyState();
 if(target.startsWith("stl-")){
  const root=getPartsRoot(),stlMeshes=getPartsMeshes(root).filter(mesh=>mesh.userData?.stlPart&&mesh.userData?.stlCatalogId===target);
  if(!root||!stlMeshes.length){partsMessage("STL request finished, but the selected file has no matching mesh in the Parts viewer. Try selecting the STL again.");window.__optimumPartsViewerDebug={kind:"stl",target,rootVisible:!!root?.visible,meshCount:stlMeshes.length};return;}
  root.visible=true;stlMeshes.forEach(mesh=>{mesh.visible=true;mesh.frustumCulled=false;mesh.material.side=THREE.DoubleSide;});
  framePartsObject(stlMeshes[0]);verifyPartsViewerRender(stlMeshes[0],"stl",target,stlMeshes[0].name||target);
  partsMessage("Female STL loaded · "+Math.round(stlMeshes[0].userData.triangleCount||0).toLocaleString()+" triangles · viewer refreshed.");
 }
 if(activeSection==="parts"&&!target.startsWith("stl-")&&partsPreviewSelection.kind==="genitalia")updatePartsAppearancePreview(partsPreviewSelection);
 // An explicit STL selection owns the viewer. A remembered appearance preview must never replace it.
 if(activeSection==="parts"&&target.startsWith("stl-")){const selectedRoot=getPartsRoot(),selectedMeshes=getPartsMeshes(selectedRoot).filter(mesh=>mesh.userData?.stlPart&&mesh.userData?.stlCatalogId===target);if(selectedRoot&&selectedMeshes.length){selectedRoot.visible=true;selectedMeshes.forEach(mesh=>{mesh.visible=true;mesh.frustumCulled=false;});framePartsObject(selectedMeshes[0]);}}
 const selectedRoot=getPartsRoot();
 if(target==="assembly"){framePartsAssembly();}
 else if(selectedRoot){
  if(target.startsWith("stl-")||target==="external")framePartsObject(selectedRoot);
  else{const bounds=new THREE.Box3().setFromObject(selectedRoot),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),distance=target==="male-body"||target==="female-body"?Math.max(size.y*2.15,2.4):Math.max(size.y*2.15,.72);controls.target.copy(center);camera.position.set(center.x+distance*.32,center.y+size.y*.04,center.z+distance*.95);camera.lookAt(center);controls.update();}
 }
}
partsTargetSelect?.addEventListener("change",async()=>{const target=partsTargetSelect.value;await activatePartsTarget(target);});
const extractSurfaceButton=$("#parts-extract-surface");extractSurfaceButton?.addEventListener("click",()=>{try{extractSelectedSurface();}catch(error){partsMessage("Surface extraction stopped safely: "+(error?.message||String(error)));}});
$("#control-extract-surface")?.addEventListener("click",()=>{
 if(activeSection!=="parts"){
  const sex=activeSection==="female"?"female":activeSection==="male"?"male":($("#viewer-parts-sex")?.value||"male");
  $("#parts-tab")?.click();
  const target=$("#parts-target");
  if(target){target.value=sex+"-body";target.dispatchEvent(new Event("change",{bubbles:true}));}
  if(partsToolSelect){partsToolSelect.value="extract";partsToolSelect.dispatchEvent(new Event("change",{bubbles:true}));}
  const status=$("#control-centre-status");
  if(status)status.textContent="Surface extraction is ready. Brush over the body area, then tap Extract Selected Surface again.";
  return;
 }
 if(partsTool!=="extract"){
  if(partsToolSelect){partsToolSelect.value="extract";partsToolSelect.dispatchEvent(new Event("change",{bubbles:true}));}
  const status=$("#control-centre-status");
  if(status)status.textContent="Surface extraction is active. Brush over the area you want to separate, then tap Extract Selected Surface again.";
  return;
 }
 try{extractSelectedSurface();}catch(error){partsMessage("Surface extraction stopped safely: "+(error?.message||String(error)));}
});
partsToolSelect?.addEventListener("change",()=>{if(partsTool!==partsToolSelect.value){endSelectedPartMove();paintStrokeMesh=null;paintStrokeSnapshot=null;eraserStrokeMesh=null;eraserStrokeSnapshot=null;}partsTool=partsToolSelect.value;if(partsTool!=="extract"){clearSurfaceSelectionOverlay();surfaceSelection={mesh:null,faces:new Set()};}if(placementMode)placementMode.value=partsTool==="move"?"move":"rotate";updatePlacementMode();canvas.style.cursor=partsTool==="erase"||partsTool==="paint"||partsTool==="paint-face"||partsTool==="extract"||partsTool==="delete-face"?"crosshair":partsTool==="select"?"pointer":"grab";partsMessage(partsTool==="delete-face"?"Single-triangle delete active. Tap one triangle to remove only that face; Undo restores it.":partsTool==="paint-face"?"Single-triangle paint active. Tap one triangle to apply the selected colour; Undo restores it.":partsTool==="erase"?"Eraser active. Tap the surface to remove only nearby triangles.":partsTool==="paint"?"Paint active. Brush the selected body using its chosen skin tone.":partsTool==="extract"?"Surface extraction active. Brush the body area you want to separate, then tap Extract selected surface.":partsTool==="move"?"Move active. Drag the selected item in the 3D view.":"Selection active. Tap a component to edit its local position, orientation or scale.");syncControlCentreModes();});
placementMode?.addEventListener("change",()=>{if(activeSection==="parts"){partsTool=placementMode.value==="move"?"move":"select";if(partsToolSelect)partsToolSelect.value=partsTool;canvas.style.cursor=partsTool==="move"?"grab":"pointer";}});
partsBrush?.addEventListener("input",()=>{$("#parts-brush-value").textContent=(Number(partsBrush.value)*1000).toFixed(0)+" mm";});
const eraserBrush=$("#eraser-brush"),eraserModeSelect=$("#eraser-mode");
function zoomView(factor){
 controls.minDistance=.035;
 const offset=camera.position.clone().sub(controls.target).multiplyScalar(factor);
 camera.position.copy(controls.target).add(offset);camera.lookAt(controls.target);controls.update();
}
$("#control-zoom-in")?.addEventListener("click",()=>zoomView(.58));
$("#control-zoom-out")?.addEventListener("click",()=>zoomView(1.45));
const rotateViewButton=$("#control-rotate-view"),rotateObjectButton=$("#control-rotate-object");
const syncUniversalPaintTone=()=>{
 const picker=$("#control-paint-colour");
 if(!picker)return;
 picker.dataset.userSelected="true";
 // This wheel selects the brush colour only. Do not route it through the
 // appearance/clothing colour stores: those events recolour whole clothing
 // items and the Parts preview handler hides the body while showing a
 // standalone appearance preview. Painting must never change either view.
 window.__optimumUniversalPaintTone=picker.value;
 const status=$("#control-centre-status");
 if(status)status.textContent="Paint colour selected: "+picker.value.toUpperCase()+". Choose Paint Brush or Paint Triangle, then apply it to the surface.";
};
// Delegate events so the universal wheel keeps working if its control is
// replaced while the Control Centre or a tab is being refreshed.
document.addEventListener("input",event=>{if(event.target?.id==="control-paint-colour")syncUniversalPaintTone();},true);
document.addEventListener("change",event=>{if(event.target?.id==="control-paint-colour")syncUniversalPaintTone();},true);
rotateViewButton?.addEventListener("click",()=>{
 const currentTool=activeSection==="parts"?partsTool:modelEditTool;
 if(!eraserRotateView&&currentTool==="erase")setControlCentreTool("select");
 eraserRotateView=!eraserRotateView;
 rotateViewButton.textContent=eraserRotateView?"Rotate View: On":"Rotate View: Off";
 rotateViewButton.setAttribute("aria-pressed",String(eraserRotateView));
 const status=$("#control-centre-status");
 controls.enableRotate=eraserRotateView&&!rotateObjectMode;
 if(status)status.textContent=eraserRotateView?"Camera rotation is on. Turn it off to work on a surface without orbiting the view.":"Camera rotation is off; zoom controls remain available.";
});
rotateObjectButton?.addEventListener("click",()=>{
 if(!rotateObjectMode&&!explicitlySelectedObject){const status=$("#control-centre-status");if(status)status.textContent="Tap Select Item, then tap the item you want to rotate.";return;}
 rotateObjectMode=!rotateObjectMode;controls.enableRotate=eraserRotateView&&!rotateObjectMode;rotateObjectButton.setAttribute("aria-pressed",String(rotateObjectMode));rotateObjectButton.textContent=rotateObjectMode?"Rotate Object: On":"Rotate Object";
 const target=explicitlySelectedObject;
 if(rotateObjectMode&&!target){rotateObjectMode=false;controls.enableRotate=eraserRotateView;rotateObjectButton.setAttribute("aria-pressed","false");rotateObjectButton.textContent="Rotate Object";const status=$("#control-centre-status");if(status)status.textContent="Select a part first.";return;}
 if(rotateObjectMode)showRotateGizmo(target);else clearRotateGizmo();const status=$("#control-centre-status");if(status)status.textContent=rotateObjectMode?"Drag one of the X, Y or Z orientation rings to rotate the selected part.":"Rotation saved. The part keeps its new orientation.";
});

function restoreAttachedPartMaterial(target){
 if(!target)return;
 const restore=mesh=>{const original=mesh?.userData?.attachedPartOriginalMaterials;if(!original)return;mesh.material=original;delete mesh.userData.attachedPartOriginalMaterials;};
 if(target.isGroup){target.traverse(object=>{if(object.isMesh)restore(object);});}else restore(target);
}
function resolveAttachedPartTarget(object,candidates){
 let current=object;while(current){if(candidates.includes(current))return current;current=current.parent;}return null;
}
function clearRotateGizmo(){if(rotateGizmoRoot){rotateGizmoRoot.removeFromParent();rotateGizmoRoot.traverse(item=>{item.geometry?.dispose?.();if(item.material)item.material.dispose?.();});}rotateGizmoRoot=null;rotateGizmoTarget=null;}
function showRotateGizmo(target){
 clearRotateGizmo();if(!rotateObjectMode||!target)return;
 target.updateWorldMatrix(true,true);
 const bounds=new THREE.Box3().setFromObject(target);if(bounds.isEmpty())return;
 const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),worldScale=target.getWorldScale(new THREE.Vector3());
 // Use the smallest world-scale axis so non-uniformly scaled parts still have
 // enough clearance on every side. The radius is based on the item's full
 // bounding-box diagonal, not a fixed-size gizmo or the scene origin.
 const minimumWorldScale=Math.max(Math.min(Math.abs(worldScale.x),Math.abs(worldScale.y),Math.abs(worldScale.z)),.001);
 const radius=Math.max(size.length()*.62/minimumWorldScale,.18);
 const group=new THREE.Group();group.name="Selected part three-axis orientation rings";
 group.position.copy(target.worldToLocal(center.clone()));group.scale.setScalar(radius);
 group.userData.selectedBoundsSize=size.toArray();group.userData.selectedBoundsCenter=center.toArray();group.userData.worldRingRadius=radius*minimumWorldScale*.82;
 const makeRing=(axis,color,rotation)=>{const hitTarget=new THREE.Mesh(new THREE.TorusGeometry(.82,.16,12,144),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,opacity:0,colorWrite:false,toneMapped:false}));hitTarget.userData.rotateAxis=axis;hitTarget.userData.rotateHitTarget=true;hitTarget.renderOrder=1000;hitTarget.frustumCulled=false;if(rotation)hitTarget.rotation.copy(rotation);group.add(hitTarget);const ring=new THREE.Mesh(new THREE.TorusGeometry(.82,.065,16,144),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,opacity:1,toneMapped:false}));ring.userData.rotateAxis=axis;ring.renderOrder=1001;ring.frustumCulled=false;if(rotation)ring.rotation.copy(rotation);group.add(ring);};
 makeRing("z",0x087dff,new THREE.Euler(0,0,0));
 makeRing("y",0x48b6ff,new THREE.Euler(Math.PI/2,0,0));
 makeRing("x",0x29d391,new THREE.Euler(0,Math.PI/2,0));
 target.add(group);group.updateMatrixWorld(true);rotateGizmoRoot=group;rotateGizmoTarget=target;
}
function setAttachedPartSelection(target){
 if(attachedPartSelection&&attachedPartSelection!==target)restoreAttachedPartMaterial(attachedPartSelection);attachedPartSelection=target||null;
 const tintMesh=mesh=>{if(!mesh.isMesh||mesh.userData.attachedPartOriginalMaterials)return;const original=mesh.material;mesh.userData.attachedPartOriginalMaterials=original;const tint=material=>{const copy=material.clone();if(copy.emissive){copy.emissive.set("#087dff");copy.emissiveIntensity=Math.max(Number(copy.emissiveIntensity)||0,.8);}else if(copy.color)copy.color.lerp(new THREE.Color("#087dff"),.5);return copy;};mesh.material=Array.isArray(original)?original.map(tint):tint(original);};
 if(target){if(target.isGroup)target.traverse(tintMesh);else tintMesh(target);target.userData.attachedPart=true;selectPartsMesh(target.isMesh?target:null);}else selectPartsMesh(null);
 const button=$("#model-part-unselect");if(button)button.disabled=!target;if(rotateObjectMode)showRotateGizmo(target||null);else clearRotateGizmo();
}
const selectMoveButton=$("#control-select-move"),eraserToggleButton=$("#control-eraser-toggle");
const controlCentreBrush=$("#control-centre-brush"),controlCentreBrushValue=$("#control-centre-brush-value");
const controlCentreItemSize=$("#control-centre-item-size"),controlCentreItemSizeValue=$("#control-centre-item-size-value");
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
controlCentreItemSize?.addEventListener("input",()=>{
 const target=getControlCentreSelectedItem();if(!target)return;
 const size=Number(controlCentreItemSize.value);target.scale.setScalar(size);target.updateMatrixWorld(true);
 if(controlCentreItemSizeValue)controlCentreItemSizeValue.textContent=size.toFixed(2)+"×";
 syncPartTransformControls();
 if(rotateObjectMode)showRotateGizmo(target);
});
function syncControlCentreModes(){
 const selectable=activeSection==="parts"||activeSection==="male"||activeSection==="female";
 const supported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");
 const tool=activeSection==="parts"?partsTool:modelEditTool;
 if(selectMoveButton){selectMoveButton.disabled=!selectable;selectMoveButton.setAttribute("aria-pressed",String(selectable&&tool==="move"));selectMoveButton.textContent=tool==="move"?"Move Item: On":"Select Item / Move";}
 if(eraserToggleButton){eraserToggleButton.disabled=!supported;const on=supported&&tool==="erase";eraserToggleButton.setAttribute("aria-pressed",String(on));eraserToggleButton.textContent=on?"Eraser: On":"Eraser: Off";}
 const paintButton=$("#control-paint-toggle");if(paintButton){const paintSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const paintOn=paintSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="paint";paintButton.disabled=!paintSupported;paintButton.setAttribute("aria-pressed",String(paintOn));paintButton.textContent=paintOn?"Paint Brush: On":"Paint Brush: Off";paintButton.title=paintSupported?"Toggle surface painting":"Open Parts & Apparel and select a Male or Female body to paint skin";}
 const paintTriangleButton=$("#control-paint-triangle");if(paintTriangleButton){const paintSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const paintOn=paintSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="paint-face";paintTriangleButton.disabled=!paintSupported;paintTriangleButton.setAttribute("aria-pressed",String(paintOn));paintTriangleButton.textContent=paintOn?"Paint Triangle: On":"Paint Triangle: Off";}
 const deleteTriangleButton=$("#control-delete-triangle");if(deleteTriangleButton){const deleteSupported=activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin");const deleteOn=deleteSupported&&(activeSection==="parts"?partsTool:modelEditTool)==="delete-face";deleteTriangleButton.disabled=!deleteSupported;deleteTriangleButton.setAttribute("aria-pressed",String(deleteOn));deleteTriangleButton.textContent=deleteOn?"Delete Triangle: On":"Delete Triangle: Off";deleteTriangleButton.title=deleteSupported?"Tap one mesh triangle to remove only that face":"Open a Male or Female Skin layer, or Parts & Apparel, to delete triangles";}
 syncControlCentreBrush();
}
function setControlCentreTool(tool){
 // Flush the previous stroke before changing tools. This prevents a paint pointer
 // capture/snapshot from surviving after Paint is switched off and leaking into Erase.
 endSelectedPartMove();paintStrokeMesh=null;paintStrokeSnapshot=null;eraserStrokeMesh=null;eraserStrokeSnapshot=null;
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
selectMoveButton?.addEventListener("click",()=>setSelectItemMode(!selectItemMode));
document.addEventListener("click",event=>{const button=event.target?.closest?.("#control-paint-toggle");if(!button)return;if(activeSection==="parts")setControlCentreTool(partsTool==="paint"?"select":"paint");else if((activeSection==="male"||activeSection==="female")&&activeLayer==="skin")setControlCentreTool(modelEditTool==="paint"?"select":"paint");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to paint.";return;}},true);
$("#control-paint-triangle")?.addEventListener("click",()=>{const current=activeSection==="parts"?partsTool:modelEditTool;if(activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"))setControlCentreTool(current==="paint-face"?"select":"paint-face");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to paint one triangle.";return;}});
$("#control-paint-colour")?.addEventListener("input",event=>{event.target.dataset.userSelected="true";window.__optimumUniversalPaintTone=event.target.value;const status=$("#control-centre-status");if(status)status.textContent="Paint colour selected: "+event.target.value.toUpperCase()+". Choose Paint Triangle or Paint Brush, then tap or brush the model.";});
$("#control-delete-triangle")?.addEventListener("click",()=>{const current=activeSection==="parts"?partsTool:modelEditTool;if(activeSection==="parts"||((activeSection==="male"||activeSection==="female")&&activeLayer==="skin"))setControlCentreTool(current==="delete-face"?"select":"delete-face");else{const status=$("#control-centre-status");if(status)status.textContent="Switch to a Male or Female Skin layer, or Parts & Apparel, to delete a triangle.";return;}});
$("#control-save-changes")?.addEventListener("click",async()=>{
 const status=$("#control-centre-status"),target=partsTargetSelect?.value||"none";
 if(activeSection!=="parts"||!selectedPartMesh){status.textContent="Load a previously saved custom part in Parts & Apparel before using Save Changes.";return;}
 if(isMainBodyPartsTarget()&&selectedPartMesh.userData?.modelEditCopy){
  const records=readBodyComponents(),sourceName=selectedPartMesh.userData?.rigSourceMeshName||selectedPartMesh.name;
  const recordIndex=records.findIndex(item=>item.target===target&&(item.name===selectedPartMesh.userData?.restoredBodyComponentName||item.name===selectedPartMesh.name)&&item.meshName===sourceName);
  if(recordIndex<0){status.textContent="This body component is not a previously saved custom part. Use Save New Part instead.";return;}
  const record=records[recordIndex];partsNewPartName.value=record.name;partsNewPartCategory.value=record.category||"body-parts";
  await saveSelectedBodyComponent(recordIndex);return;
 }
 const createdIndex=partsCreatedSelect&&partsCreatedSelect.value!==""?Number(partsCreatedSelect.value):-1;
 if(Number.isInteger(createdIndex)&&createdIndex>=0){
  const record=readCreatedParts()[createdIndex],group=combinedPartGroups.find(item=>item.getObjectById(selectedPartMesh.id)===selectedPartMesh);
  if(record&&group&&record.target===target){
   partsNewPartName.value=record.name;partsNewPartCategory.value=record.category||"body-parts";saveCombinedPart();return;
  }
 }
 const savedIndex=partsSavedSelect&&partsSavedSelect.value!==""?Number(partsSavedSelect.value):-1;
 if(Number.isInteger(savedIndex)&&savedIndex>=0){
  const record=readPartsSaves()[savedIndex];
  if(record&&record.target===target){partsNewPartName.value=record.name;partsNewPartCategory.value=record.category||"body-parts";savePartsVersion();return;}
 }
 status.textContent="Select and load one of your saved custom parts first. Built-in parts cannot be overwritten; use Save New Part for a new item.";
});
$("#control-save-new")?.addEventListener("click",()=>{
 const name=$("#control-save-name"),category=$("#control-save-category"),status=$("#control-centre-status");
 if(!(name?.value||"").trim()){name?.focus();status.textContent="Enter a title before saving.";return;}
 if(activeSection==="male"||activeSection==="female"){$("#model-save")?.click();return;}
 if(activeSection==="parts"){
  if(!(category?.value||"")){category?.focus();status.textContent="Choose a category before saving this part.";return;}
  if(isMainBodyPartsTarget()&&selectedPartMesh?.userData?.modelEditCopy){saveSelectedBodyComponent();return;}
  const isCombined=combinedPartGroups.some(group=>selectedPartMesh&&group.getObjectById(selectedPartMesh.id)===selectedPartMesh);
  if(isCombined){saveCombinedPart();return;}
  savePartsVersion();return;
 }
 status.textContent="Choose a Male/Female model or Parts & Apparel item to save.";
});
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
function refreshViewerPartAddOptions(){
 const select=$("#viewer-part-add-select");if(!select)return;
 const previous=select.value;select.replaceChildren();
 const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose an STL part…";select.append(placeholder);
 const male=document.createElement("optgroup");male.label="Male STL parts";
 maleSTLPartCatalog.forEach(item=>{const option=document.createElement("option");option.value="stl:"+item.id;option.textContent=item.label;male.append(option);});
 select.append(male);
 const female=document.createElement("optgroup");female.label="Female STL parts";
 femaleSTLPartCatalog.forEach(item=>{const option=document.createElement("option");option.value="stl:"+item.id;option.textContent=item.label;female.append(option);});
 select.append(female);
 if([...select.options].some(option=>option.value===previous))select.value=previous;
}
function capturePartsWorldBounds(root,exclude=null){
 const bounds=new THREE.Box3();
 for(const mesh of getPartsMeshes(root)){
  if(mesh===exclude||exclude?.getObjectById?.(mesh.id)===mesh)continue;
  mesh.updateWorldMatrix(true,false);
  bounds.union(new THREE.Box3().setFromObject(mesh));
 }
 return bounds;
}
function offsetAddedPartAside(object,referenceBounds){
 if(!object?.parent)return;
 object.updateWorldMatrix(true,true);
 const bounds=new THREE.Box3().setFromObject(object);
 const width=bounds.isEmpty()?0:bounds.getSize(new THREE.Vector3()).x;
 const gap=Math.max(.12,width*.12);
 const offset=referenceBounds&&!referenceBounds.isEmpty()?referenceBounds.max.x+gap-bounds.min.x:.28;
 const parent=object.parent;parent.updateWorldMatrix(true,false);
 const worldPosition=object.getWorldPosition(new THREE.Vector3());worldPosition.x+=offset;
 object.position.copy(parent.worldToLocal(worldPosition));object.updateMatrixWorld(true);
}
function selectAddedPart(mesh){
 if(!mesh)return;
 // Never auto-connect a newly added item to the previously selected part.
 // Keeping each addition as its own object preserves individual highlighting
 // and drag movement. Explicit Connect/Weld controls remain unchanged.
 mesh.userData.userAddedPart=true;
 selectPartsMesh(mesh);populateCombineSelect();refreshPartsEditor();
}
async function addViewerPart(choiceOverride=null){
 const select=$("#viewer-part-add-select"),choice=String(choiceOverride??select?.value??"");
 if(!choice){if(activeSection==="parts")partsMessage("Choose a part from the matching dropdown first.");else setStatus("Choose an STL part first.");return;}
 const [kind,value]=choice.split(":");
 if(kind==="stl"){
  const item=[...maleSTLPartCatalog,...femaleSTLPartCatalog].find(entry=>entry.id===value);
  if(!item){if(activeSection==="parts")partsMessage("That STL part is no longer in the library.");else setStatus("That STL part is no longer in the library.",true);return;}
  if(activeSection==="male"||activeSection==="female"){
   if((item.sex||"male")!==activeSection){setStatus("This is a "+(item.sex||"male")+" STL. Select it from the matching "+(item.sex||"male")+" tab so it stays in that viewer.",true);return;}
   try{
    if(activeSection==="female"){
     await selectFemaleAnatomy(item.id);
     if(activeSection==="female"&&femalePartsRoot.userData.selectedSTLId===item.id&&femalePartsRoot.children.length){
      femalePartsRoot.visible=activeLayer==="skin";syncPlacementControls();
      setStatus(item.label+" · Female tab viewer · selection stayed in Female");
     }
    }else{
     const mesh=await loadSTLIntoPartsWorkspace(item);
     if(!mesh||activeSection!=="male")return;
     maleSTLRoot.userData.selectedSTLId=item.id;maleSTLRoot.position.copy(placementBase);
     applySavedPlacement();maleSTLRoot.visible=activeLayer==="skin";maleSTLRoot.updateMatrixWorld(true);
     syncPlacementControls();
     setStatus(item.label+" · Male tab viewer · selection stayed in Male");
    }
   }catch(error){setStatus("Could not load this STL in the "+activeSection+" viewer: "+(error?.message||String(error)),true);}
   return;
  }
  if(activeSection!=="parts")$("#parts-tab")?.click();
  let target=partsTargetSelect?.value||"none";
  if(target!=="assembly"){
   target="assembly";partsTargetSelect.value=target;await activatePartsTarget(target);target=partsTargetSelect.value;
  }
  if(target==="assembly"){
   viewerPartsSex=item.sex||"male";
   if(viewerPartsSexSelect)viewerPartsSexSelect.value=viewerPartsSex;
   refreshViewerPartSelectors(viewerPartsSex);
  }
  const femaleTarget=target==="female-body"||target.startsWith("stl-female-")||(target==="assembly"&&viewerPartsSex==="female");
  if((item.sex==="female")!==femaleTarget){partsMessage("This STL belongs to the "+(item.sex||"male")+" model. Switch to the matching model in Parts & Apparel before adding it.");return;}
  const root=partsAssemblyRoot;if(!root){partsMessage("The standalone Parts & Apparel assembly is unavailable.");return;}
  const referenceBounds=capturePartsWorldBounds(root);if(referenceBounds.isEmpty()&&partsTargetSelect?.value==="assembly"){const preview=getPartsAppearancePreviewRoot();if(preview){preview.updateWorldMatrix(true,true);referenceBounds.union(new THREE.Box3().setFromObject(preview));}}
  try{
   const folder=item.folder||"male-parts",url=new URL("./"+folder+"/"+encodeURIComponent(item.file),import.meta.url).href;
   const mesh=await loadSTLPart(THREE,url,item.label);
   mesh.userData={...mesh.userData,stlPart:true,sourceFormat:"stl",stlCatalogId:item.id,stlSex:item.sex||"male",stlFolder:folder,userAddedPart:true};
   mesh.name=item.label;mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);offsetAddedPartAside(mesh,referenceBounds);root.updateMatrixWorld(true);
   selectAddedPart(mesh);if(target==="assembly")framePartsAssembly();partsMessage("Added “"+item.label+"” beside the existing item. The selected appearance stays visible and the full body remains hidden.");
  }catch(error){partsMessage("Could not add this STL part: "+(error?.message||String(error)));}
  return;
 }
 const records=kind==="created"?readCreatedParts():kind==="body"?readBodyComponents():kind==="saved"?readPartsSaves():[];
 const record=records[Number(value)];
 if(!record){partsMessage("That edited part is no longer available. Refresh the Add Part list.");refreshViewerPartAddOptions();return;}
 const target=record.target||(record.sex==="female"?"female-body":"male-body");
 // Save Changes records are complete edited-target snapshots, not standalone
 // geometry records. Restore the snapshot into its matching Parts workspace
 // instead of passing it through the created/body-component loaders.
 if(kind==="saved"){
  if(target==="legacy-1"||!partsTargetSelect||!([ "male-body","female-body","external" ].includes(target)||target.startsWith("stl-"))){
   partsMessage("This saved edit has an unsupported or retired editing target.");return;
  }
  const savedIndex=Number(value),savedRecord=readPartsSaves()[savedIndex];
  if(!savedRecord||savedRecord.name!==record.name||savedRecord.target!==record.target){
   partsMessage("That saved edit is no longer available. Refresh Model Parts and try again.");refreshViewerSavedPartsOptions();return;
  }
  partsTargetSelect.value=target;
  await activatePartsTarget(target);
  const sourceRoot=getPartsRoot(),sourceMeshes=getPartsMeshes(sourceRoot);
  const addition=createSavedEditAssemblyItem(savedRecord,sourceRoot,sourceMeshes);
  if(!addition){partsMessage("Could not create a separate copy of “"+record.name+"”. Re-save it after selecting the part you want to add.");return;}
  partsTargetSelect.value="assembly";
  await activatePartsTarget("assembly");
  const assemblyBounds=capturePartsWorldBounds(partsAssemblyRoot);
  partsAssemblyRoot.add(addition);offsetAddedPartAside(addition,assemblyBounds);
  selectAddedPart(addition);populatePartsSaves();if(partsSavedSelect)partsSavedSelect.value=String(savedIndex);
  framePartsAssembly();
  partsMessage("Added “"+record.name+"” as a separate item. Existing items stay in place, and its saved paint, erased areas, size, and placement are preserved.");
  return;
 }
 if(!partsTargetSelect)return;
 if(partsTargetSelect.value==="none"){partsTargetSelect.value="assembly";await activatePartsTarget("assembly");}
 const assemblyMode=partsTargetSelect.value==="assembly";
 if(!assemblyMode&&partsTargetSelect.value!==target){partsMessage("This saved component belongs to a different model target. Switch the Parts & Apparel target first; the current item will stay in place.");return;}
 if(assemblyMode&&((target==="female-body"?"female":"male")!==viewerPartsSex)){partsMessage("Switch the Parts selector to the matching model before adding this saved part.");return;}
 const root=getPartsRoot();if(!root){partsMessage("The selected Parts & Apparel target is not ready.");return;}
 const referenceBounds=capturePartsWorldBounds(root);
 if(kind==="created"){
  const previousCategory=partsCreatedCategoryFilter?.value,previousSex=partsCreatedSexFilter?.value;
  if(partsCreatedCategoryFilter)partsCreatedCategoryFilter.value="all";if(partsCreatedSexFilter)partsCreatedSexFilter.value="all";
  populateCreatedParts();partsCreatedSelect.value=String(Number(value));
  const before=new Set(combinedPartGroups);
  loadCreatedPart();
  if(partsCreatedCategoryFilter&&previousCategory!==undefined)partsCreatedCategoryFilter.value=previousCategory;if(partsCreatedSexFilter&&previousSex!==undefined)partsCreatedSexFilter.value=previousSex;populateCreatedParts();populateBodyComponents();
  const group=[...combinedPartGroups].find(item=>!before.has(item));
  if(!group){partsMessage("Could not add that edited part to the current viewer. Check its saved model version.");return;}
  group.userData.userAddedPart=true;group.traverse(object=>{if(object.isMesh)object.userData.userAddedPart=true;});
  offsetAddedPartAside(group,referenceBounds);
  const mesh=getPartsMeshes(group)[0];if(mesh)selectAddedPart(mesh);if(assemblyMode)framePartsAssembly();
  partsMessage("Added “"+record.name+"” as a separate movable item. The selected appearance stays visible and the full body remains hidden.");
 }else{
  const previousCategory=partsCreatedCategoryFilter?.value,previousSex=partsCreatedSexFilter?.value;
  if(partsCreatedCategoryFilter)partsCreatedCategoryFilter.value="all";if(partsCreatedSexFilter)partsCreatedSexFilter.value="all";
  populateBodyComponents();bodyPartList.value=String(Number(value));
  let restored=null;loadBodyComponentIndependently=true;
  try{restored=await loadSelectedBodyComponent();}finally{loadBodyComponentIndependently=false;if(partsCreatedCategoryFilter&&previousCategory!==undefined)partsCreatedCategoryFilter.value=previousCategory;if(partsCreatedSexFilter&&previousSex!==undefined)partsCreatedSexFilter.value=previousSex;populateCreatedParts();populateBodyComponents();}
  if(!restored){partsMessage("Could not restore “"+record.name+"” as a separate component.");return;}
  restored.userData.userAddedPart=true;offsetAddedPartAside(restored,referenceBounds);selectAddedPart(restored);
  partsMessage("Added “"+record.name+"” as a separate movable component.");
 }
}
$("#viewer-part-add")?.addEventListener("click",()=>{void addViewerPart();});
$("#viewer-model-part-add")?.addEventListener("click",()=>{
 const choice=String($("#viewer-part-genitalia")?.value||"");
 if(!/^(body|created|saved):[0-9]+$/.test(choice)){partsMessage("Choose a custom edited part from Model Parts first.");return;}
 void addViewerPart(choice);
});
$("#control-remove-item")?.addEventListener("click",()=>{
 if(activeSection!=="parts"){partsMessage("Open Parts & Apparel and select an added item before removing it.");return;}
 const mesh=(explicitlySelectedSection==="parts"&&explicitlySelectedObject)||selectedPartMesh;
 if(!mesh){partsMessage("Select an item so it highlights blue, then press Remove Item.");return;}
 const removable=mesh.userData?.userAddedPart||mesh.userData?.stlPart||mesh.userData?.restoredBodyComponentName||mesh.userData?.createdComponent||mesh.userData?.isWeldedPart||mesh.userData?.isIndependentDuplicate;
 if(!removable){partsMessage("The selected base model is protected. Only added or edited items can be removed from this viewer.");return;}
 clearExplicitSelectionHighlight();clearRotateGizmo();rotateObjectMode=false;
 const group=combinedPartGroups.find(item=>item.getObjectById(mesh.id)===mesh);
 if(group){group.remove(mesh);if(!group.children.some(child=>child.isMesh)){group.removeFromParent();combinedPartGroups=combinedPartGroups.filter(item=>item!==group);}}
 else mesh.removeFromParent();
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];mesh.geometry?.dispose?.();materials.forEach(material=>material?.dispose?.());
 selectedPartMesh=null;explicitlySelectedObject=null;explicitlySelectedSection=null;
 refreshPartsEditor();populateCombineSelect();refreshViewerPartAddOptions();
 partsMessage("Removed the selected item from this viewing window. Its saved library copy and original STL file remain available.");
});
window.addEventListener("optimum-created-parts-updated",()=>{refreshViewerPartAddOptions();refreshViewerSavedPartsOptions();});
refreshViewerPartAddOptions();

$("#parts-duplicate")?.addEventListener("click",duplicateSelectedPart);
$("#parts-connect")?.addEventListener("click",connectSelectedParts);
$("#parts-remove-from-assembly")?.addEventListener("click",removeSelectedFromAssembly);
$("#parts-save-new-part")?.addEventListener("click",saveCombinedPart);
partsWeldButton?.addEventListener("click",weldSelectedAssembly);
$("#control-weld-mesh")?.addEventListener("click",()=>{
 const sourceSection=activeSection;
 if(sourceSection!=="parts")$("#parts-tab")?.click();
 if(sourceSection==="male"||sourceSection==="female"){
  const desired=sourceSection==="male"?"male-body":"female-body";
  const current=partsTargetSelect?.value||"none";
  if(current==="none"||(sourceSection==="male"&&current==="female-body")||(sourceSection==="female"&&(current==="male-body"||current==="legacy-1"||current==="external"))){
   if(partsTargetSelect){partsTargetSelect.value=desired;partsTargetSelect.dispatchEvent(new Event("change"));}
  }
 }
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
 state:()=>{const root=getPartsRoot(),meshes=getPartsMeshes(root);root?.updateWorldMatrix(true,false);const bodyEditState=isMainBodyPartsTarget()?(()=>{const sources=partsTargetSelect.value==="male-body"?(maleBodyModelId==="base-male-v1"?(malePosingBody?.visibleMeshes||[]):maleBodyModelId==="male-overlay-v1"?(maleOverlayVariant?.visibleMeshes()||[]):(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[])):femaleBodyModelId==="base-female-v1"?(femalePosingBody?.visibleMeshes||[]):femaleBodyModelId==="female-overlay-v1"?(femaleOverlayVariant?.visibleMeshes()||[]):(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]),copies=sources.filter(source=>modelEditCopies.has(source));return{sourceMeshes:sources.length,copyMeshes:copies.length,geometryIndependent:copies.every(source=>source.geometry!==modelEditCopies.get(source).geometry),skeletonShared:copies.every(source=>source.skeleton===modelEditCopies.get(source).skeleton),originalsHidden:copies.every(source=>source.visible===false),editableVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.geometry?.getAttribute("position")?.count||0),0),paintCoverage:(()=>{const copy=copies.map(source=>modelEditCopies.get(source)).find(mesh=>mesh?.userData?.paintMask?.some(value=>value));const color=copy?.geometry?.getAttribute("color"),mask=copy?.userData?.paintMask;if(!copy||!mask)return null;const painted=mask.reduce((total,value)=>total+value,0),vertex=mask.findIndex(value=>!value);return{meshVertices:copy.geometry.getAttribute("position")?.count||0,paintedVertices:painted,unpaintedVertices:mask.length-painted,unpaintedColor:color&&vertex>=0?"#"+[color.getX(vertex),color.getY(vertex),color.getZ(vertex)].map(value=>Math.round(value*255).toString(16).padStart(2,"0")).join(""):null};})(),paintedMeshes:copies.filter(source=>modelEditCopies.get(source)?.userData?.paintMask).length,paintedVertices:copies.reduce((sum,source)=>sum+(modelEditCopies.get(source)?.userData?.paintMask?.reduce((total,value)=>total+value,0)||0),0),paintTone:copies.map(source=>modelEditCopies.get(source)?.userData?.lastPaintTone).find(Boolean)||null};})():null;return{target:partsTargetSelect?.value||null,tool:partsTool,meshCount:meshes.length,maleModelVisible:!!maleRoot.visible,femaleModelVisible:!!femaleRoot.visible,femalePartsRootVisible:!!femalePartsRoot.visible,bodyEditState,extractedMeshes:meshes.filter(mesh=>mesh.userData?.extractedSurface||mesh.userData?.restoredBodyComponentName).map(mesh=>({name:mesh.name,skinned:mesh.isSkinnedMesh===true,boneCount:mesh.skeleton?.bones?.length||0,vertices:mesh.geometry?.getAttribute("position")?.count||0,worldSample:(()=>{const position=mesh.geometry?.getAttribute("position");if(!position)return[];mesh.updateWorldMatrix(true,false);mesh.skeleton?.update();const sampleCount=Math.min(64,position.count),indices=Array.from({length:sampleCount},(_,i)=>sampleCount===1?0:Math.round(i*(position.count-1)/(sampleCount-1)));return indices.map(index=>mesh.localToWorld(mesh.getVertexPosition?mesh.getVertexPosition(index,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,index)).toArray());})(),boneSample:(()=>{mesh.skeleton?.update();return(mesh.skeleton?.bones||[]).map((bone,index)=>({name:bone.name,index,position:bone.getWorldPosition(new THREE.Vector3()).toArray()})).filter(bone=>/shoulder|humer|upper.?arm|clavicle/i.test(bone.name)).slice(0,12);})()})),poseState:window.__optimum3DPoseState||null,selectedName:selectedPartMesh?.name||null,explicitlySelectedName:explicitlySelectedObject?.name||null,explicitSelectionBlue:(()=>{if(!explicitlySelectedObject)return false;let blue=false;explicitlySelectedObject.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];if(materials.some(material=>{const emissiveBlue=material?.emissive?.getHexString?.()==="087dff",color=material?.color;return emissiveBlue||!!color&&color.b>color.r*1.05&&color.b>color.g*.9;}))blue=true;});return blue;})(),selectedScale:selectedPartMesh?.scale?.toArray?.()||null,selectedRotation:selectedPartMesh?.rotation?.toArray?.()||null,selectedPosition:selectedPartMesh?.position?.toArray?.()||null,eraserDebug:window.__optimumEraserDebug||null,erasedFaces:selectedPartMesh?[...(selectedPartMesh.userData.partsErasedFaces||[])].length:0,rootScale:root?.scale?.toArray?.()||null,rootWorldPosition:root?.getWorldPosition?.(new THREE.Vector3()).toArray()||null,selectedWorldCenter:(()=>{if(!selectedPartMesh)return null;selectedPartMesh.updateWorldMatrix(true,false);if(!selectedPartMesh.geometry.boundingBox)selectedPartMesh.geometry.computeBoundingBox();const center=selectedPartMesh.geometry.boundingBox?.getCenter(new THREE.Vector3())||new THREE.Vector3();return selectedPartMesh.localToWorld(center).toArray();})(),boneView:partsBoneView,hideMain:partsHideMain,neutralBaseVisible:false,visibleSkeleton:(()=>{const names=[];maleRoot.traverse(o=>{if(o.userData?.skeletonLayer&&o.visible)names.push(o.name);});return names;})(),visibleSkin:(()=>{let count=0;maleRoot.traverse(o=>{if(o.userData?.skinLayer&&o.visible&&!o.userData?.legacyAnatomyPart)count++;});return count;})(),legacySource:maleRoot.userData.legacyAverageSource||null,legacyVisible:legacyAnatomyRoot.visible,legacyEffectivelyVisible:(()=>{for(let node=legacyAnatomyRoot;node;node=node.parent)if(!node.visible)return false;return true;})(),externalVisible:externalAnatomyRoot.visible,partsSTLRootVisible:partsSTLRoot.visible,legacySkinnedCount:getPartsMeshes(legacyAnatomyRoot).filter(mesh=>mesh.isSkinnedMesh).length,legacyMaterials:getPartsMeshes(legacyAnatomyRoot).map(mesh=>{const material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;return{name:mesh.name,skinned:mesh.isSkinnedMesh===true,type:material?.type||null,color:material?.color?.getHexString?.()||null,emissive:material?.emissive?.getHexString?.()||null,emissiveIntensity:material?.emissiveIntensity??0,hasBaseMap:!!material?.map,depthTest:material?.depthTest,castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow};})};},
 pickPoint:(region="default")=>{if(!selectedPartMesh)return null;const geometry=selectedPartMesh.geometry,position=geometry.getAttribute("position"),index=geometry.getIndex();selectedPartMesh.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);const rect=canvas.getBoundingClientRect(),raycaster=new THREE.Raycaster(),faceCount=(index?.count||position.count)/3,stride=Math.max(1,Math.floor(faceCount/1200));const readVertex=vertex=>selectedPartMesh.getVertexPosition?selectedPartMesh.getVertexPosition(vertex,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(position,vertex);let candidates=[];const box=geometry.boundingBox||geometry.computeBoundingBox()||geometry.boundingBox;if(region==="shoulder"&&box){const size=box.getSize(new THREE.Vector3()),target=selectedPartMesh.localToWorld(new THREE.Vector3(box.min.x+size.x*.72,box.min.y+size.y*.86,box.min.z+size.z*.82));for(let face=0;face<faceCount;face+=stride){const a=index?index.getX(face*3):face*3,b=index?index.getX(face*3+1):face*3+1,c=index?index.getX(face*3+2):face*3+2,point=readVertex(a).add(readVertex(b)).add(readVertex(c)).multiplyScalar(1/3);selectedPartMesh.localToWorld(point);if(point.z<target.z-size.z*.18)continue;candidates.push({face,point,distance:point.distanceToSquared(target)});}candidates.sort((a,b)=>a.distance-b.distance);}else{for(let face=0;face<faceCount;face+=stride){const a=index?index.getX(face*3):face*3,b=index?index.getX(face*3+1):face*3+1,c=index?index.getX(face*3+2):face*3+2,point=readVertex(a).add(readVertex(b)).add(readVertex(c)).multiplyScalar(1/3);selectedPartMesh.localToWorld(point);candidates.push({face,point,distance:face});}}for(const candidate of candidates){const ndc=candidate.point.clone().project(camera),x=rect.left+(ndc.x+1)*rect.width/2,y=rect.top+(1-ndc.y)*rect.height/2;if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)continue;raycaster.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),camera);if(raycaster.intersectObject(selectedPartMesh,false).length)return{x,y,hit:true,face:candidate.face,region};}return null;},
 stlPartState:()=>{const requestedTarget=partsTargetSelect?.value||null,root=activeSection==="parts"?partsSTLRoot:(requestedTarget?.startsWith("stl-female-")?femalePartsRoot:externalAnatomyRoot),mesh=root.children.find(object=>object.userData?.stlPart),target=mesh?.userData?.stlCatalogId||null,matchesSelection=!!mesh&&target===requestedTarget;let worldVisible=!!mesh?.visible;for(let node=root;node;node=node.parent)worldVisible=worldVisible&&node.visible;return{activeSection,rootName:root.name||"STL preview root",rootVisible:!!root.visible,rootChildCount:root.children.length,partsBoneView,target,requestedTarget,loaded:matchesSelection,visible:matchesSelection&&!!mesh.visible,worldVisible:matchesSelection&&worldVisible,sourceFormat:mesh?.userData?.sourceFormat||null,triangleCount:mesh?.userData?.triangleCount||0,name:mesh?.name||null,sex:mesh?.userData?.stlSex||null,folder:mesh?.userData?.stlFolder||null,scale:mesh?.scale?.toArray?.()||null};},
 modelTabSTLState:()=>{const root=activeSection==="female"?femalePartsRoot:activeSection==="male"?maleSTLRoot:null,mesh=root?.children.find(object=>object.userData?.stlPart);let worldVisible=!!mesh?.visible;for(let node=root;node;node=node.parent)worldVisible=worldVisible&&node.visible;return{activeSection,selectedId:root?.userData?.selectedSTLId||null,rootName:root?.name||null,rootVisible:!!root?.visible,meshCount:root?.children.filter(object=>object.isMesh).length||0,meshName:mesh?.name||null,meshVisible:!!mesh?.visible,worldVisible};},
 femaleSTLBindingState:()=>{const mesh=femalePartsRoot.children.find(object=>object.isSkinnedMesh),sources=(femalePosingBody?.visibleMeshes||[]).filter(object=>object.isSkinnedMesh),source=sources.sort((a,b)=>b.geometry.getAttribute("position").count-a.geometry.getAttribute("position").count)[0];return{loaded:!!mesh,skinBound:!!mesh?.userData?.skinBound,sharesApprovedRig:!!mesh?.skeleton&&mesh.skeleton===source?.skeleton,boneCount:mesh?.skeleton?.bones?.length||0,vertexCount:mesh?.geometry?.getAttribute("position")?.count||0,skinIndexCount:mesh?.geometry?.getAttribute("skinIndex")?.count||0,transfer:mesh?.userData?.skinTransfer||null,pending:pendingFemaleAnatomy,bindingError:femaleSTLBindingError};},
 rotateGizmoState:()=>({active:rotateObjectMode,target:!!rotateGizmoTarget,axes:rotateGizmoRoot?.children.filter(item=>item.userData?.rotateAxis).map(item=>item.userData.rotateAxis)||[],dragAxis:rotateObjectDrag?.axis||null}),
 rotateRingPoint:axis=>{
  const ring=rotateGizmoRoot?.children.find(item=>item.userData?.rotateAxis===axis);
  if(!ring)return null;
  ring.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);
  const position=ring.geometry?.getAttribute("position"),rect=canvas.getBoundingClientRect(),raycaster=new THREE.Raycaster();
  if(!position)return null;
  for(let index=0;index<position.count;index+=3){
   const world=ring.localToWorld(new THREE.Vector3().fromBufferAttribute(position,index));
   const projected=world.clone().project(camera);
   const x=rect.left+(projected.x+1)*rect.width/2,y=rect.top+(1-projected.y)*rect.height/2;
   if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)continue;
   raycaster.setFromCamera(new THREE.Vector2(projected.x,projected.y),camera);
   const hit=raycaster.intersectObject(rotateGizmoRoot,true).find(item=>item.object.userData?.rotateAxis);
   if(hit?.object.userData.rotateAxis===axis)return{x,y,axis};
  }
  return null;
}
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
   <div class="group"><strong>Scene objects</strong><label class="note" for="stage-model-list">Select an object</label><select id="stage-model-list"><option value="">No models in scene</option></select><div class="button-row"><button class="action" id="stage-remove-model" type="button">Remove selected object</button><button class="action" id="stage-frame-scene" type="button">Frame scene</button></div></div>
   <div class="group"><strong>Move selected object</strong><div class="placement-grid"><label class="placement-control">Left / right <output id="stage-x-value">0.00</output><input id="stage-x" type="range" min="-2.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Forward / back <output id="stage-z-value">0.00</output><input id="stage-z" type="range" min="-2.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Height <output id="stage-y-value">0.00</output><input id="stage-y" type="range" min="-0.5" max="2.5" step="0.01" value="0"></label><label class="placement-control">Scale <output id="stage-scale-value">1.00</output><input id="stage-scale" type="range" min="0.5" max="1.8" step="0.01" value="1"></label></div><p class="note">You can also touch and drag a model in the viewing window to reposition it.</p></div>
   <div class="group"><strong>Selected model pose</strong><label class="note" for="stage-joint">Joint group</label><select id="stage-joint"><option value="shoulders">Shoulders · both</option><option value="elbows">Elbows · both</option><option value="wrists">Wrists · both</option><option value="hips">Hips · both</option><option value="knees">Knees · both</option><option value="ankles">Ankles · both</option><option value="spine">Spine</option><option value="neck">Neck</option><option value="pelvis">Pelvis</option></select><label class="note" for="stage-axis">Rotation axis</label><select id="stage-axis"><option value="x">X · flex / extend</option><option value="y">Y · turn</option><option value="z">Z · side movement</option></select><input id="stage-angle" type="range" min="-100" max="100" value="0" step="1"><div class="range-row"><span>-100°</span><strong id="stage-angle-value">0°</strong><span>+100°</span></div><div class="button-row"><button class="action" id="stage-neutral-pose" type="button">Neutral pose</button><button class="action" id="stage-copy-pose" type="button">Copy editor pose</button></div></div>
   <div class="group"><strong>Save / load scene</strong><label class="note" for="stage-scene-name">Scene name</label><input id="stage-scene-name" type="text" maxlength="48" placeholder="Name this scene"><button class="action primary" id="stage-save-scene" type="button">Save scene on this device</button><label class="note" for="stage-scene-list">Saved scenes</label><select id="stage-scene-list"><option value="">No saved scenes yet</option></select><button class="action" id="stage-load-scene" type="button">Load selected scene</button><p class="stage-status" id="stage-status" role="status" aria-live="polite">Add male and female models to start building a scene.</p></div>`;
  panel.append(stagingPanel);
  const stageItems=[];let stageSelected=null,stageDrag=null,stageBox=null;
  const stagePartChoice=document.getElementById("stage-part-choice");
  const stageCreatedParts=()=>{try{const rows=JSON.parse(localStorage.getItem("optimum-3d-editor-created-parts-v1")||"[]");return Array.isArray(rows)?rows.filter(row=>{const positions=row.geometry?.positions;return Array.isArray(positions)&&positions.length>=9&&positions.length%9===0&&positions.length/9<=20000&&positions.every(value=>Number.isFinite(value));}):[];}catch(_){return[];}};
  const stageRefreshParts=()=>{const previous=stagePartChoice.value;stagePartChoice.innerHTML="";const rows=stageCreatedParts();const empty=document.createElement("option");empty.value="";empty.textContent=rows.length?"Choose a created part":"No saved parts yet";stagePartChoice.append(empty);rows.forEach((part,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=(part.name||"Unnamed part")+" · "+(part.category||"Body Parts");stagePartChoice.append(option);});if([...stagePartChoice.options].some(option=>option.value===previous))stagePartChoice.value=previous;};
  const stageProfilesKey="optimum-3d-editor-model-profiles-v1",stageScenesKey="optimum-3d-editor-scenes-v1";
  // Keep existing offline profiles and scenes intact; unavailable model references are reported during load.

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
   stageSelect.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=stageItems.length?"Choose a scene object":"No objects in scene";stageSelect.append(empty);
   stageItems.forEach((item,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=(item.kind==="part"?"Saved part · ":item.sex==="female"?"Female · ":"Male · ")+item.name;stageSelect.append(option);});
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
  const stageDisposeItem=item=>{if(!item)return;scene.remove(item.root);if(item.kind!=="part")return;item.root.traverse(node=>{node.geometry?.dispose?.();const materials=Array.isArray(node.material)?node.material:[node.material];materials.forEach(material=>material?.dispose?.());});};
  const stageAdd=async(sex,profile=null)=>{
   if(stageItems.filter(item=>item.kind!=="part").length>=4){stageStatus.textContent="For iPhone performance, a scene is limited to four full models at once.";return null;}
   let ready=sex==="female"?femaleReady:maleReady;
   if(!ready){const loaded=sex==="female"?await loadFemaleModel():await loadMaleModel();ready=sex==="female"?femaleReady:maleReady;if(!loaded||!ready){stageStatus.textContent="The "+sex+" model could not be loaded.";return null;}}
   if(sex==="male"&&!maleSkinReady&&!await loadMaleSkin()){stageStatus.textContent="The male skin could not be loaded.";return null;}
   const source=stageCurrentRoot(sex);
   if(profile?.bodyModelId&&profile.bodyModelId!==stageCurrentId(sex)){stageStatus.textContent="Loading the saved "+sex+" body skin…";const loaded=sex==="female"?await setFemaleBodyModel(profile.bodyModelId):await setMaleBodyModel(profile.bodyModelId);if(!loaded){stageStatus.textContent="The saved model skin could not be loaded. Check the "+sex+" editor tab for its load error.";return null;}}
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
   stageItems.push(item);if(profile)stageApplyProfile(item,profile);stageSelectItem(item);stageFrame();stageStatus.textContent="Added "+item.name+". Touch and drag it to position it; pose controls affect only the selected copy.";return item;
  };
  const stageFrame=()=>{
   if(!stageItems.length)return;const bounds=new THREE.Box3();stageItems.forEach(item=>bounds.expandByObject(item.root));const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),span=Math.max(size.x,size.y,size.z,1);
   controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(span*.62,span*.48,span*2.45));camera.lookAt(center);controls.minDistance=.035;controls.maxDistance=12;controls.update();
  };
  const stageChoice=document.getElementById("stage-model-choice");
  const stageRefreshChoices=()=>{const previous=stageChoice.value;stageChoice.innerHTML='<option value="male">Current male model</option><option value="female">Current female model</option>';stageProfiles().forEach((profile,index)=>{const option=document.createElement("option");option.value="profile:"+index;option.textContent=(profile.section==="female"?"Saved female · ":"Saved male · ")+profile.name;stageChoice.append(option);});if([...stageChoice.options].some(option=>option.value===previous))stageChoice.value=previous;};
  window.addEventListener("optimum-created-parts-updated",stageRefreshParts);
  window.addEventListener("optimum-created-parts-updated",stageRefreshChoices);
  stageRefreshChoices();
  document.getElementById("stage-add-model").addEventListener("click",async()=>{const value=stageChoice.value;if(value.startsWith("profile:")){const profile=stageProfiles()[Number(value.slice(8))];if(!profile){stageStatus.textContent="That saved model could not be found on this device.";return;}await stageAdd(profile.section==="female"?"female":"male",profile);}else await stageAdd(value);});
  document.getElementById("stage-add-part").addEventListener("click",()=>{const record=stageCreatedParts()[Number(stagePartChoice.value)];if(!record){stageStatus.textContent="Choose a saved created part first.";return;}stageAddPart(record);});
  stageSelect.addEventListener("change",()=>stageSelectItem(stageItems[Number(stageSelect.value)]||null));
  document.getElementById("stage-remove-model").addEventListener("click",()=>{if(!stageSelected)return;const index=stageItems.indexOf(stageSelected);stageDisposeItem(stageSelected);stageItems.splice(index,1);stageSelectItem(stageItems[Math.max(0,index-1)]||null);stageStatus.textContent="Selected object removed from the scene.";});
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
  document.getElementById("stage-save-scene").addEventListener("click",()=>{const name=document.getElementById("stage-scene-name").value.trim();if(!name){stageStatus.textContent="Enter a scene name before saving.";return;}if(!stageItems.length){stageStatus.textContent="Add at least one model or saved part before saving a scene.";return;}const rows=stageScenes(),sceneData={name,items:stageItems.map(item=>item.kind==="part"?({kind:"part",name:item.name,partRef:item.partRef,position:item.root.position.toArray(),rotation:item.root.rotation.toArray().slice(0,3),scale:item.root.scale.toArray()}):({kind:"model",sex:item.sex,name:item.name,modelId:item.modelId,profileName:item.profileName,position:item.root.position.toArray(),rotation:item.root.rotation.toArray().slice(0,3),scale:item.root.scale.toArray(),pivots:stagePivots(item.sex).all.map(source=>({name:source.name,rotation:item.map.get(source)?.rotation.toArray().slice(0,3)||[0,0,0]})),bodyJoints:(item.sex==="female"?femalePosingBody:malePosingBody)?.all?.map(source=>({name:source.name,rotation:item.map.get(source)?.rotation.toArray().slice(0,3)||[0,0,0]}))||[]})),savedAt:new Date().toISOString()};const index=rows.findIndex(row=>row.name.toLowerCase()===name.toLowerCase());if(index>=0)rows[index]=sceneData;else rows.push(sceneData);try{localStorage.setItem(stageScenesKey,JSON.stringify(rows));stageRefreshScenes();stageSceneList.value=String(index>=0?index:rows.length-1);stageStatus.textContent="Scene saved on this device. Nothing was uploaded to a server.";}catch(error){stageStatus.textContent="Could not save scene: "+(error?.message||String(error));}});
  document.getElementById("stage-load-scene").addEventListener("click",async()=>{const saved=stageScenes()[Number(stageSceneList.value)];if(!saved)return;if(!Array.isArray(saved.items)||!saved.items.length){stageStatus.textContent="That saved scene has no usable objects. The current scene was left unchanged.";return;}if(saved.items.length>12||saved.items.filter(item=>item.kind!=="part").length>4){stageStatus.textContent="That saved scene exceeds the iPhone limits of twelve total objects or four full models. The current scene was left unchanged.";return;}const availableParts=stageCreatedParts();const partMatches=data=>availableParts.filter(part=>part.name===data.partRef?.name&&(part.category||"body-parts")===data.partRef?.category&&part.target===data.partRef?.target);const missingPart=saved.items.find(data=>data.kind==="part"&&(!data.partRef||partMatches(data).length!==1));if(missingPart){stageStatus.textContent="A saved part is missing or ambiguous in the Created Parts library: "+(missingPart.partRef?.name||missingPart.name||"Unnamed part")+". The current scene was left unchanged.";return;}const validVector=(value,length)=>value===undefined||Array.isArray(value)&&value.length===length&&value.every(Number.isFinite);const invalidObject=saved.items.find(data=>!data||!["part","model"].includes(data.kind)||(data.kind==="model"&&!["male","female"].includes(data.sex))||!validVector(data.position,3)||!validVector(data.rotation,3)||!validVector(data.scale,3)||data.scale?.some(value=>Math.abs(value)<1e-6)||(data.kind==="model"&&(!Array.isArray(data.pivots||[])||!Array.isArray(data.bodyJoints||[])||[...(data.pivots||[]),...(data.bodyJoints||[])].some(row=>!row||typeof row.name!=="string"||!validVector(row.rotation,3)))));if(invalidObject){stageStatus.textContent="That saved scene contains an invalid object or transform. The current scene was left unchanged.";return;}stageItems.forEach(stageDisposeItem);stageItems.length=0;stageSelectItem(null);const pending=saved.items;for(const data of pending){if(data.kind==="part"&&data.partRef){const partRecord=partMatches(data)[0];if(!partRecord){stageStatus.textContent="A saved part used by this scene is no longer in the Created Parts library: "+data.partRef.name;continue;}stageAddPart(partRecord);const partItem=stageItems[stageItems.length-1];if(partItem?.kind==="part"){partItem.root.position.fromArray(data.position||[0,0,0]);partItem.root.rotation.fromArray(data.rotation||[0,0,0]);partItem.root.scale.fromArray(data.scale||[1,1,1]);}continue;}if(stageItems.filter(item=>item.kind!=="part").length>=4)break;const savedProfile=stageProfiles().find(profile=>profile.section===data.sex&&profile.name===data.profileName);const item=await stageAdd(data.sex,savedProfile||{name:data.name,bodyModelId:data.modelId});if(!item||item.kind==="part"||item.name!==data.name){stageStatus.textContent="The scene could not be fully loaded because "+data.name+" failed to load. Successfully loaded objects remain available.";continue;}item.profileName=data.profileName;item.root.position.fromArray(data.position||[0,0,0]);item.root.rotation.fromArray(data.rotation||[0,0,0]);item.root.scale.fromArray(data.scale||[1,1,1]);const rotations=new Map((data.pivots||[]).map(row=>[row.name,row.rotation]));stagePivots(item.sex).all.forEach(source=>{const target=item.map.get(source),rotation=rotations.get(source.name);if(target&&rotation)target.rotation.fromArray(rotation);});const bodyRows=new Map((data.bodyJoints||[]).map(row=>[row.name,row.rotation]));(item.sex==="female"?femalePosingBody:malePosingBody)?.all?.forEach(source=>{const target=item.map.get(source),rotation=bodyRows.get(source.name);if(target&&rotation)target.rotation.fromArray(rotation);});}stageFrame();stageStatus.textContent="Scene loaded from this device.";});
  stageRefreshScenes();stageRefreshParts();window.addEventListener("optimum-created-parts-updated",stageRefreshParts);document.getElementById("staging-tab").addEventListener("click",stageRefreshParts);
  const stageRaycaster=new THREE.Raycaster(),stagePointer=new THREE.Vector2(),stageFloor=new THREE.Plane(new THREE.Vector3(0,1,0),0),stageHit=new THREE.Vector3();
  canvas.addEventListener("pointerdown",event=>{if(activeSection!=="staging"||!stageItems.length)return;const rect=canvas.getBoundingClientRect();stagePointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);camera.updateMatrixWorld(true);stageRaycaster.setFromCamera(stagePointer,camera);const hits=stageRaycaster.intersectObjects(stageItems.map(item=>item.root),true);if(!hits.length)return;const item=stageItems.find(entry=>entry.root===hits[0].object||entry.root.getObjectById(hits[0].object.id));if(!item)return;stageSelectItem(item);if(stageRaycaster.ray.intersectPlane(stageFloor,stageHit)){stageDrag={item,offset:item.root.position.clone().sub(stageHit),pointerId:event.pointerId};controls.enabled=false;canvas.setPointerCapture?.(event.pointerId);event.preventDefault();}}, {passive:false});
  canvas.addEventListener("pointermove",event=>{if(!stageDrag||activeSection!=="staging")return;const rect=canvas.getBoundingClientRect();stagePointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);stageRaycaster.setFromCamera(stagePointer,camera);if(stageRaycaster.ray.intersectPlane(stageFloor,stageHit)){stageDrag.item.root.position.x=stageHit.x+stageDrag.offset.x;stageDrag.item.root.position.z=stageHit.z+stageDrag.offset.z;stageSyncControls();if(stageBox)stageBox.update();}event.preventDefault();},{passive:false});
  const stageEndDrag=()=>{if(stageDrag){stageDrag=null;controls.enabled=true;}};canvas.addEventListener("pointerup",stageEndDrag);canvas.addEventListener("pointercancel",stageEndDrag);
  window.__optimum3DStaging={selectedRoot:()=>stageSelected?.root||null,selectableRoots:()=>stageItems.map(item=>item.root),refresh:()=>{if(stageBox)stageBox.update();stageSyncControls();},state:()=>{const models=stageItems.map(item=>{const bones=new Set();let skinnedMeshes=0;item.root.traverse(node=>{if(node.isSkinnedMesh&&node.skeleton){skinnedMeshes++;node.skeleton.bones.forEach(bone=>bones.add(bone));}});return{sex:item.sex,name:item.name,modelId:item.modelId,skinnedMeshes,bones};});let independentRigs=true;for(let a=0;a<models.length;a++)for(let b=a+1;b<models.length;b++)for(const bone of models[a].bones)if(models[b].bones.has(bone))independentRigs=false;return{count:stageItems.length,independentRigs,models:models.map(({bones,...model})=>model)};}};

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
  try{rigTransfer=await bindAlternateMaleSkin(root,visibleMeshes,id);window.__optimum3DMale.lastLoadProgress={id,stage:"weight-transfer-complete",meshCount:visibleMeshes.length,armPoseFit:root.userData.masterSkinFit?.armPoseFit||null};}
  catch(error){maleRoot.remove(root);throw new Error(source.label+" could not be attached to the approved Male rig: "+(error?.message||String(error)));}
  root.name=source.label+" · Shared Male Rig Articulated";
 }
 root.userData.nonArticulated=false;
 const result={id,label:source.label,source:source.file,scene:root,visibleMeshes,hiddenMeshes,height:size.y*scale*(root.userData.masterSkinFit?.scale||1),sourceHeight:size.y,normalizationScale:scale*(root.userData.masterSkinFit?.scale||1),articulated:true,rigTransfer,poseRig:nativeRig?poseRig:null,nativeRig:nativeRig||!!nativeRetarget,nativeRigRetargeted:!!nativeRetarget,nativeRigAudit:nativeRigRegistration.audit,nativeRigProfiles:nativeRigRegistration.profiles.map(profile=>profile.id)};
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
  const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";
  setStatus(creatorActive?"Model Creator skin library stopped":"Male model failed to load",!creatorActive);$("#view-hint").textContent=error?.message||String(error);return false;
 }
}
const femaleStaticModelSources={
 "free-base-female-v1":{file:"free_base_body_female_nude.glb",label:"Free Base Body Female"},
 "realistic-female-v1":{file:"realistic_female_body.glb",label:"Realistic Female Body"}
};
// The approved master rig is stable across alternate-model selections. Keep its
// neutral-pose spatial index so each newly selected body does not rebuild it.
const skinWeightTransferIndexes=new WeakMap();
async function bindAlternateBodySkin(root,visibleMeshes,masterRoot,masterBody,kind,modelId=null){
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
  const masterBounds=boundsInRigSpace(masterBody.scene),initialAlternateBounds=boundsInRigSpace(root,visibleMeshes);
  const masterSize=masterBounds.getSize(new THREE.Vector3()),initialAlternateSize=initialAlternateBounds.getSize(new THREE.Vector3());
  if(!(masterSize.y>0&&initialAlternateSize.y>0))throw new Error("Could not measure the master and alternate skin heights for scale matching.");
  // Match the alternate skin's overall height to the approved master skin.
  // This is a uniform scale, so the candidate's body proportions are preserved.
  const fitScale=masterSize.y/initialAlternateSize.y;
  if(!Number.isFinite(fitScale)||fitScale<.5||fitScale>2)throw new Error("The alternate skin needs an unsafe scale correction ("+fitScale.toFixed(3)+").");
  root.scale.multiplyScalar(fitScale);root.updateWorldMatrix(true,true);
  const alternateBounds=boundsInRigSpace(root,visibleMeshes);
  const masterCenter=masterBounds.getCenter(new THREE.Vector3()),alternateCenter=alternateBounds.getCenter(new THREE.Vector3());
  // After matching height, align the skin's centre and floor to the master rig.
  root.position.add(new THREE.Vector3(masterCenter.x-alternateCenter.x,masterBounds.min.y-alternateBounds.min.y,masterCenter.z-alternateCenter.z));
  root.updateWorldMatrix(true,true);
  const armPoseFit=kind==="male"&&modelId==="male-figure-study-v1"?fitMaleFigureStudyRestPose(THREE,root,visibleMeshes,masterRoot,skeleton):null;
  root.userData.masterSkinFit={scale:fitScale,masterHeight:masterSize.y,alternateHeightBeforeFit:initialAlternateSize.y,alternateHeightAfterFit:alternateBounds.getSize(new THREE.Vector3()).y,armPoseFit};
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
function bindAlternateMaleSkin(root,visibleMeshes,modelId){return bindAlternateBodySkin(root,visibleMeshes,maleRoot,malePosingBody,"male",modelId);}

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
 const result={id,label:source.label,source:source.file,scene:root,visibleMeshes,hiddenMeshes,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},height:size.y*scale*(root.userData.masterSkinFit?.scale||1),sourceHeight:size.y,normalizationScale:scale*(root.userData.masterSkinFit?.scale||1),articulated:true,rigTransfer,nativeRigAudit:nativeRigRegistration.audit,nativeRigProfiles:nativeRigRegistration.profiles.map(profile=>profile.id)};
 femaleStaticModels.set(id,result);return result;
}
function syncFemaleBodyVisibility(){
 const skinVisible=activeSection==="female"&&activeLayer==="skin",baseOrOverlay=femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1",creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";
 if(femalePosingBody){femalePosingBody.scene.visible=skinVisible&&(baseOrOverlay||creatorActive);if(creatorActive)for(const mesh of femalePosingBody.visibleMeshes||[])mesh.visible=false;}
 femaleOverlayVariant?.setVisible(skinVisible&&femaleBodyModelId==="female-overlay-v1");syncOverlayEditableCopies(femaleOverlayVariant);syncBaseEditableCopies("female",skinVisible&&femaleBodyModelId==="base-female-v1");
 for(const [id,model] of femaleStaticModels){const visible=skinVisible&&id===femaleBodyModelId;model.scene.visible=visible;if(creatorActive&&visible)for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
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
let modelCreatorComponentMeshes=new Map(),modelCreatorComponentSources=[],modelCreatorComponentKey=null,selectedModelCreatorComponent="head-neck",modelCreatorSelectedMesh=null,modelCreatorComponentWidths=new Map(),suppressModelCreatorAutoBuild=false;
const modelCreatorPartSourceInfo=new WeakMap();
window.__optimum3DModelCreatorState=()=>({
 components:Object.fromEntries(MODEL_CREATOR_BODY_COMPONENTS.map(component=>[component,{
  total:(modelCreatorComponentMeshes.get(component)||[]).length,
  maleFigureStudy:(modelCreatorComponentMeshes.get(component)||[]).filter(mesh=>mesh.userData.modelCreatorSourceModel==="male-figure-study-v1").length
 }])),
 sourceMeshes:modelCreatorComponentSources.filter(mesh=>mesh.userData.modelCreatorSourceModel==="male-figure-study-v1").length,
 built:!!modelCreatorComponentKey
});
const creatorComponentLabels={"head-neck":"Head & Neck","upper-torso":"Upper Torso","lower-torso":"Lower Torso","left-arm":"Left Arm","right-arm":"Right Arm","left-leg":"Left Leg","right-leg":"Right Leg","left-foot":"Left Foot","right-foot":"Right Foot"};
function hideModelCreatorSourceSkinMeshes(){
 const hide=body=>{for(const mesh of body?.visibleMeshes||[])mesh.visible=false;};
 hide(malePosingBody);hide(femalePosingBody);
 for(const model of maleStaticModels.values())hide(model);
 for(const model of femaleStaticModels.values())hide(model);
}
function clearModelCreatorComponentMeshes(restoreSources=true){
 for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){mesh.removeFromParent();mesh.geometry?.dispose();}
 if(restoreSources)for(const source of modelCreatorComponentSources)if(source?.parent)source.visible=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")!=="true";
 if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true")hideModelCreatorSourceSkinMeshes();
 modelCreatorComponentMeshes=new Map();modelCreatorComponentSources=[];modelCreatorComponentKey=null;modelCreatorSelectedMesh=null;modelCreatorComponentWidths=new Map();modelCreatorPlacedComponents?.clear?.();
 const width=document.querySelector("#creator-component-width"),widthValue=document.querySelector("#creator-component-width-value"),widthReset=document.querySelector("#creator-component-width-reset");if(width){width.value="100";width.disabled=true;}if(widthValue)widthValue.textContent="100%";if(widthReset)widthReset.disabled=true;
 const select=document.querySelector("#creator-component-select");
 if(select){select.innerHTML='<option value="">Split the selected model first</option>';select.disabled=true;}
}
function hideModelCreatorComponentMeshes(){
 for(const source of modelCreatorComponentSources)if(source?.parent)source.visible=true;
 for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes)mesh.visible=false;
 modelCreatorPlacedComponents.clear();
 const select=document.querySelector("#creator-component-select");if(select)select.disabled=true;
 syncModelCreatorWidthControl();
 syncMaleBodyVisibility();syncFemaleBodyVisibility();
}
const creatorSkinModelLabels={
 "base-male-v1":"Male 1 · Base",
 "male-figure-study-v1":"Male 3 · Figure Study",
 "male-anatomy-figure-v1":"Male 4 · Anatomy Figure",
 "male-by-william-v1":"Male 6 · William",
 "base-female-v1":"Female 1 · Base",
 "free-base-female-v1":"Female 2 · Free Base",
 "realistic-female-v1":"Female 3 · Realistic"
};
let modelCreatorPlacedComponents=new Map();
function showModelCreatorRegion(component){
 if(!MODEL_CREATOR_BODY_COMPONENTS.includes(component))return false;
 selectedModelCreatorComponent=component;
 const select=document.querySelector("#creator-component-select"),meshes=modelCreatorComponentMeshes.get(component)||[];
 const variants=new Map();
 for(const mesh of meshes){
  const modelId=mesh.userData.modelCreatorSourceModel||"selected";
  if(!variants.has(modelId))variants.set(modelId,[]);
  variants.get(modelId).push(mesh);
 }
 if(select){
  select.innerHTML='<option value="">Choose a '+(creatorComponentLabels[component]||"body region")+' skin…</option>';
  for(const [modelId,items] of variants){
   const option=document.createElement("option");option.value=component+"|"+modelId;
   option.textContent=(creatorSkinModelLabels[modelId]||items[0].userData.modelCreatorSourceLabel||"Selected skin")+" · "+items.length+" mesh"+(items.length===1?"":"es");
   select.append(option);
  }
  select.value="";select.disabled=!variants.size;
 }
 syncModelCreatorWidthControl();
 const status=document.querySelector("#creator-component-status");
 if(status)status.textContent=(creatorComponentLabels[component]||"Body region")+" selected. Choose from all available skin models for this region; other placed regions stay on the skeleton.";
 return variants.size>0;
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
  const name=mesh.name||"Skin mesh",position=mesh.geometry?.getAttribute("position"),skinIndex=mesh.geometry?.getAttribute("skinIndex"),skinWeight=mesh.geometry?.getAttribute("skinWeight");
  if(!mesh.isSkinnedMesh||!mesh.skeleton){issues.push(name+" is not rigged.");continue;}
  const sharesMasterBones=!!masterSkeleton&&mesh.skeleton.bones.length===masterSkeleton.bones.length&&mesh.skeleton.bones.every((bone,index)=>bone===masterSkeleton.bones[index]);
  if(masterSkeleton&&mesh.skeleton!==masterSkeleton&&!sharesMasterBones)issues.push(name+" is not bound to the approved "+sex+" skeleton.");
  if(!position||!skinIndex||!skinWeight){issues.push(name+" is missing required skinning attributes.");continue;}
  if(skinIndex.itemSize<4||skinWeight.itemSize<4||skinIndex.count!==position.count||skinWeight.count!==position.count){issues.push(name+" has incomplete or mismatched skinning attributes.");continue;}
  const boneCount=mesh.skeleton.bones.length;let invalidIndices=0,invalidWeights=0,unweightedVertices=0;
  for(let vertex=0;vertex<position.count;vertex++){
   let totalWeight=0;
   for(let slot=0;slot<4;slot++){
    const index=slot===0?skinIndex.getX(vertex):slot===1?skinIndex.getY(vertex):slot===2?skinIndex.getZ(vertex):skinIndex.getW(vertex),weight=slot===0?skinWeight.getX(vertex):slot===1?skinWeight.getY(vertex):slot===2?skinWeight.getZ(vertex):skinWeight.getW(vertex);
    if(!Number.isInteger(index)||index<0||index>=boneCount)invalidIndices++;
    if(!Number.isFinite(weight)||weight<0)invalidWeights++;
    else totalWeight+=weight;
   }
   if(!(totalWeight>1e-8))unweightedVertices++;
  }
  if(invalidIndices)issues.push(name+" has "+invalidIndices+" skin indices outside its skeleton.");
  if(invalidWeights)issues.push(name+" has "+invalidWeights+" invalid skin weights.");
  if(unweightedVertices)issues.push(name+" has "+unweightedVertices+" vertices with no usable skin weights.");
  if(masterSkeleton&&mesh.skeleton.bones.length!==masterSkeleton.bones.length)issues.push(name+" has an incompatible bone count.");
 }
 return{compatible:issues.length===0,sex,masterBoneCount:masterSkeleton?.bones?.length||0,meshCount:meshes.length,issues};
}
let modelCreatorBuildInProgress=false;
async function buildModelCreatorComponents(){
 const panel=document.querySelector("#model-creator-selector");if(!panel||panel.hidden)return false;
 if(modelCreatorBuildInProgress)return false;
 modelCreatorBuildInProgress=true;
 const selector=document.querySelector("#creator-model-select"),rebuildButton=document.querySelector("#creator-split-model");
 const finishBuild=()=>{modelCreatorBuildInProgress=false;if(selector)selector.disabled=false;if(rebuildButton)rebuildButton.disabled=false;tabs.forEach(tab=>tab.disabled=false);};
 if(selector)selector.disabled=true;if(rebuildButton)rebuildButton.disabled=true;tabs.forEach(tab=>tab.disabled=true);
 const status=document.querySelector("#creator-component-status");
 if(activeLayer!=="skin"){if(status)status.textContent="Model Creator is preparing the skin assembly view.";activeLayer="skin";}
 const sex=activeSection==="female"?"female":"male",isFemale=sex==="female";
 const choice=String(selector?.value||"male:base-male-v1");
 const savedChoice=choice.startsWith("saved:");
 const originalId=isFemale?femaleBodyModelId:maleBodyModelId;
 const catalogIds=isFemale?["base-female-v1",...Object.keys(femaleStaticModelSources)]:["base-male-v1",...Object.keys(maleStaticModelSources).filter(id=>id!=="male-muscle-detail-v1")];
 const restoreId=catalogIds.includes(originalId)?originalId:catalogIds[0];
 const desiredKey=sex+":all-approved-skins";
 if(modelCreatorComponentKey===desiredKey&&modelCreatorComponentMeshes.size){
  // Re-entering Model Creator reuses the cached split meshes, but must rebuild
  // the clean assembly visibility state after hideModelCreatorComponentMeshes().
  for(const source of modelCreatorComponentSources)if(source?.parent)source.visible=false;
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes)mesh.visible=false;
  modelCreatorPlacedComponents.clear();modelCreatorSelectedMesh=null;
  if(isFemale){
   if(femalePosingBody)femalePosingBody.scene.visible=true;
   for(const model of femaleStaticModels.values()){model.scene.visible=true;for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
  }else{
   if(malePosingBody)malePosingBody.scene.visible=true;
   for(const model of maleStaticModels.values()){model.scene.visible=true;for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
  }
  selectedModelCreatorComponent=MODEL_CREATOR_BODY_COMPONENTS.find(component=>modelCreatorComponentMeshes.has(component))||"head-neck";
  const cachedSelect=document.querySelector("#creator-component-select");
  if(cachedSelect){cachedSelect.innerHTML='<option value="">Tap a skeleton region to choose its skin component</option>';cachedSelect.disabled=true;}
  syncModelCreatorWidthControl();
  if(status)status.textContent="Skin component library ready. Tap a skeleton area to start a fresh assembly.";
  finishBuild();return true;
 }
 clearModelCreatorComponentMeshes(true);modelCreatorPlacedComponents=new Map();
 try{
  if(isFemale){if(!femaleReady&&!await loadFemaleModel())throw new Error("The approved female skeleton could not be loaded.");if(!femaleReady)throw new Error("The approved female skeleton is unavailable.");}
  else{if(!maleReady&&!await loadMaleModel())throw new Error("The approved male skeleton could not be loaded.");if(!await loadMaleSkin())throw new Error("The approved male skin could not be loaded.");}
  let totalParts=0,validatedModels=0;const failedModels=[];
  for(const [modelIndex,id] of catalogIds.entries()){
   try{
    if(status)status.textContent="Preparing "+(creatorSkinModelLabels[id]||id)+" ("+(modelIndex+1)+"/"+catalogIds.length+") for the "+sex+" skin library…";
    if(isFemale){
     if(id==="base-female-v1"){if(!await setFemaleBodyModel(id))throw new Error("Female Base skin could not be selected.");}
     else if(!await setFemaleBodyModel(id))throw new Error((creatorSkinModelLabels[id]||id)+" could not be loaded.");
    }else{
     if(id==="base-male-v1"){if(!await setMaleBodyModel(id))throw new Error("Male Base skin could not be selected.");}
     else if(!await setMaleBodyModel(id)){const detail=window.__optimum3DMale?.lastLoadError;throw new Error((creatorSkinModelLabels[id]||id)+" could not be loaded."+(detail?" "+detail:""));}
    }
    const compatibility=validateModelCreatorSkinCompatibility();
    if(!compatibility.compatible)throw new Error((creatorSkinModelLabels[id]||id)+" is not safely bound to the approved "+sex+" skeleton: "+compatibility.issues.join(" "));
    const sources=getCurrentEditableMeshes().filter(mesh=>mesh?.isSkinnedMesh&&mesh.skeleton);
    if(!sources.length)throw new Error((creatorSkinModelLabels[id]||id)+" has no articulated skin meshes.");
    for(const source of sources){
     const boneNames=source.skeleton.bones.map(bone=>bone.name),sourcePosition=source.geometry.getAttribute("position");
     if(!source.userData.modelCreatorBasePositions||source.userData.modelCreatorBasePositions.length!==sourcePosition.count*3)source.userData.modelCreatorBasePositions=captureModelCreatorBasePositions(source);
     source.userData.modelCreatorComponentWidths||={};
     source.userData.modelCreatorSourceModel=id;
     source.userData.modelCreatorSourceLabel=creatorSkinModelLabels[id]||id;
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
      part.name=(source.name||"Body skin")+" · "+creatorComponentLabels[component]+" · "+id;
      part.userData={...source.userData,modelCreatorComponent:component,modelCreatorSourceName:source.name||"unnamed skin mesh",modelCreatorSourceModel:id,modelCreatorSourceLabel:creatorSkinModelLabels[id]||id};
      modelCreatorPartSourceInfo.set(part,{source,sourceVertexIndices:split.sourceVertexIndices,uniqueSourceVertexIndices:[]});
      const partPosition=part.geometry.getAttribute("position");part.userData.modelCreatorBasePositions=new partPosition.array.constructor(partPosition.array);
      part.geometry.computeBoundingBox();part.userData.modelCreatorWidthCenter=part.geometry.boundingBox.getCenter(new THREE.Vector3());
      part.visible=false;source.parent?.add(part);
      if(!modelCreatorComponentMeshes.has(component))modelCreatorComponentMeshes.set(component,[]);
      modelCreatorComponentMeshes.get(component).push(part);totalParts++;
     }
     source.visible=false;
    }
    validatedModels++;
   }catch(error){
    const label=creatorSkinModelLabels[id]||id,reason=error?.message||String(error);
    failedModels.push({id,label,reason});
    let removed=0;
    for(const [component,meshes] of modelCreatorComponentMeshes){
     const kept=[];
     for(const mesh of meshes){
      if(mesh.userData?.modelCreatorSourceModel===id){
       mesh.removeFromParent();mesh.geometry?.dispose();modelCreatorPartSourceInfo.delete(mesh);removed++;
      }else kept.push(mesh);
     }
     if(kept.length)modelCreatorComponentMeshes.set(component,kept);else modelCreatorComponentMeshes.delete(component);
    }
    totalParts=Math.max(0,totalParts-removed);
    modelCreatorComponentSources=modelCreatorComponentSources.filter(source=>source.userData?.modelCreatorSourceModel!==id);
    const failedModel=id==="base-"+sex+"-v1"?(isFemale?femalePosingBody:malePosingBody):(isFemale?femaleStaticModels.get(id):maleStaticModels.get(id));
    for(const source of failedModel?.visibleMeshes||[])source.visible=false;
    if(status)status.textContent="Skipped "+label+" because it could not be safely aligned. Continuing with the other "+sex+" skins…";
   }
  }
  const sourceOwners=new Map();
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){
   const info=modelCreatorPartSourceInfo.get(mesh),source=info?.source,indices=info?.sourceVertexIndices||[];
   if(!sourceOwners.has(source))sourceOwners.set(source,new Map());
   const owners=sourceOwners.get(source);for(const index of indices)owners.set(index,(owners.get(index)||0)+1);
  }
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes){
   const info=modelCreatorPartSourceInfo.get(mesh),owners=sourceOwners.get(info?.source),indices=info?.sourceVertexIndices||[];
   if(info)info.uniqueSourceVertexIndices=indices.filter(index=>owners?.get(index)===1);
  }
  const available=MODEL_CREATOR_BODY_COMPONENTS.filter(component=>(modelCreatorComponentMeshes.get(component)||[]).length);
  if(!available.length)throw new Error("No anatomical components could be extracted from the selected skin library."+(failedModels.length?" "+failedModels.map(item=>item.label+": "+item.reason).join(" | "):""));
  const componentSelect=document.querySelector("#creator-component-select");
  if(componentSelect){componentSelect.innerHTML='<option value="">Tap a skeleton region to choose its skin component</option>';componentSelect.disabled=true;}
  selectedModelCreatorComponent=available[0];modelCreatorSelectedMesh=null;
  const restoredWidths=Object.assign({},...modelCreatorComponentSources.map(source=>source.userData.modelCreatorComponentWidths||{}));
  for(const component of available){const factor=Number(restoredWidths[component]);modelCreatorComponentWidths.set(component,Number.isFinite(factor)&&factor>0?factor:1);}
  modelCreatorComponentKey=desiredKey;
  for(const [component,width] of Object.entries(restoredWidths))if(modelCreatorComponentMeshes.has(component)&&Number(width)!==1)applyModelCreatorComponentWidth(component,Number(width));
  if(isFemale){
   if(femaleBodyModelId!==restoreId)await setFemaleBodyModel(restoreId);
   if(femalePosingBody)femalePosingBody.scene.visible=true;
   for(const model of femaleStaticModels.values()){model.scene.visible=true;for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
  }else{
   if(maleBodyModelId!==restoreId)await setMaleBodyModel(restoreId);
   if(malePosingBody)malePosingBody.scene.visible=true;
   for(const model of maleStaticModels.values()){model.scene.visible=true;for(const mesh of model.visibleMeshes||[])mesh.visible=false;}
  }
  for(const meshes of modelCreatorComponentMeshes.values())for(const mesh of meshes)mesh.visible=false;
  syncModelCreatorWidthControl();
  if(status)status.textContent=validatedModels+" compatible "+sex+" skin models split into "+totalParts+" region meshes. Tap a skeleton area to choose its skin model; placed regions remain visible and every section shares the approved "+sex+" rig."+(failedModels.length?" Skipped incompatible skin models: "+failedModels.map(item=>item.label+" — "+item.reason).join(" | "):"");
  finishBuild();return true;
 }catch(error){
  clearModelCreatorComponentMeshes(true);
  try{
   if(isFemale){if(femaleBodyModelId!==restoreId)await setFemaleBodyModel(restoreId);if(femalePosingBody)femalePosingBody.scene.visible=true;}
   else{if(maleBodyModelId!==restoreId)await setMaleBodyModel(restoreId);if(malePosingBody)malePosingBody.scene.visible=true;}
  }catch(restoreError){if(status)status.textContent="Library build failed, and the previous skin could not be restored: "+(restoreError?.message||String(restoreError));}
  const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";
  if(creatorActive){hideModelCreatorSourceSkinMeshes();setStatus("Model Creator skin library stopped",false);}
  finishBuild();
  if(status&&!status.textContent.startsWith("Library build failed"))status.textContent="Could not build the skin library safely: "+(error?.message||String(error));
  return false;
 }
}
document.querySelector("#creator-split-model")?.addEventListener("click",()=>{
 modelCreatorComponentKey=null;void buildModelCreatorComponents();
});
canvas.addEventListener("click",event=>{
 if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")!=="true"||modelCreatorBuildInProgress)return;
 const roots=activeSection==="female"?femaleRoot:maleRoot;
 roots.updateMatrixWorld(true);camera.updateMatrixWorld(true);
 const skeletonMeshes=[];roots.traverse(object=>{if(object.isMesh&&object.userData?.skeletonLayer&&object.visible)skeletonMeshes.push(object);});
 const hit=partsPointerRay(event).intersectObjects(skeletonMeshes,false).find(item=>item.object?.isMesh);
 if(!hit)return;const component=classifyBodyBoneComponent(hit.object.name);
 if(component&&modelCreatorComponentMeshes.has(component))showModelCreatorRegion(component);
});

document.querySelector("#creator-component-select")?.addEventListener("change",event=>{
 const [component,modelId]=String(event.currentTarget.value||"").split("|"),meshes=modelCreatorComponentMeshes.get(component)||[];
 if(!component||!modelId)return;
 const selected=meshes.filter(mesh=>mesh.userData.modelCreatorSourceModel===modelId);if(!selected.length)return;
 for(const mesh of modelCreatorPlacedComponents.get(component)||[])mesh.visible=false;
 for(const mesh of selected)mesh.visible=true;
 modelCreatorPlacedComponents.set(component,selected);selectedModelCreatorComponent=component;modelCreatorSelectedMesh=selected[0];
 syncModelCreatorWidthControl();const status=document.querySelector("#creator-component-status");if(status)status.textContent=(creatorSkinModelLabels[modelId]||modelId)+" "+(creatorComponentLabels[component]||"body region")+" added over the matching skeleton. Other placed regions remain visible.";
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
  if(section==="parts"&&activeSection!=="parts"&&!partsWorkspaceInitialized){if(partsTargetSelect)partsTargetSelect.value="none";partsTool="select";if(partsToolSelect)partsToolSelect.value="select";partsWorkspaceInitialized=true;}
  const modelCreatorPanel=document.querySelector("#model-creator-selector");
  if(modelCreatorPanel)modelCreatorPanel.hidden=!modelCreator;
  const viewerPartSelector=document.querySelector("#viewer-part-selector");
  if(viewerPartSelector)viewerPartSelector.hidden=modelCreator;
  saveSectionCamera(activeSection);if(section==="parts"&&(activeSection==="male"||activeSection==="female"))viewerPartsSex=activeSection;if(activeSection==="parts"&&section!=="parts"){const saved=window.__optimumAppearance?.state?.();partsSTLRoot.visible=false;femalePartsRoot.visible=false;maleSTLRoot.visible=false;if(saved?.male)applyAppearanceSelection("male",saved.male);if(saved?.female)applyAppearanceSelection("female",saved.female);partsPreviewSelection={sex:null,kind:null,value:null};}activeSection=section;if(section==="female"&&!femaleReady&&!modelCreator)void loadFemaleModel();if(section==="male"&&!modelCreator&&activeLayer==="skin"&&maleReady&&!maleSkinReady)void loadMaleSkin();refreshViewerPartSelectors(section==="female"?"female":section==="male"?"male":viewerPartsSex);femalePartsRoot.visible=section==="female"&&activeLayer==="skin"&&!!femalePartsRoot.userData.selectedSTLId&&femalePartsRoot.children.length>0;maleSTLRoot.visible=section==="male"&&activeLayer==="skin"&&!!maleSTLRoot.userData.selectedSTLId&&maleSTLRoot.children.length>0;syncBodyModelSelectors();if(modelCreator){$("#male-body-model-selector").hidden=true;$("#female-body-model-selector").hidden=true;activeLayer="skin";}if(section==="parts"){syncPartsMainModelSelector();applyPartsVisibility();}syncModelEditComponentOptions();const male=section==="male",female=section==="female",parts=section==="parts",staging=section==="staging";partsAssemblyRoot.visible=parts&&partsTargetSelect?.value==="assembly";syncLegacyAttachmentParent();if(male&&activeLayer==="skin"&&externalAnatomySelect.value==="legacy-1")selectExternalAnatomy();controls.minDistance=.035;controls.maxDistance=staging?12:6;
  if(partsViewToolbar)partsViewToolbar.hidden=!parts;
 $("#model-editing-widget").hidden=!(!parts&&(male||female));$("#model-erasing-widget").hidden=!(!parts&&(male||female));
 modelEditTool="select";if($("#model-edit-tool"))$("#model-edit-tool").value="select";canvas.style.cursor="default";syncControlCentreModes();
  if(!staging){maleAppearance?.setVisible(male);femaleAppearance?.setVisible(female);maleAppearance?.setClothingVisible?.(male&&activeLayer==="skin");femaleAppearance?.setClothingVisible?.(female&&activeLayer==="skin");}
  maleSkinRoot.visible=false;femaleSkinRoot.visible=false;femaleSkinLayer?.setVisible(false);
  if(!staging){syncMaleBodyVisibility();syncFemaleBodyVisibility();syncFemaleRigControls();}
  if(!staging){maleRoot.traverse(o=>{if(o.userData?.skinLayer){if(o.userData?.legacyAnatomyPart)o.visible=!parts&&externalAnatomySelect.value==="legacy-1"&&male&&activeLayer==="skin"&&!partsLegacyRemoved;else o.visible=!parts&&!!o.userData?.posingBody&&!o.userData?.modelEditSourceHidden&&male&&activeLayer==="skin";}});syncMaleBodyVisibility();}
  legacyAnatomyRoot.visible=parts?(partsTargetSelect?.value==="legacy-1"&&!partsBoneView&&!partsLegacyRemoved):(externalAnatomySelect.value==="legacy-1"&&(male&&activeLayer==="skin")&&!partsLegacyRemoved);syncLegacyPelvicSurfaceVisibility();
  partsSTLRoot.visible=parts&&!!partsTargetSelect?.value?.startsWith("stl-")&&!partsBoneView;
  maleSTLRoot.visible=male&&activeLayer==="skin"&&!!maleSTLRoot.userData.selectedSTLId&&maleSTLRoot.children.length>0;
  externalAnatomyRoot.visible=parts?(partsTargetSelect?.value==="external"&&!partsBoneView):(male&&externalAnatomyAttached);
  skinLayerNotice.hidden=activeLayer==="skin"||parts||(male&&maleReady)||(female&&femaleSkinLayer?.ready);
  skinLayerNotice.textContent=female?"The female skin layer follows the articulated rig. Select Skeleton to inspect the bones underneath.":"The male skin shell is a separate articulated layer. Select Skeleton to inspect the rig underneath.";
  canvas.style.display="block";label.style.display="";hint.style.display="";
  placeholder.hidden=true;rigPanel.hidden=parts||staging||modelCreator;stagingPanel.hidden=!staging;$("#apparel-panel").hidden=!parts;document.querySelector(".layer-tabs").hidden=true;
  maleRoot.visible=male||parts;femaleRoot.visible=female;if(parts){refreshPartsEditor();syncPartsViewButtons();syncPartsEmptyState();}stageItems.forEach(item=>item.root.visible=staging);if(staging){stageRefreshChoices();label.textContent="STAGING · MULTI-MODEL SCENE";hint.textContent="Touch a model to select it, then drag to reposition · Orbit with empty-space drag";setStatus("Scene staging ready");stageRefresh();if(stageItems.length)stageFrame();}
  document.querySelectorAll('[data-widget-id="saved-models"],[data-widget-id="parts-library"]').forEach(widget=>widget.hidden=parts);
  document.querySelectorAll('[data-widget-id="external-anatomy"],[data-widget-id="interchangeable-assembly"],[data-widget-id="apparel-placement"]').forEach(widget=>widget.hidden=!male);
  document.querySelectorAll('[data-appearance-panel="male"]').forEach(widget=>{const partsWidget=!!widget.closest("#apparel-panel");widget.hidden=partsWidget?!(parts&&viewerPartsSex==="male"):!male;});
  document.querySelectorAll('[data-appearance-panel="female"]').forEach(widget=>{const partsWidget=!!widget.closest("#apparel-panel");widget.hidden=partsWidget?!(parts&&viewerPartsSex==="female"):!female;});
  document.querySelectorAll('[data-widget-id="female-breast-controls"]').forEach(widget=>widget.hidden=!female);
  if(!staging){maleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=parts?(!partsHideMain&&partsBoneView&&/^pelvis$/i.test(o.name)):modelCreator?true:!(male&&activeLayer==="skin");});femaleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=modelCreator?true:!(female&&activeLayer==="skin");});}
  if(male||female){joints=male?maleJoints:femaleJoints;pivots=male?malePivots:femalePivots;label.textContent=male?(activeLayer==="skin"&&maleSkinReady?"MALE SKIN · ARTICULATED OUTER SHELL":"MALE SKELETON · ARTICULATED RIG"):(activeLayer==="skin"&&femaleSkinLayer?.ready?((femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1"||!!femaleStaticModels.get(femaleBodyModelId)?.articulated)?"FEMALE SKIN · ARTICULATED OUTER SHELL":"FEMALE SKIN · NON-ARTICULATED MODEL"):((femaleBodyModelId==="base-female-v1"||femaleBodyModelId==="female-overlay-v1")?"FEMALE SKELETON · ARTICULATED RIG":"FEMALE SKELETON · ARTICULATED REFERENCE"));
   if(male&&maleReady){if(!restoreSectionCamera("male"))frameModel(maleRoot);}if(female&&femaleReady){if(!restoreSectionCamera("female"))frameModel(femaleRoot);}
   setStatus(male?(maleReady?"New male skeleton ready":"Loading new male skeleton"):(femaleReady?"New female skeleton ready":"Loading new female skeleton"));
  }else if(staging){label.textContent="STAGING · MULTI-MODEL SCENE";hint.textContent="Touch a model to select it, then drag to reposition · Orbit with empty-space drag";if(!stageItems.length){controls.target.set(0,.85,0);camera.position.set(0,1.2,3.5);controls.update();}setStatus("Scene staging ready");}else{const selectedTarget=partsTargetSelect?.value||"none",femaleSTL=selectedTarget.startsWith("stl-female-");title.textContent=copy.parts[0];description.textContent=copy.parts[1];label.textContent=femaleSTL?"FEMALE STL PART · PARTS & APPAREL":selectedTarget.startsWith("stl-male-")?"MALE STL PART · PARTS & APPAREL":"EXTERNAL ANATOMY · PARTS & APPAREL";label.style.display="none";hint.textContent="Drag to orbit · Pinch or scroll to zoom";if(!restoreSectionCamera("parts")){controls.target.set(0,.88,.12);camera.position.set(.78,.96,.74);controls.update();}setStatus(femaleSTL?"Female STL viewer ready":selectedTarget.startsWith("stl-male-")?"Male STL viewer ready":"Parts & apparel viewer ready");}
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
  if(activeSection==="male"&&activeLayer==="skin"&&externalAnatomySelect.value==="legacy-1"&&legacyAnatomyRoot.children.length)selectExternalAnatomy();
  // Keep the skeleton visible as the underlying reference. The separate skin
  // groups are ready for independent loading/removal once skin assets exist.
  maleSkinRoot.visible=false;
  maleRoot.traverse(o=>{if(o.userData?.skinLayer){if(o.userData?.legacyAnatomyPart)o.visible=activeSection==="male"&&activeLayer==="skin"&&externalAnatomySelect.value==="legacy-1"&&!partsLegacyRemoved;else o.visible=!!o.userData?.posingBody&&!o.userData?.modelEditSourceHidden&&activeSection==="male"&&activeLayer==="skin";}if(o.userData?.skeletonLayer)o.visible=creatorActive&&activeSection==="male"?true:!(activeSection==="male"&&activeLayer==="skin");});
  const shoulderTransitions=maleRoot.userData.maleSkinSections?.["shoulder-web"];if(shoulderTransitions)shoulderTransitions.visible=activeSection==="male"&&activeLayer==="skin";

  femaleSkinRoot.visible=false;femaleSkinLayer?.setVisible(false);
  syncMaleBodyVisibility();
  syncFemaleBodyVisibility();syncFemaleRigControls();
  maleAppearance?.setClothingVisible?.(activeSection==="male"&&activeLayer==="skin");
  femaleAppearance?.setClothingVisible?.(activeSection==="female"&&activeLayer==="skin");
  femaleRoot.traverse(o=>{if(o.userData?.skeletonLayer)o.visible=creatorActive&&activeSection==="female"?true:!(activeSection==="female"&&activeLayer==="skin");});
  femalePartsRoot.visible=activeSection==="female"&&activeLayer==="skin"&&!!femalePartsRoot.userData.selectedSTLId&&femalePartsRoot.children.length>0;
  maleSTLRoot.visible=activeSection==="male"&&activeLayer==="skin"&&!!maleSTLRoot.userData.selectedSTLId&&maleSTLRoot.children.length>0;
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
 const creatorModelSelect=$("#creator-model-select");
 creatorModelSelect?.addEventListener("change",()=>{
  if(!modelCreatorTab)return;
  clearModelCreatorComponentMeshes(true);
  const choice=String(creatorModelSelect.value||"male:base-male-v1");
  if(choice.startsWith("saved:")){
   const [,sex,indexText]=choice.split(":"),index=Number(indexText),profile=profileStore()[index];
   if(!profile)return;
   suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
   if(modelList)modelList.value=String(index);
   $("#model-load")?.click();
   return;
  }
  const [sex,id]=choice.split(":");
  suppressModelCreatorAutoBuild=true;select(modelCreatorTab);suppressModelCreatorAutoBuild=false;
  void (async()=>{
   if(sex==="female"){if(femaleBodyModelSelect)femaleBodyModelSelect.value=id;await setFemaleBodyModel(id);}
   else{if(maleBodyModelSelect)maleBodyModelSelect.value=id;await setMaleBodyModel(id);}
   if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true")buildModelCreatorComponents();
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
 const modelNameInput=$("#control-save-name"),modelList=$("#model-saved-list"),modelStatus=$("#model-save-status");
 const setModelSaveStatus=message=>{if(modelStatus)modelStatus.textContent=message;const centreStatus=$("#control-centre-status");if(centreStatus)centreStatus.textContent=message;};
 const partLibrary=$("#model-part-library"),partStatus=$("#model-part-status");
 const profileStore=()=>{try{const v=JSON.parse(localStorage.getItem(modelProfilesKey)||"[]");return Array.isArray(v)?v:[];}catch(_){return[];}};
 const refreshComponentLibrary=()=>{if(!partLibrary)return;const saved=readPartsSaves().map((record,index)=>({record,index})).filter(({record})=>record.name&&record.target),created=readCreatedParts().map((record,index)=>({record,index})).filter(({record})=>record.name&&record.geometry?.positions?.length),body=readBodyComponents().map((record,index)=>({record,index})).filter(({record})=>record.name&&(record.payloadKey||record.payload||record.attributes?.position));partLibrary.innerHTML="";const empty=document.createElement("option");empty.value="";empty.textContent=saved.length||created.length||body.length?"Choose a saved part":"No saved parts yet";partLibrary.append(empty);const category=value=>(value||"body-parts").replace(/-/g," ");body.forEach(({record,index})=>{const option=document.createElement("option");option.value="body:"+index;option.textContent=record.name+" · "+category(record.category)+" · "+record.sex+" · Body component";partLibrary.append(option);});created.forEach(({record,index})=>{const o=document.createElement("option");o.value="created:"+index;o.textContent=record.name+" · "+category(record.category)+" · "+(record.sex||"custom")+" · Created part";partLibrary.append(o);});saved.forEach(({record,index})=>{const o=document.createElement("option");o.value="saved:"+index;o.textContent=record.name+" · "+category(record.category)+" · Saved edit";partLibrary.append(o);});refreshViewerPartSelectors(activeSection==="female"?"female":activeSection==="male"?"male":viewerPartsSex);};
 const encodePaintBytes=bytes=>{let binary="";for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));return btoa(binary);};
 const decodePaintBytes=value=>{const binary=atob(String(value||"")),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes;};
 function captureModelProfile(name){
  const section=activeSection==="female"?"female":"male",set=section==="female"?femalePivots:malePivots,bodyMeshes=section==="female"?(femaleBodyModelId!=="base-female-v1"?(femaleStaticModels.get(femaleBodyModelId)?.visibleMeshes||[]):(femalePosingBody?.visibleMeshes||[])):(maleBodyModelId!=="base-male-v1"?(maleStaticModels.get(maleBodyModelId)?.visibleMeshes||[]):(malePosingBody?.visibleMeshes||[]));
  const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";
  const bodyComponentChoices=creatorActive?Object.fromEntries([...modelCreatorPlacedComponents.entries()].map(([component,meshes])=>[component,meshes[0]?.userData.modelCreatorSourceModel]).filter(([,modelId])=>!!modelId)):{};
  return{version:4,name,section,bodyComponentWidths:creatorActive?Object.fromEntries(modelCreatorComponentWidths):Object.assign({},...getCurrentEditableMeshes().map(mesh=>mesh.userData.modelCreatorComponentWidths||{})),bodyComponentChoices,pose:activePoses[section]||"neutral",joints:set.all.map(p=>({name:p.name,rotation:p.rotation.toArray()})),bodyJoints:(section==="female"?femalePosingBody:malePosingBody)?.all?.map(p=>({name:p.name,rotation:[p.userData.optimumDelta.x,p.userData.optimumDelta.y,p.userData.optimumDelta.z]}))||[],bodyMeshTransforms:bodyMeshes.map(mesh=>{const editable=modelEditCopies.get(mesh)||mesh;return{name:mesh.name,position:editable.position.toArray(),rotation:editable.rotation.toArray(),scale:editable.scale.toArray()};}),bodyMeshEdits:bodyMeshes.flatMap(mesh=>{const editable=modelEditCopies.get(mesh);if(!editable?.userData?.partsErasedFaces&&!editable?.userData?.partsHiddenFaces)return[];return[{name:mesh.name,erased:[...(editable.userData.partsErasedFaces||[])],hidden:[...(editable.userData.partsHiddenFaces||[])]}];}),bodyMeshPaint:bodyMeshes.flatMap(mesh=>{const editable=modelEditCopies.get(mesh),color=editable?.geometry?.getAttribute("color"),mask=editable?.userData?.paintMask;if(!color||!mask)return[];return[{name:mesh.name,colors:encodePaintBytes(new Uint8Array(color.array.buffer,color.array.byteOffset,color.array.byteLength)),painted:encodePaintBytes(mask),baseTone:editable.userData.paintBaseTone||null}];}),breastControls:section==="female"?{size:Number(breastSize?.value||1),lift:Number(breastLift?.value||0),spacing:Number(breastSpacing?.value||1)}:null,bodyModelId:section==="female"?femaleBodyModelId:maleBodyModelId,appearance:(()=>{const saved=window.__optimumAppearance?.state?.()?.[section];return saved?{...saved,genitalia:section==="male"?externalAnatomySelect.value:saved.genitalia}:null;})(),appearancePlacement:(()=>{const roots=section==="male"?maleAppearance?.roots:femaleAppearance?.roots;if(!roots)return null;return{hair:{position:roots.hair.position.toArray(),rotation:roots.hair.rotation.toArray(),scale:roots.hair.scale.toArray()},eyes:{position:roots.eyes.position.toArray(),rotation:roots.eyes.rotation.toArray(),scale:roots.eyes.scale.toArray()},clothing:roots.clothing.children.map(item=>({style:item.userData.clothingStyle,position:item.position.toArray(),rotation:item.rotation.toArray(),scale:item.scale.toArray()}))};})(),optionalAnatomy:section==="male"&&externalAnatomyAttached,preset:externalAnatomySelect.value,placement:{position:externalAnatomyRoot.position.toArray(),rotation:externalAnatomyRoot.rotation.toArray(),scale:externalAnatomyRoot.scale.toArray()},savedAt:new Date().toISOString()};
 }
 function applyModelCreatorComponentChoices(choices){
 for(const [component,modelId] of Object.entries(choices||{})){
  const meshes=modelCreatorComponentMeshes.get(component)||[],selected=meshes.filter(mesh=>mesh.userData.modelCreatorSourceModel===modelId);
  if(!selected.length)continue;
  for(const mesh of modelCreatorPlacedComponents.get(component)||[])mesh.visible=false;
  for(const mesh of selected)mesh.visible=true;
  modelCreatorPlacedComponents.set(component,selected);
  selectedModelCreatorComponent=component;modelCreatorSelectedMesh=selected[0];
 }
 syncModelCreatorWidthControl();
}
$("#model-save")?.addEventListener("click",async()=>{
  const name=(modelNameInput?.value||"").trim();if(!name){setModelSaveStatus("Enter a name before saving.");modelNameInput?.focus();return;}
  if(activeSection!=="male"&&activeSection!=="female"){setModelSaveStatus("Open the male or female screen before saving a model.");return;}
  setModelSaveStatus("Preparing model to save…");
  if(activeSection==="male"&&!maleSkinReady){const ready=await loadMaleSkin();if(!ready){setModelSaveStatus("Could not prepare the male skin for saving.");return;}}
  if(activeSection==="female"&&!femaleReady){const ready=await loadFemaleModel();if(!ready){setModelSaveStatus("Could not prepare the female model for saving.");return;}}
  try{const rows=profileStore(),section=activeSection,found=rows.findIndex(x=>x.name.toLowerCase()===name.toLowerCase()&&x.section===section),payload=captureModelProfile(name);
   if(found>=0)rows[found]=payload;else rows.push(payload);
   localStorage.setItem(modelProfilesKey,JSON.stringify(rows));refreshProfiles();modelList.value=String(found>=0?found:rows.length-1);setModelSaveStatus("Saved “"+name+"” on this device. The default model remains unchanged.");if(document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true"){const creatorStatus=document.querySelector("#creator-component-status");if(creatorStatus)creatorStatus.textContent="Saved “"+name+"” on this device. The default model remains unchanged.";}}catch(error){setModelSaveStatus("Could not save: "+(error?.message||String(error)));}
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
  (target==="male"?maleRoot:femaleRoot).updateMatrixWorld(true);frameModel(target==="male"?maleRoot:femaleRoot);modelStatus.textContent="Loaded “"+profile.name+"”. Optional anatomy "+(profile.optionalAnatomy?"is enabled.":"is off.");setStatus("Saved model loaded");const creatorSelector=document.querySelector("#creator-model-select"),savedChoice="saved:"+target+":"+String(modelList?.value??"");if(creatorSelector&&[...creatorSelector.options].some(option=>option.value===savedChoice))creatorSelector.value=savedChoice;const creatorActive=document.querySelector("#model-creator-tab")?.getAttribute("aria-selected")==="true";if(creatorActive&&activeLayer==="skin"){void(async()=>{await buildModelCreatorComponents();applyModelCreatorComponentChoices(profile.bodyComponentChoices);for(const [component,width] of Object.entries(profile.bodyComponentWidths||{}))if(modelCreatorComponentMeshes.has(component))applyModelCreatorComponentWidth(component,Number(width)||1);})();}else{clearModelCreatorComponentMeshes(true);applySavedModelCreatorWidthsToSourceMeshes(profile);(target==="male"?maleRoot:femaleRoot).updateMatrixWorld(true);frameModel(target==="male"?maleRoot:femaleRoot);}
 });
 $("#model-part-attach")?.addEventListener("click",async()=>{
  const choice=String(partLibrary?.value||"");if(!choice){partStatus.textContent="Choose a saved part first.";return;}
  if(activeSection!=="male"&&activeSection!=="female"){partStatus.textContent="Open Male or Female before adding a part.";return;}
  if(choice.startsWith("body:")){
   const index=Number(choice.slice(5)),record=readBodyComponents()[index];if(!record){partStatus.textContent="That saved body component is no longer available.";return;}
   const previousTarget=partsTargetSelect.value,previousCategory=partsCreatedCategoryFilter?.value,previousSex=partsCreatedSexFilter?.value;partsTargetSelect.value=activeSection==="male"?"male-body":"female-body";
   if(partsCreatedCategoryFilter)partsCreatedCategoryFilter.value="all";if(partsCreatedSexFilter)partsCreatedSexFilter.value="all";populateBodyComponents();bodyPartList.value=String(index);
   let attached=null;loadBodyComponentIndependently=true;try{attached=await loadSelectedBodyComponent();}finally{loadBodyComponentIndependently=false;partsTargetSelect.value=previousTarget;if(partsCreatedCategoryFilter&&previousCategory!==undefined)partsCreatedCategoryFilter.value=previousCategory;if(partsCreatedSexFilter&&previousSex!==undefined)partsCreatedSexFilter.value=previousSex;populateBodyComponents();}
   if(attached){attached.userData.attachedPart=true;attachedPartMeshes[activeSection]=attachedPartMeshes[activeSection].filter(mesh=>mesh.userData?.restoredBodyComponentName!==record.name);attachedPartMeshes[activeSection].push(attached);setAttachedPartSelection(attached);partStatus.textContent="Added “"+record.name+"”. It is highlighted blue and exclusively selected. Drag to place it, or use Rotate Object.";}
   else partStatus.textContent="Could not add this component to the current model. Check that its rig is compatible.";
   return;
  }
  if(choice.startsWith("created:")){
   const index=Number(choice.slice(8)),record=readCreatedParts()[index];if(!record||!record.geometry?.positions?.length){partStatus.textContent="That saved part is no longer available.";return;}
   const activeModelId=activeSection==="male"||activeSection==="female"?(activeSection==="male"?maleBodyModelId:femaleBodyModelId):partsTargetSelect?.value==="female-body"?femaleBodyModelId:partsTargetSelect?.value==="male-body"||partsTargetSelect?.value==="legacy-1"?maleBodyModelId:"";if(record.modelId&&activeModelId&&record.modelId!==activeModelId){partStatus.textContent="This part was saved for a different model version. Switch to that model to attach it.";return;}
   if(record.sex&&record.sex!=="other"&&record.sex!==activeSection){partStatus.textContent="This part was saved for the "+record.sex+" model. Open the matching model tab to attach it.";return;}
   if(activeSection==="male"&&(record.target==="legacy-1"||record.target==="external")){
    const container=record.target==="legacy-1"?legacyAnatomyRoot:externalAnatomyRoot;
    const anchorBone=record.anchorBoneName?resolveCategoryAnchorBone(maleRoot,record.anchorCategory||record.category,record.anchorBoneName):null;
    if(record.anchorBoneName&&!anchorBone){partStatus.textContent="The saved attachment bone is not available on this model. The part was not added.";return;}
    attachedPartMeshes.male=attachedPartMeshes.male.filter(child=>{if(child.userData?.createdComponentIndex!==index)return true;restoreAttachedPartMaterial(child);child.removeFromParent();child.geometry?.dispose?.();if(Array.isArray(child.material))child.material.forEach(material=>material?.dispose?.());else child.material?.dispose?.();return false;});
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(record.geometry.positions,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const source=container.children.find(child=>child.isMesh&&child.material),sourceMaterial=source?(Array.isArray(source.material)?source.material[0]:source.material):null,material=sourceMaterial?sourceMaterial.clone():new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72});
    const mesh=new THREE.Mesh(geometry,material);mesh.name=record.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={createdComponentIndex:index,createdComponent:true,attachedPart:true,category:record.category||"other",anchorBoneName:record.anchorBoneName||""};(anchorBone||container).add(mesh);if(record.anchorTransform){mesh.position.fromArray(record.anchorTransform.position||[0,0,0]);mesh.quaternion.fromArray(record.anchorTransform.quaternion||[0,0,0,1]);mesh.scale.fromArray(record.anchorTransform.scale||[1,1,1]);}mesh.updateMatrixWorld(true);externalAnatomyAttached=true;
    if(record.target==="legacy-1"){externalAnatomySelect.value="legacy-1";setLegacyAnatomyVisible(true);externalAnatomyRoot.visible=false;}else{if(externalAnatomySelect.value==="none")externalAnatomySelect.value="rest-medium";legacyAnatomyRoot.visible=false;externalAnatomyRoot.visible=true;}
    syncLegacyPelvicSurfaceVisibility();attachedPartMeshes.male.push(mesh);setAttachedPartSelection(mesh);partStatus.textContent="Added newly created “"+record.name+"” to the Male model at its saved "+(record.anchorBoneName||"component")+" attachment.";return;
   }
   const bodyRoot=activeSection==="male"?(malePosingBody?.scene||maleRoot):(femalePosingBody?.scene||femaleRoot),anchorBone=record.anchorBoneName?resolveCategoryAnchorBone(bodyRoot,record.anchorCategory||record.category,record.anchorBoneName):null,parent=anchorBone||bodyRoot;
   if(record.anchorBoneName&&!anchorBone){partStatus.textContent="The saved attachment bone is not available on this model. The part was not added.";return;}
   if(!parent){partStatus.textContent="The selected model is not ready for part placement.";return;}
   const previous=attachedPartMeshes[activeSection].find(mesh=>mesh.userData?.createdComponentIndex===index);if(previous){restoreAttachedPartMaterial(previous);previous.removeFromParent();previous.geometry?.dispose?.();}
   const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(record.geometry.positions,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const sourceMaterial=source?(Array.isArray(source.material)?source.material[0]:source.material):null,material=sourceMaterial?sourceMaterial.clone():new THREE.MeshStandardMaterial({color:0xb9a79d,roughness:.72});
   const mesh=new THREE.Mesh(geometry,material);mesh.name=record.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={createdComponentIndex:index,createdComponent:true,attachedPart:true,category:record.category||"other",anchorBoneName:record.anchorBoneName||""};parent.add(mesh);if(record.anchorTransform){mesh.position.fromArray(record.anchorTransform.position||[0,0,0]);mesh.quaternion.fromArray(record.anchorTransform.quaternion||[0,0,0,1]);mesh.scale.fromArray(record.anchorTransform.scale||[1,1,1]);}mesh.updateMatrixWorld(true);
   attachedPartMeshes[activeSection]=attachedPartMeshes[activeSection].filter(item=>item.userData?.createdComponentIndex!==index);attachedPartMeshes[activeSection].push(mesh);setAttachedPartSelection(mesh);partStatus.textContent="Added “"+record.name+"”. It is highlighted blue and exclusively selected. Drag to place it, or use Rotate Object.";return;
  }
  const saved=readPartsSaves()[Number(choice.slice(6))];if(!saved){partStatus.textContent="Choose a saved component first.";return;}
  if(saved.target==="male-body"||saved.target==="female-body"){
   const requiredSection=saved.target==="male-body"?"male":"female";
   if(activeSection!==requiredSection){partStatus.textContent="This saved edit belongs to the "+requiredSection+" model. Open the matching model tab to apply it.";return;}
   const previousTarget=partsTargetSelect.value,previousSaved=partsSavedSelect.value;
   partsTargetSelect.value=saved.target;
   try{await (async()=>{if(saved.target==="male-body"&&!maleSkinReady)await loadMaleSkin();if(saved.target==="female-body"&&!femaleReady)await loadFemaleModel();refreshPartsEditor();populatePartsSaves();const savedIndex=readPartsSaves().findIndex(item=>item.name===saved.name&&item.target===saved.target);partsSavedSelect.value=String(savedIndex);loadPartsVersion();})();partStatus.textContent="Applied saved edits “"+saved.name+"” to the "+requiredSection+" model. The saved version remains available in this library.";}
   catch(error){partStatus.textContent="Could not apply this saved edit: "+(error?.message||String(error));}
   finally{partsTargetSelect.value=previousTarget;refreshPartsEditor();partsSavedSelect.value=previousSaved;}
   return;
  }
  if(saved.target==="external"||saved.target==="legacy-1"){
   if(activeSection!=="male"){partStatus.textContent="This saved anatomy component is mounted to the male model only. Choose Male before attaching it.";return;}
   externalAnatomySelect.value=saved.target==="legacy-1"?"legacy-1":(saved.preset||"rest-medium");selectExternalAnatomy();externalAnatomyAttached=true;legacyAnatomyRoot.visible=saved.target==="legacy-1"&&activeSection==="male";externalAnatomyRoot.visible=saved.target==="external"&&activeSection==="male";syncLegacyPelvicSurfaceVisibility();
   if(saved.target==="legacy-1"&&legacyAnatomyRoot.children.length){attachedPartMeshes.male=attachedPartMeshes.male.filter(item=>item!==legacyAnatomyRoot);attachedPartMeshes.male.push(legacyAnatomyRoot);setAttachedPartSelection(legacyAnatomyRoot);partStatus.textContent="Added “"+saved.name+"” as one selectable Legacy 1 assembly. It is highlighted blue; drag anywhere on it to move the complete part, or use Rotate Object.";}
   else if(saved.target==="external"){
    const previousTarget=partsTargetSelect.value,previousSaved=partsSavedSelect.value;partsTargetSelect.value="external";
    try{refreshPartsEditor();populatePartsSaves();const savedIndex=readPartsSaves().findIndex(item=>item.name===saved.name&&item.target===saved.target);if(savedIndex<0)throw new Error("The saved edit is no longer available.");partsSavedSelect.value=String(savedIndex);loadPartsVersion();externalAnatomyRoot.visible=true;externalAnatomyAttached=true;partStatus.textContent="Loaded saved edits “"+saved.name+"” into the Male viewing window.";}catch(error){partStatus.textContent="Could not load saved edits “"+saved.name+"”: "+(error?.message||String(error));}finally{partsTargetSelect.value=previousTarget;refreshPartsEditor();partsSavedSelect.value=previousSaved;externalAnatomyRoot.visible=true;}
   }
  }else{partStatus.textContent="This saved component type cannot be attached to this model.";}
 });
 $("#model-part-unselect")?.addEventListener("click",()=>{clearExplicitSelectionHighlight();explicitlySelectedObject=null;const rotate=$("#control-rotate-object");if(rotate)rotate.disabled=true;setAttachedPartSelection(null);partsDragState=null;rotateObjectMode=false;controls.enableRotate=eraserRotateView;rotateObjectButton?.setAttribute("aria-pressed","false");if(rotateObjectButton)rotateObjectButton.textContent="Rotate Object";clearRotateGizmo();const status=$("#model-part-status");if(status)status.textContent="Part unselected. Tap another part to select it.";});
  refreshProfiles();refreshComponentLibrary();stageRefreshChoices();window.addEventListener("optimum-created-parts-updated",refreshComponentLibrary);
 const oldSaveParts=$("#parts-save");oldSaveParts?.addEventListener("click",()=>setTimeout(()=>{refreshComponentLibrary();refreshCustomDeleteList();},0));
 const customDeleteList=$("#parts-delete-list"),customDeleteButton=$("#parts-delete-selected"),customDeleteStatus=$("#parts-delete-status");
 function refreshCustomDeleteList(){
  if(!customDeleteList)return;
  const selected=new Set([...customDeleteList.querySelectorAll("input:checked")].map(input=>input.value)),items=[];
  readCreatedParts().forEach((item,index)=>items.push({value:"created:"+index,label:(item.name||"Unnamed part")+" · Created part"}));
  readBodyComponents().forEach((item,index)=>items.push({value:"body:"+index,label:(item.name||"Unnamed component")+" · "+(item.sex||"Body")+" component"}));
  readPartsSaves().forEach((item,index)=>items.push({value:"edit:"+index,label:(item.name||"Unnamed edit")+" · Saved edit"}));
  customDeleteList.replaceChildren();
  if(!items.length){const empty=document.createElement("p");empty.className="note";empty.textContent="No custom items available";customDeleteList.append(empty);}
  for(const item of items){
   const label=document.createElement("label");label.style.cssText="display:flex;align-items:center;gap:9px;padding:7px 3px;min-height:34px;border-bottom:1px solid var(--line);";
   const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.value=item.value;checkbox.checked=selected.has(item.value);checkbox.dataset.customDeleteChoice="true";
   const caption=document.createElement("span");caption.textContent=item.label;label.append(checkbox,caption);customDeleteList.append(label);
  }
  if(customDeleteButton)customDeleteButton.disabled=!customDeleteList.querySelector("input:checked");
 }
 customDeleteList?.addEventListener("change",()=>{if(customDeleteButton)customDeleteButton.disabled=!customDeleteList.querySelector("input:checked");});
 customDeleteButton?.addEventListener("click",async()=>{
  const choices=[...customDeleteList.querySelectorAll("input:checked")].map(input=>String(input.value));
  if(!choices.length)return;
  const stores={created:{key:partsCreatedKey,read:readCreatedParts},body:{key:bodyPartsKey,read:readBodyComponents},edit:{key:partsSavesKey,read:readPartsSaves}};
  const grouped=new Map(),payloadKeys=[],labels=[];
  for(const choice of choices){
   const [kind,indexText]=choice.split(":"),index=Number(indexText),store=stores[kind];
   if(!store||!Number.isInteger(index)||index<0)continue;
   const records=grouped.has(kind)?grouped.get(kind).records:store.read();
   const record=records[index];if(!record)continue;
   if(!grouped.has(kind))grouped.set(kind,{store,records,indices:[]});
   grouped.get(kind).indices.push(index);labels.push(record.name||"Unnamed custom item");
   if(kind==="body"&&record.payloadKey)payloadKeys.push(record.payloadKey);
  }
  if(!labels.length)return;
  const summary=labels.length===1?"Delete “"+labels[0]+"”":"Delete these "+labels.length+" custom items: "+labels.join(", ");
  if(!window.confirm(summary+" from your custom library on this device? This cannot be undone. Built-in parts and default models are protected. Models and parts already loaded in a scene will not be changed."))return;
  customDeleteButton.disabled=true;if(customDeleteStatus)customDeleteStatus.textContent="Deleting "+labels.length+" custom item(s)…";
  const previousValues=new Map([...grouped.values()].map(({store})=>[store.key,localStorage.getItem(store.key)]));
  try{
   for(const {store,records,indices} of grouped.values()){
    for(const index of [...new Set(indices)].sort((a,b)=>b-a))records.splice(index,1);
    localStorage.setItem(store.key,JSON.stringify(records));
   }
   for(const payloadKey of payloadKeys)try{await deleteBodyComponentPayload(payloadKey);}catch(error){console.warn("A deleted component's unused offline payload could not be cleaned up.",error);}
   populateCreatedParts();populateBodyComponents();populatePartsSaves();refreshViewerPartSelectors();
   window.dispatchEvent(new Event("optimum-created-parts-updated"));
   if(customDeleteStatus)customDeleteStatus.textContent="Deleted "+labels.length+" custom item(s) from this device's library.";
   refreshCustomDeleteList();
  }catch(error){
   for(const [key,value] of previousValues){try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch(rollbackError){console.error("Could not restore a custom library after a failed deletion.",rollbackError);}}
   if(customDeleteStatus)customDeleteStatus.textContent="Could not complete deletion: "+(error?.message||String(error));
   refreshCustomDeleteList();
  }
 });
 window.addEventListener("optimum-created-parts-updated",refreshCustomDeleteList);
 refreshCustomDeleteList();
 const originalSelectSection=()=>{};

})();