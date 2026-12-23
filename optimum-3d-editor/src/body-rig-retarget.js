// Semantic compatibility planning for the compact Male skin rig and the
// native Female skin rig. This module deliberately does not mutate geometry:
// callers must still retarget bind-space positions and validate every used bone.
const malePrefix="maleskinrig";

function semanticForBone(name){
 const raw=String(name||"").trim();
 const normalized=raw.toLowerCase().replace(/[^a-z0-9]+/g,"");
 const stripped=raw.toLowerCase().replace(/^male skin rig\s*[·: -]\s*/,"").trim();
 const male=stripped.replace(/[^a-z0-9]+/g," ");
 if(normalized===malePrefix+"root"||male==="root")return "pelvis";
 if(male==="spine"||normalized==="spine05")return "spine";
 if(male==="neck"||normalized==="neck01")return "neck";
 const side=normalized.endsWith("l")||/\.(l|left)$/.test(raw.toLowerCase())||/^(l|left)\s/.test(male)?"left":
   normalized.endsWith("r")||/\.(r|right)$/.test(raw.toLowerCase())||/^(r|right)\s/.test(male)?"right":null;
 if(!side)return null;
 if(male==="l shoulders"||male==="r shoulders"||/^shoulder01[._-]?(l|r)$/.test(normalized))return "shoulder-"+side;
 if(male==="l elbows"||male==="r elbows"||/^lowerarm01[._-]?(l|r)$/.test(normalized))return "elbow-"+side;
 if(male==="l wrists"||male==="r wrists"||/^lowerarm02[._-]?(l|r)$/.test(normalized))return "wrist-"+side;
 if(male==="l hips"||male==="r hips"||/^upperleg01[._-]?(l|r)$/.test(normalized))return "hip-"+side;
 if(male==="l knees"||male==="r knees"||/^lowerleg01[._-]?(l|r)$/.test(normalized))return "knee-"+side;
 if(male==="l ankles"||male==="r ankles"||/^foot[._-]?(l|r)$/.test(normalized))return "ankle-"+side;
 return null;
}

export function buildBodyRigRetargetPlan(sourceBoneNames,targetBoneNames,usedBoneIndices){
 if(!Array.isArray(sourceBoneNames)||!Array.isArray(targetBoneNames)||!Array.isArray(usedBoneIndices))throw new TypeError("Body rig retarget planning requires source names, target names, and used bone indices.");
 if(sourceBoneNames.some(name=>typeof name!=="string"||!name.trim())||targetBoneNames.some(name=>typeof name!=="string"||!name.trim()))throw new Error("Body rig bone names must be non-empty strings.");
 const used=[...new Set(usedBoneIndices)];
 if(!used.length)throw new Error("The component does not use any recorded rig bones.");
 if(used.some(index=>!Number.isInteger(index)||index<0||index>=sourceBoneNames.length))throw new Error("The component references a bone outside its source rig.");
 const targetBySemantic=new Map(),ambiguousTargetSemantics=new Set();
 targetBoneNames.forEach((name,index)=>{
  const semantic=semanticForBone(name);if(!semantic)return;
  if(targetBySemantic.has(semantic))ambiguousTargetSemantics.add(semantic);
  else targetBySemantic.set(semantic,index);
 });
 const mapping={},unsupported=[];
 for(const sourceIndex of used){
  const name=sourceBoneNames[sourceIndex],semantic=semanticForBone(name);
  if(!semantic){unsupported.push({index:sourceIndex,name,reason:"no approved semantic mapping"});continue;}
  if(ambiguousTargetSemantics.has(semantic)){unsupported.push({index:sourceIndex,name,semantic,reason:"target rig has ambiguous semantic bones"});continue;}
  const targetIndex=targetBySemantic.get(semantic);
  if(!Number.isInteger(targetIndex)){unsupported.push({index:sourceIndex,name,semantic,reason:"target rig lacks this semantic bone"});continue;}
  mapping[sourceIndex]=targetIndex;
 }
 return {
  compatible:unsupported.length===0,
  sourceToTarget:mapping,
  usedBoneIndices:used,
  mappedBoneCount:Object.keys(mapping).length,
  unsupported,
  ambiguousTargetSemantics:[...ambiguousTargetSemantics].sort()
 };
}
