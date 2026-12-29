// Transfers the approved body rig's vertex influences onto a different body topology.
// Coordinates passed to this module must already be in the same neutral rig-root space.
function coordinate(points,index,axis){return points[index*3+axis];}
function swap(values,a,b){const value=values[a];values[a]=values[b];values[b]=value;}
function selectMedian(indices,left,right,nth,points,axis){
 while(left<right){
  const pivot=coordinate(points,indices[(left+right)>>1],axis);
  let i=left,j=right;
  while(i<=j){
   while(coordinate(points,indices[i],axis)<pivot)i++;
   while(coordinate(points,indices[j],axis)>pivot)j--;
   if(i<=j){swap(indices,i,j);i++;j--;}
  }
  if(nth<=j)right=j;
  else if(nth>=i)left=i;
  else return;
 }
}
function sampleSourceVertices(points,maxSamples=24000){
 const count=points.length/3;
 if(count<=maxSamples)return Array.from({length:count},(_,i)=>i);
 let cellSize=.004,selected=[];
 for(let attempt=0;attempt<14;attempt++,cellSize*=1.35){
  const occupied=new Set();selected=[];
  for(let i=0;i<count;i++){
   const x=Math.floor(points[i*3]/cellSize),y=Math.floor(points[i*3+1]/cellSize),z=Math.floor(points[i*3+2]/cellSize);
   const key=x+","+y+","+z;
   if(occupied.has(key))continue;
   occupied.add(key);selected.push(i);
  }
  if(selected.length<=maxSamples)break;
 }
 if(selected.length>maxSamples){
  const stride=selected.length/maxSamples,limited=[];
  for(let i=0;i<maxSamples;i++)limited.push(selected[Math.floor(i*stride)]);
  selected=limited;
 }
 return selected;
}
function buildTree(points,sourceIndices){
 const indices=sourceIndices.slice(),count=indices.length;
 function build(start,end,depth){
  if(start>=end)return null;
  const axis=depth%3,middle=(start+end)>>1;
  selectMedian(indices,start,end-1,middle,points,axis);
  return{index:indices[middle],axis,left:build(start,middle,depth+1),right:build(middle+1,end,depth)};
 }
 return build(0,count,0);
}
// Reuse fixed-size nearest-neighbour buffers. The former implementation allocated
// arrays and candidate objects for every target vertex, which became costly on
// 150k–200k-vertex body meshes on mobile-class CPUs.
function visitNearest(node,points,x,y,z,bestIndices,bestDistances){
 if(!node)return;
 const index=node.index,dx=x-points[index*3],dy=y-points[index*3+1],dz=z-points[index*3+2],distance=dx*dx+dy*dy+dz*dz;
 if(distance<bestDistances[3]){
  let at=3;
  while(at>0&&distance<bestDistances[at-1]){
   bestDistances[at]=bestDistances[at-1];bestIndices[at]=bestIndices[at-1];at--;
  }
  bestDistances[at]=distance;bestIndices[at]=index;
 }
 const delta=node.axis===0?dx:node.axis===1?dy:dz;
 const near=delta<0?node.left:node.right,far=delta<0?node.right:node.left;
 visitNearest(near,points,x,y,z,bestIndices,bestDistances);
 if(delta*delta<=bestDistances[3])visitNearest(far,points,x,y,z,bestIndices,bestDistances);
}
function nearestInto(tree,points,x,y,z,bestIndices,bestDistances){
 bestIndices.fill(-1);bestDistances.fill(Infinity);
 visitNearest(tree,points,x,y,z,bestIndices,bestDistances);
}
function validateTransferInput(sourcePositions,sourceIndices,sourceWeights,influenceCount,maxIndexedSourceVertices){
 const arrays=[sourcePositions,sourceIndices,sourceWeights];
 if(arrays.some(value=>!value||typeof value.length!=="number"))throw new TypeError("Skin weight transfer requires source and target vertex arrays.");
 if(sourcePositions.length%3||sourceIndices.length%4||sourceWeights.length!==sourceIndices.length||sourceIndices.length/4!==sourcePositions.length/3)throw new Error("Skin weight transfer arrays have incompatible vertex counts.");
 if(!sourcePositions.length)throw new Error("Skin weight transfer requires source vertices.");
 if(!Number.isInteger(influenceCount)||influenceCount<1||influenceCount>4)throw new RangeError("Influence count must be between one and four.");
 if(!Number.isInteger(maxIndexedSourceVertices)||maxIndexedSourceVertices<256)throw new RangeError("The source search index must contain at least 256 vertices.");
 for(let i=0;i<sourcePositions.length;i++)if(!Number.isFinite(sourcePositions[i]))throw new Error("Source skin coordinates must be finite.");
 for(let i=0;i<sourceIndices.length;i++)if(!Number.isInteger(Number(sourceIndices[i]))||Number(sourceIndices[i])<0||Number(sourceIndices[i])>65535)throw new Error("Source rig contains a bone index outside the supported range.");
 for(let i=0;i<sourceWeights.length;i++)if(!Number.isFinite(Number(sourceWeights[i]))||Number(sourceWeights[i])<0)throw new Error("Source skin weights must be finite and non-negative.");
 for(let vertex=0;vertex<sourcePositions.length/3;vertex++){
  const offset=vertex*4,sum=Number(sourceWeights[offset])+Number(sourceWeights[offset+1])+Number(sourceWeights[offset+2])+Number(sourceWeights[offset+3]);
  if(!(sum>1e-8))throw new Error("Every source vertex must have at least one positive skin influence.");
 }
}
function prepareTarget(targetPositions){
 if(!targetPositions||targetPositions.length%3)throw new Error("Target skin coordinates must contain complete xyz vertices.");
 for(let i=0;i<targetPositions.length;i++)if(!Number.isFinite(targetPositions[i]))throw new Error("Target skin coordinates must be finite.");
 const targetCount=targetPositions.length/3;
 return{targetCount,skinIndex:new Uint16Array(targetCount*4),skinWeight:new Float32Array(targetCount*4)};
}
function transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start,end}){
 let maxDistance=0,totalDistance=0;
 const bestIndices=new Int32Array(4),bestDistances=new Float64Array(4),boneIds=new Uint16Array(16),boneTotals=new Float64Array(16),strongIds=new Uint16Array(4),strongTotals=new Float64Array(4);
 for(let vertex=start;vertex<end;vertex++){
  nearestInto(tree,sourcePositions,targetPositions[vertex*3],targetPositions[vertex*3+1],targetPositions[vertex*3+2],bestIndices,bestDistances);
  const distance=Math.sqrt(bestDistances[0]===Infinity?0:bestDistances[0]);maxDistance=Math.max(maxDistance,distance);totalDistance+=distance;
  let unique=0;
  for(let match=0;match<4;match++){
   const source=bestIndices[match];if(source<0)continue;
   const blend=1/Math.max(Math.sqrt(bestDistances[match]),1e-10);
   for(let slot=0;slot<4;slot++){
    const weight=Number(sourceWeights[source*4+slot]);if(!(weight>0))continue;
    const bone=Number(sourceIndices[source*4+slot]);let found=-1;
    for(let i=0;i<unique;i++)if(boneIds[i]===bone){found=i;break;}
    if(found<0){found=unique;boneIds[unique]=bone;boneTotals[unique]=0;unique++;}
    boneTotals[found]+=weight*blend;
   }
  }
  strongIds.fill(0);strongTotals.fill(0);
  let strongestCount=0;
  for(let i=0;i<unique;i++){
   const weight=boneTotals[i];let at=strongestCount;
   while(at>0&&strongTotals[at-1]<weight){if(at<influenceCount){strongTotals[at]=strongTotals[at-1];strongIds[at]=strongIds[at-1];}at--;}
   if(at<influenceCount){strongTotals[at]=weight;strongIds[at]=boneIds[i];if(strongestCount<influenceCount)strongestCount++;}
  }
  let sum=0;for(let i=0;i<strongestCount;i++)sum+=strongTotals[i];
  const offset=vertex*4;
  if(!(sum>0)){
   const fallback=bestIndices[0]<0?0:bestIndices[0];
   for(let slot=0;slot<4;slot++){skinIndex[offset+slot]=Number(sourceIndices[fallback*4+slot])||0;skinWeight[offset+slot]=Math.max(0,Number(sourceWeights[fallback*4+slot])||0);}
   sum=skinWeight[offset]+skinWeight[offset+1]+skinWeight[offset+2]+skinWeight[offset+3];
   if(!(sum>0)){skinIndex[offset]=0;skinWeight[offset]=1;sum=1;}
  }else{
   for(let slot=0;slot<strongestCount;slot++){skinIndex[offset+slot]=strongIds[slot];skinWeight[offset+slot]=strongTotals[slot];}
   for(let slot=strongestCount;slot<4;slot++){skinIndex[offset+slot]=0;skinWeight[offset+slot]=0;}
  }
  for(let slot=0;slot<4;slot++)skinWeight[offset+slot]/=sum;
 }
 return{maxDistance,totalDistance};
}
export function createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,influenceCount=4,maxIndexedSourceVertices=24000}){
 validateTransferInput(sourcePositions,sourceIndices,sourceWeights,influenceCount,maxIndexedSourceVertices);
 const sourceCount=sourcePositions.length/3,sampleIndices=sampleSourceVertices(sourcePositions,maxIndexedSourceVertices),tree=buildTree(sourcePositions,sampleIndices);
 const run=(targetPositions)=>{
  const {targetCount,skinIndex,skinWeight}=prepareTarget(targetPositions);
  const totals=transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start:0,end:targetCount});
  return{skinIndex,skinWeight,sourceVertexCount:sourceCount,indexedSourceVertexCount:sampleIndices.length,targetVertexCount:targetCount,influenceCount,maxDistance:totals.maxDistance,averageDistance:targetCount?totals.totalDistance/targetCount:0};
 };
 run.async=async(targetPositions,{chunkSize=256,onProgress=null}={})=>{
  const {targetCount,skinIndex,skinWeight}=prepareTarget(targetPositions);
  const chunk=Math.max(64,Math.min(2048,Math.floor(Number(chunkSize)||256)));
  let maxDistance=0,totalDistance=0,lastReported=0;
  for(let start=0;start<targetCount;start+=chunk){
   const end=Math.min(targetCount,start+chunk);
   const totals=transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start,end});
   maxDistance=Math.max(maxDistance,totals.maxDistance);totalDistance+=totals.totalDistance;
   if(typeof onProgress==="function"&&(end===targetCount||end-lastReported>=Math.max(chunk*8,Math.ceil(targetCount*.05)))){
    lastReported=end;onProgress(targetCount?end/targetCount:1);
   }
   if(end<targetCount)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return{skinIndex,skinWeight,sourceVertexCount:sourceCount,indexedSourceVertexCount:sampleIndices.length,targetVertexCount:targetCount,influenceCount,maxDistance,averageDistance:targetCount?totalDistance/targetCount:0};
 };
 return run;
}
export function transferSkinWeights(options){
 const transfer=createSkinWeightTransferIndex(options);
 return transfer(options.targetPositions);
}
