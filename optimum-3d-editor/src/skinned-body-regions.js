// Split a rigged body surface into anatomical regions without relying on
// mesh names or arbitrary height cuts. Every source triangle is assigned once.
const regionForBone=name=>{
 const bone=String(name||"").toLowerCase().replace(/^mixamorig[:_]?/,"").replace(/[^a-z0-9]/g,"");
 if(/head|neck|jaw|ear|eye|teeth|tongue/.test(bone))return "head";
 if(/spine|pelvis|breast|chest|clavicle|shoulder|abdomen|rib|sacrum/.test(bone))return "torso";
 return "limbs";
};
const read=(array,index)=>Number(array[index])||0;
export function classifySkinnedBodyFaces({boneNames,skinIndices,skinWeights,vertexCount,triangleIndices=null}){
 if(!Array.isArray(boneNames)||!boneNames.length)throw new TypeError("Body region splitting requires the source skeleton bone names.");
 if(!Number.isInteger(vertexCount)||vertexCount<3)throw new RangeError("Body region splitting requires at least three vertices.");
 if(!skinIndices||!skinWeights||skinIndices.length!==vertexCount*4||skinWeights.length!==vertexCount*4)throw new Error("Body region splitting requires four skin indices and weights per vertex.");
 const faces=triangleIndices||Array.from({length:vertexCount},(_,index)=>index);
 if(faces.length%3)throw new Error("Body region splitting requires complete triangles.");
 const regions=["head","torso","limbs"],vertexScores=Array.from({length:vertexCount},()=>({head:0,torso:0,limbs:0}));
 for(let vertex=0;vertex<vertexCount;vertex++){
  const scores=vertexScores[vertex];
  for(let slot=0;slot<4;slot++){
   const offset=vertex*4+slot,boneIndex=Math.round(read(skinIndices,offset)),weight=read(skinWeights,offset);
   if(!(weight>0))continue;
   const name=boneNames[boneIndex];if(name===undefined)throw new Error("A skin index points to a bone outside the source skeleton.");
   scores[regionForBone(name)]+=weight;
  }
 }
 const dominant=scores=>regions.reduce((sum,region)=>sum+scores[region],0)>1e-8?regions.reduce((best,region)=>scores[region]>scores[best]?region:best,regions[0]):"limbs";
 const faceGroups={head:[],torso:[],limbs:[]},vertexCounts={head:0,torso:0,limbs:0};
 vertexScores.forEach(scores=>vertexCounts[dominant(scores)]++);
 let boundaryFaceCount=0;
 for(let offset=0;offset<faces.length;offset+=3){
  const a=faces[offset],b=faces[offset+1],c=faces[offset+2];
  for(const index of [a,b,c])if(!Number.isInteger(index)||index<0||index>=vertexCount)throw new Error("A triangle references a vertex outside the source mesh.");
  const sa=vertexScores[a],sb=vertexScores[b],sc=vertexScores[c],sum={head:sa.head+sb.head+sc.head,torso:sa.torso+sb.torso+sc.torso,limbs:sa.limbs+sb.limbs+sc.limbs};
  faceGroups[dominant(sum)].push(offset/3);
  if(dominant(sa)!==dominant(sb)||dominant(sb)!==dominant(sc))boundaryFaceCount++;
 }
 return{faceGroups,faceCounts:Object.fromEntries(regions.map(region=>[region,faceGroups[region].length])),vertexCounts,boundaryFaceCount,totalFaces:faces.length/3,totalVertices:vertexCount};
}
export { regionForBone };
