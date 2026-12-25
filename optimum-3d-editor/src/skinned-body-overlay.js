import { buildSkinnedBodyRegionGeometry } from "./skinned-body-region-geometry.js";

// Build an exact-fit overlay variant from the approved articulated base skin.
// The original meshes and geometry remain intact; a variant swaps their visible
// faces for three independently switchable, weight-classified region meshes.
export function createSkinnedBodyOverlayVariant({THREE,sourceMeshes,kind="body"}){
 if(!THREE?.SkinnedMesh||!THREE?.Group)throw new TypeError("Three.js SkinnedMesh and Group constructors are required.");
 if(!Array.isArray(sourceMeshes)||!sourceMeshes.length)throw new Error("An articulated source skin is required.");
 const sources=[],regions={head:[],torso:[],limbs:[]},faceCounts={head:0,torso:0,limbs:0};
 try{
 for(const source of sourceMeshes){
  if(!source?.isSkinnedMesh||!source.skeleton||!source.parent)throw new Error("Overlay sources must be attached, rigged SkinnedMeshes.");
  const boneNames=source.skeleton.bones.map(bone=>bone.name);
  const sourceState={mesh:source,visible:source.visible,overlaySourceHidden:source.userData?.overlaySourceHidden};
  sources.push(sourceState);
  for(const region of ["head","torso","limbs"]){
   const split=buildSkinnedBodyRegionGeometry(source.geometry,boneNames,region);
   if(!split.faceCount)continue;
   const overlay=new THREE.SkinnedMesh(split.geometry,source.material);
   overlay.name=(source.name||kind)+" · "+region+" overlay";
   overlay.position.copy(source.position);overlay.quaternion.copy(source.quaternion);overlay.scale.copy(source.scale);
   overlay.matrix.copy(source.matrix);overlay.matrixAutoUpdate=source.matrixAutoUpdate;
   overlay.bind(source.skeleton,source.bindMatrix.clone());
   overlay.bindMode=source.bindMode;overlay.frustumCulled=false;
   overlay.castShadow=source.castShadow;overlay.receiveShadow=source.receiveShadow;
   overlay.renderOrder=source.renderOrder;
   overlay.userData={...source.userData,overlayVariant:true,overlayRegion:region,overlayKind:kind,overlaySourceMesh:source.name||"unnamed"};
   overlay.visible=false;
   source.parent.add(overlay);
   regions[region].push(overlay);faceCounts[region]+=split.faceCount;
  }
 }
 }catch(error){for(const list of Object.values(regions))for(const mesh of list)mesh.removeFromParent();throw error;}
 if(!regions.head.length||!regions.torso.length||!regions.limbs.length){
  for(const list of Object.values(regions))for(const mesh of list)mesh.removeFromParent();
  throw new Error("The source skin could not produce all three head, torso, and limb regions.");
 }
 let active=false,visibility={head:true,torso:true};
 const setRegions=next=>{
  for(const region of ["head","torso"])if(typeof next?.[region]==="boolean")visibility[region]=next[region];
  for(const [region,meshes] of Object.entries(regions)){
   const visible=region==="limbs"||(region==="head"&&visibility.head)||(region==="torso"&&visibility.torso);
   for(const mesh of meshes)mesh.visible=active&&visible;
  }
 };
 const setVisible=(value,nextVisibility)=>{
  active=!!value;
  if(nextVisibility)setRegions(nextVisibility);else setRegions({});
  for(const source of sources){source.mesh.visible=active?false:source.visible&&!source.mesh.userData?.modelEditSourceHidden;if(active)source.mesh.userData.overlaySourceHidden=true;else if(source.overlaySourceHidden===undefined)delete source.mesh.userData.overlaySourceHidden;else source.mesh.userData.overlaySourceHidden=source.overlaySourceHidden;}
  setRegions({});
 };
 const setRegionVisible=(region,value)=>{
  if(region!=="head"&&region!=="torso")throw new RangeError("Only head and torso overlays can be toggled.");
  visibility[region]=!!value;setRegions({});
 };
 return{
  kind,regions,faceCounts,sources,
  visibleMeshes:()=>Object.entries(regions).flatMap(([region,meshes])=>active&&(region==="limbs"||(region==="head"&&visibility.head)||(region==="torso"&&visibility.torso))?meshes:[]),
  setVisible,setRegionVisible,
  state:()=>({active,headVisible:visibility.head,torsoVisible:visibility.torso,faceCounts:{...faceCounts},meshCounts:Object.fromEntries(Object.entries(regions).map(([key,list])=>[key,list.length]))})
 };
}
