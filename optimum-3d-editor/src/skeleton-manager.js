// Model-specific skeleton registry for Optimum 3D Editor.
// A model keeps its source rig; controls are mapped by semantic role rather
// than assuming that every asset shares the approved 163-bone hierarchy.
const REQUIRED_ROLES=["pelvis","spine","neck","shoulder-left","elbow-left","wrist-left","hip-left","knee-left","ankle-left","shoulder-right","elbow-right","wrist-right","hip-right","knee-right","ankle-right"];

function cleanName(value){return String(value||"").trim();}
export function inspectSkeletonProfile({id,label,kind,bones,usedBoneIndices,meshCount=0}={}){
 const errors=[];
 if(!cleanName(id))errors.push("missing model id");
 if(!cleanName(label))errors.push("missing model label");
 if(!["male","female","unisex"].includes(kind))errors.push("invalid model kind");
 if(!Array.isArray(bones)||!bones.length)errors.push("no skeleton bones");
 if(!Array.isArray(usedBoneIndices)||!usedBoneIndices.length)errors.push("no recorded skin influences");
 if(!Number.isInteger(meshCount)||meshCount<1)errors.push("no skinned body meshes");
 const names=Array.isArray(bones)?bones.map(b=>cleanName(typeof b==="string"?b:b?.name)):[];
 if(names.some(name=>!name))errors.push("one or more bones have no name");
 if(new Set(names).size!==names.length)errors.push("duplicate bone names");
 if(Array.isArray(usedBoneIndices)&&Array.isArray(bones)&&usedBoneIndices.some(i=>!Number.isInteger(i)||i<0||i>=bones.length))errors.push("skin references a bone outside the skeleton");
 return {valid:errors.length===0,id:cleanName(id),label:cleanName(label),kind,boneCount:names.length,meshCount,usedBoneIndices:Array.isArray(usedBoneIndices)?[...new Set(usedBoneIndices)]:[],errors};
}

// Inspect a loaded Three.js GLTF scene without modifying it. This deliberately
// reports separate skeletons rather than silently merging unlike bone arrays.
export function inspectSkinnedScene({id,label,kind,scene}={}){
 const meshes=[],skeletonGroups=[],errors=[];
 if(!scene||typeof scene.traverse!=="function")throw new TypeError("A loaded Three.js scene is required.");
 scene.traverse(object=>{
  // Hidden hair/clothing/accessory meshes are not part of the active skin rig audit.
  if(!object?.isSkinnedMesh||object.visible===false)return;
  const skeleton=object.skeleton;
  const position=object.geometry?.getAttribute?.("position");
  const skinIndex=object.geometry?.getAttribute?.("skinIndex");
  const skinWeight=object.geometry?.getAttribute?.("skinWeight");
  if(!skeleton?.bones?.length){errors.push((object.name||"unnamed mesh")+": missing skeleton");return;}
  if(!position||!skinIndex||!skinWeight||skinIndex.count!==position.count||skinWeight.count!==position.count){errors.push((object.name||"unnamed mesh")+": incomplete skin attributes");return;}
  // Match rigs by their actual shared bone objects, not merely by bone names.
  // Two unrelated rigs can legitimately use identical names and must remain isolated.
  let group=skeletonGroups.find(candidate=>candidate.bones.length===skeleton.bones.length&&candidate.bones.every((bone,index)=>bone===skeleton.bones[index]));
  if(!group){group={bones:skeleton.bones,meshes:[],used:new Set()};skeletonGroups.push(group);}
  group.meshes.push(object);
  for(let vertex=0;vertex<skinIndex.count;vertex++)for(let slot=0;slot<Math.min(4,skinIndex.itemSize);slot++){
   const weight=skinWeight.getComponent(vertex,slot),index=skinIndex.getComponent(vertex,slot);
   if(weight>0)group.used.add(index);
  }
  meshes.push(object);
 });
 const rigs=skeletonGroups.map((group,index)=>{
  const profile=inspectSkeletonProfile({id:String(id||"candidate")+"-rig-"+(index+1),label:label||"Imported model",kind,bones:group.bones,usedBoneIndices:[...group.used],meshCount:group.meshes.length});
  const boneNames=group.bones.map(bone=>cleanName(bone?.name));
  return {...profile,boneNames,meshes:group.meshes.map(mesh=>mesh.name||"unnamed mesh"),nativeRig:true};
 });
 if(!meshes.length)errors.push("no skinned body meshes found");
 return {valid:errors.length===0&&rigs.length>0&&rigs.every(rig=>rig.valid),meshCount:meshes.length,rigCount:rigs.length,rigs,errors};
}

export function createSkeletonManager(){
 const profiles=new Map();
 return Object.freeze({
  register(input){
   const profile=inspectSkeletonProfile(input);
   if(!profile.valid)throw new Error("Skeleton profile rejected: "+profile.errors.join("; "));
   if(profiles.has(profile.id))throw new Error("A skeleton profile with this model id is already registered.");
   const bones=input.bones.map((bone,index)=>({index,name:cleanName(typeof bone==="string"?bone:bone.name)}));
   const entry=Object.freeze({...profile,bones:Object.freeze(bones),sourceRigId:cleanName(input.sourceRigId)||profile.id});
   profiles.set(profile.id,entry);
   return entry;
  },
  get(id){return profiles.get(id)||null;},
  list(kind){return [...profiles.values()].filter(profile=>!kind||profile.kind===kind);},
  remove(id){return profiles.delete(id);},
  clear(){profiles.clear();}
 });
}

export function compareRigCoverage(profile,semanticPlan){
 if(!profile||!profile.valid)throw new TypeError("A validated skeleton profile is required.");
 if(!semanticPlan||!Array.isArray(semanticPlan.unsupported)||!semanticPlan.sourceToTarget)throw new TypeError("A semantic bone-mapping plan is required.");
 const mappedRoles=Object.keys(semanticPlan.sourceToTarget).length;
 const unsupported=semanticPlan.unsupported.map(item=>({name:item.name,reason:item.reason||"unsupported"}));
 return {compatible:semanticPlan.compatible===true&&unsupported.length===0,mappedBoneCount:mappedRoles,unsupported,requiredRoles:[...REQUIRED_ROLES]};
}
