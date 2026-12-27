function canonicalBoneName(name){
 return String(name||"").trim().replace(/_\\d+$/,"").toLowerCase().replace(/[^a-z0-9]/g,"");
}
export function buildNativeSkinBoneIndexMap(sourceBoneNames,targetBoneNames,usedBoneIndices){
 if(!Array.isArray(sourceBoneNames)||!Array.isArray(targetBoneNames)||!Array.isArray(usedBoneIndices))throw new TypeError("Native skin retargeting requires source names, target names, and used bone indices.");
 if(sourceBoneNames.some(name=>typeof name!=="string"||!name.trim())||targetBoneNames.some(name=>typeof name!=="string"||!name.trim()))throw new Error("Native skin bone names must be non-empty strings.");
 const used=[...new Set(usedBoneIndices)];
 if(!used.length)throw new Error("Native skin retargeting requires at least one weighted source bone.");
 if(used.some(index=>!Number.isInteger(index)||index<0||index>=sourceBoneNames.length))throw new Error("Native skin weights reference a bone outside the source rig.");
 const targetByName=new Map(),ambiguousTargets=new Set();
 targetBoneNames.forEach((name,index)=>{
  const key=canonicalBoneName(name);if(!key)return;
  if(targetByName.has(key))ambiguousTargets.add(key);else targetByName.set(key,index);
 });
 const sourceKeys=new Map(),sourceToTarget={},unsupported=[];
 for(const index of used){
  const key=canonicalBoneName(sourceBoneNames[index]);
  if(!key){unsupported.push({index,name:sourceBoneNames[index],reason:"empty canonical bone name"});continue;}
  if(sourceKeys.has(key)){unsupported.push({index,name:sourceBoneNames[index],reason:"duplicate source bone name after exporter suffix normalization"});continue;}
  sourceKeys.set(key,index);
  if(ambiguousTargets.has(key)){unsupported.push({index,name:sourceBoneNames[index],reason:"target rig has duplicate normalized bone names"});continue;}
  const targetIndex=targetByName.get(key);
  if(!Number.isInteger(targetIndex)){unsupported.push({index,name:sourceBoneNames[index],reason:"target rig has no matching bone"});continue;}
  sourceToTarget[index]=targetIndex;
 }
 return{compatible:unsupported.length===0,sourceToTarget,usedBoneIndices:used,mappedBoneCount:Object.keys(sourceToTarget).length,unsupported};
}
export function remapNativeSkinIndices({sourceIndices,sourceWeights,sourceBoneNames,targetBoneNames,vertexCount}){
 if(!sourceIndices||!sourceWeights||sourceIndices.length!==sourceWeights.length||sourceIndices.length!==vertexCount*4)throw new Error("Native skin index and weight arrays must contain four values per vertex.");
 const used=new Set();
 for(let i=0;i<sourceIndices.length;i++)if(Number(sourceWeights[i])>0)used.add(Number(sourceIndices[i]));
 const plan=buildNativeSkinBoneIndexMap(sourceBoneNames,targetBoneNames,[...used]);
 if(!plan.compatible)return{...plan,skinIndex:null};
 const output=new Uint16Array(sourceIndices.length);
 for(let i=0;i<sourceIndices.length;i++)output[i]=Number(sourceWeights[i])>0?plan.sourceToTarget[Number(sourceIndices[i])]:0;
 return{...plan,skinIndex:output};
}
