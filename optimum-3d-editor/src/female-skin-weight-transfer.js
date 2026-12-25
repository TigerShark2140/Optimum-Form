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
// Keep a spatially even representative set for the search tree. Large imported
// body meshes can contain hundreds of thousands of vertices; indexing every
// source vertex makes each target lookup unnecessarily expensive. One sample
// per adaptive voxel retains coverage over the complete body surface.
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
 // A pathological flat or duplicated point cloud can still exceed the cap.
 // Deterministic even stepping is the final bounded-memory fallback.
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
function nearest(tree,points,x,y,z,count){
 const best=[];
 const insert=(index,distance)=>{
  let at=best.length;
  while(at>0&&best[at-1].distance>distance)at--;
  best.splice(at,0,{index,distance});
  if(best.length>count)best.pop();
 };
 function visit(node){
  if(!node)return;
  const i=node.index,dx=x-points[i*3],dy=y-points[i*3+1],dz=z-points[i*3+2];
  insert(i,dx*dx+dy*dy+dz*dz);
  const delta=node.axis===0?dx:node.axis===1?dy:dz;
  const near=delta<0?node.left:node.right,far=delta<0?node.right:node.left;
  visit(near);
  const limit=best.length<count?Infinity:best[best.length-1].distance;
  if(delta*delta<=limit)visit(far);
 }
 visit(tree);
 return best;
}
export function createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,influenceCount=4,maxIndexedSourceVertices=24000}){
 const arrays=[sourcePositions,sourceIndices,sourceWeights];
 if(arrays.some(value=>!value||typeof value.length!=="number"))throw new TypeError("Skin weight transfer requires source and target vertex arrays.");
 if(sourcePositions.length%3||sourceIndices.length%4||sourceWeights.length!==sourceIndices.length||sourceIndices.length/4!==sourcePositions.length/3)throw new Error("Skin weight transfer arrays have incompatible vertex counts.");
 if(!sourcePositions.length)throw new Error("Skin weight transfer requires source vertices.");
 if(!Number.isInteger(influenceCount)||influenceCount<1||influenceCount>4)throw new RangeError("Influence count must be between one and four.");
 if(!Number.isInteger(maxIndexedSourceVertices)||maxIndexedSourceVertices<256)throw new RangeError("The source search index must contain at least 256 vertices.");
 for(let i=0;i<sourcePositions.length;i++)if(!Number.isFinite(sourcePositions[i]))throw new Error("Source skin coordinates must be finite.");
 for(let i=0;i<sourceIndices.length;i++)if(!Number.isInteger(Number(sourceIndices[i]))||Number(sourceIndices[i])<0||Number(sourceIndices[i])>65535)throw new Error("Source rig contains a bone index outside the supported range.");
 const sourceCount=sourcePositions.length/3,sampleIndices=sampleSourceVertices(sourcePositions,maxIndexedSourceVertices),tree=buildTree(sourcePositions,sampleIndices);
 const validateTargets=targetPositions=>{
  if(!targetPositions||targetPositions.length%3)throw new Error("Target skin coordinates must contain complete xyz vertices.");
  for(let i=0;i<targetPositions.length;i++)if(!Number.isFinite(targetPositions[i]))throw new Error("Target skin coordinates must be finite.");
 };
 const processRange=(targetPositions,start,end,skinIndex,skinWeight,stats)=>{
  for(let vertex=start;vertex<end;vertex++){
   const found=nearest(tree,sourcePositions,targetPositions[vertex*3],targetPositions[vertex*3+1],targetPositions[vertex*3+2],4);
   const totals=new Map(),distance=Math.sqrt(found[0]?.distance??0);
   stats.maxDistance=Math.max(stats.maxDistance,distance);stats.totalDistance+=distance;
   for(const match of found){
    const blend=1/Math.max(match.distance,1e-10);
    for(let slot=0;slot<4;slot++){
     const weight=Number(sourceWeights[match.index*4+slot]);if(!(weight>0))continue;
     const bone=Number(sourceIndices[match.index*4+slot]);totals.set(bone,(totals.get(bone)||0)+weight*blend);
    }
   }
   const strongest=[...totals].sort((a,b)=>b[1]-a[1]).slice(0,influenceCount);
   let sum=strongest.reduce((total,item)=>total+item[1],0);
   if(!(sum>0)){
    const fallback=found[0]?.index??0;
    for(let slot=0;slot<4;slot++){skinIndex[vertex*4+slot]=Number(sourceIndices[fallback*4+slot])||0;skinWeight[vertex*4+slot]=Math.max(0,Number(sourceWeights[fallback*4+slot])||0);}
    sum=skinWeight[vertex*4]+skinWeight[vertex*4+1]+skinWeight[vertex*4+2]+skinWeight[vertex*4+3];
    if(!(sum>0)){skinIndex[vertex*4]=0;skinWeight[vertex*4]=1;sum=1;}
   }else strongest.forEach(([bone,weight],slot)=>{skinIndex[vertex*4+slot]=bone;skinWeight[vertex*4+slot]=weight;});
   for(let slot=0;slot<4;slot++)skinWeight[vertex*4+slot]/=sum;
  }
 };
 const result=(targetCount,skinIndex,skinWeight,stats)=>({
  skinIndex,skinWeight,sourceVertexCount:sourceCount,indexedSourceVertexCount:sampleIndices.length,
  targetVertexCount:targetCount,influenceCount,maxDistance:stats.maxDistance,
  averageDistance:targetCount?stats.totalDistance/targetCount:0
 });
 const transfer=targetPositions=>{
  validateTargets(targetPositions);
  const targetCount=targetPositions.length/3,skinIndex=new Uint16Array(targetCount*4),skinWeight=new Float32Array(targetCount*4),stats={maxDistance:0,totalDistance:0};
  processRange(targetPositions,0,targetCount,skinIndex,skinWeight,stats);
  return result(targetCount,skinIndex,skinWeight,stats);
 };
 // Keep the synchronous API for small callers; large editor meshes use this single-pass\n // async variant so the same nearest-neighbour work can yield to the browser.\n transfer.async=async(targetPositions,{chunkSize=1800,yieldControl,onProgress}={})=>{
  validateTargets(targetPositions);
  if(!Number.isInteger(chunkSize)||chunkSize<1)throw new RangeError("Transfer chunk size must be a positive integer.");
  const targetCount=targetPositions.length/3,skinIndex=new Uint16Array(targetCount*4),skinWeight=new Float32Array(targetCount*4),stats={maxDistance:0,totalDistance:0};
  const yieldToBrowser=yieldControl||(()=>new Promise(resolve=>{
   let settled=false;
   const timer=setTimeout(()=>{if(settled)return;settled=true;resolve();},16);
   if(typeof requestAnimationFrame==="function")requestAnimationFrame(()=>{if(settled)return;settled=true;clearTimeout(timer);resolve();});
  }));
  for(let start=0;start<targetCount;start+=chunkSize){
   const end=Math.min(targetCount,start+chunkSize);
   processRange(targetPositions,start,end,skinIndex,skinWeight,stats);
   onProgress?.({start,end,total:targetCount,progress:targetCount?end/targetCount:1});
   if(end<targetCount)await yieldToBrowser();
  }
  return result(targetCount,skinIndex,skinWeight,stats);
 };
 return transfer;
}
