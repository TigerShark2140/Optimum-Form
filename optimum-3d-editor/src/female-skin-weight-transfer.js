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
}
function prepareTarget(targetPositions){
 if(!targetPositions||targetPositions.length%3)throw new Error("Target skin coordinates must contain complete xyz vertices.");
 for(let i=0;i<targetPositions.length;i++)if(!Number.isFinite(targetPositions[i]))throw new Error("Target skin coordinates must be finite.");
 const targetCount=targetPositions.length/3;
 return{targetCount,skinIndex:new Uint16Array(targetCount*4),skinWeight:new Float32Array(targetCount*4)};
}
function buildTriangleAdjacency(sourceTriangles,vertexCount){
 if(!sourceTriangles)return null;
 if(sourceTriangles.length%3)throw new Error("Source triangle indices must contain complete triangles.");
 const triangleCount=sourceTriangles.length/3,offsets=new Uint32Array(vertexCount+1);
 for(let i=0;i<sourceTriangles.length;i++){
  const vertex=Number(sourceTriangles[i]);
  if(!Number.isInteger(vertex)||vertex<0||vertex>=vertexCount)throw new Error("Source triangle references a vertex outside the source skin.");
  offsets[vertex+1]++;
 }
 for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1];
 const cursor=offsets.slice(0,vertexCount),triangles=new Uint32Array(sourceTriangles.length);
 for(let triangle=0;triangle<triangleCount;triangle++)for(let corner=0;corner<3;corner++){
  const vertex=Number(sourceTriangles[triangle*3+corner]);triangles[cursor[vertex]++]=triangle;
 }
 return{offsets,triangles,triangleCount};
}
function closestPointOnTriangle(px,py,pz,aIndex,bIndex,cIndex,points,out){
 const ax=coordinate(points,aIndex,0),ay=coordinate(points,aIndex,1),az=coordinate(points,aIndex,2);
 const abx=coordinate(points,bIndex,0)-ax,aby=coordinate(points,bIndex,1)-ay,abz=coordinate(points,bIndex,2)-az;
 const acx=coordinate(points,cIndex,0)-ax,acy=coordinate(points,cIndex,1)-ay,acz=coordinate(points,cIndex,2)-az;
 const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;if(nx*nx+ny*ny+nz*nz<1e-20)return Infinity;
 const apx=px-ax,apy=py-ay,apz=pz-az,d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz;
 let u,v,w;
 if(d1<=0&&d2<=0){u=1;v=0;w=0;}
 else{
  const bpx=px-coordinate(points,bIndex,0),bpy=py-coordinate(points,bIndex,1),bpz=pz-coordinate(points,bIndex,2),d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;
  if(d3>=0&&d4<=d3){u=0;v=1;w=0;}
  else{
   const vc=d1*d4-d3*d2;
   if(vc<=0&&d1>=0&&d3<=0){v=d1/(d1-d3);u=1-v;w=0;}
   else{
    const cpx=px-coordinate(points,cIndex,0),cpy=py-coordinate(points,cIndex,1),cpz=pz-coordinate(points,cIndex,2),d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;
    if(d6>=0&&d5<=d6){u=0;v=0;w=1;}
    else{
     const vb=d5*d2-d1*d6;
     if(vb<=0&&d2>=0&&d6<=0){w=d2/(d2-d6);u=1-w;v=0;}
     else{
      const va=d3*d6-d5*d4;
      if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){w=(d4-d3)/((d4-d3)+(d5-d6));v=1-w;u=0;}
      else{const denominator=1/(va+vb+vc);v=vb*denominator;w=vc*denominator;u=1-v-w;}
     }
    }
   }
  }
 }
 const qx=u*ax+v*coordinate(points,bIndex,0)+w*coordinate(points,cIndex,0);
 const qy=u*ay+v*coordinate(points,bIndex,1)+w*coordinate(points,cIndex,1);
 const qz=u*az+v*coordinate(points,bIndex,2)+w*coordinate(points,cIndex,2);
 const dx=px-qx,dy=py-qy,dz=pz-qz;out[0]=u;out[1]=v;out[2]=w;
 return dx*dx+dy*dy+dz*dz;
}
function closestSourceTriangle({points,triangles,adjacency,marks,stamp,nearestIndices,x,y,z,result,barycentric}){
 result.triangle=-1;result.distance=Infinity;
 if(!adjacency)return false;
 for(let match=0;match<nearestIndices.length;match++){
  const vertex=nearestIndices[match];if(vertex<0)continue;
  for(let at=adjacency.offsets[vertex];at<adjacency.offsets[vertex+1];at++){
   const triangle=adjacency.triangles[at];if(marks[triangle]===stamp)continue;marks[triangle]=stamp;
   const offset=triangle*3,a=Number(triangles[offset]),b=Number(triangles[offset+1]),c=Number(triangles[offset+2]);
   const distance=closestPointOnTriangle(x,y,z,a,b,c,points,barycentric);
   if(distance<result.distance){result.distance=distance;result.triangle=triangle;result.a=a;result.b=b;result.c=c;result.u=barycentric[0];result.v=barycentric[1];result.w=barycentric[2];}
  }
 }
 return result.triangle>=0;
}
function transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start,end,sourceTriangles=null,triangleAdjacency=null,triangleMarks=null}){
 let maxDistance=0,totalDistance=0;
 const bestIndices=new Int32Array(4),bestDistances=new Float64Array(4),boneIds=new Uint16Array(16),boneTotals=new Float64Array(16),strongIds=new Uint16Array(4),strongTotals=new Float64Array(4),triangleResult={triangle:-1,distance:Infinity},triangleBarycentric=new Float64Array(3);let triangleStamp=0;
 for(let vertex=start;vertex<end;vertex++){
  nearestInto(tree,sourcePositions,targetPositions[vertex*3],targetPositions[vertex*3+1],targetPositions[vertex*3+2],bestIndices,bestDistances);
  triangleStamp++;
  const hasTriangle=sourceTriangles&&closestSourceTriangle({points:sourcePositions,triangles:sourceTriangles,adjacency:triangleAdjacency,marks:triangleMarks,stamp:triangleStamp,nearestIndices:bestIndices,x:targetPositions[vertex*3],y:targetPositions[vertex*3+1],z:targetPositions[vertex*3+2],result:triangleResult,barycentric:triangleBarycentric});
  const distance=Math.sqrt(hasTriangle?triangleResult.distance:bestDistances[0]??0);maxDistance=Math.max(maxDistance,distance);totalDistance+=distance;
  let unique=0;
  const addSourceInfluences=(source,blend)=>{
   if(!(blend>0))return;
   for(let slot=0;slot<4;slot++){
    const weight=Number(sourceWeights[source*4+slot]);if(!(weight>0))continue;
    const bone=Number(sourceIndices[source*4+slot]);let found=-1;
    for(let i=0;i<unique;i++)if(boneIds[i]===bone){found=i;break;}
    if(found<0){found=unique;boneIds[unique]=bone;boneTotals[unique]=0;unique++;}
    boneTotals[found]+=weight*blend;
   }
  };
  if(hasTriangle){
   addSourceInfluences(triangleResult.a,triangleResult.u);addSourceInfluences(triangleResult.b,triangleResult.v);addSourceInfluences(triangleResult.c,triangleResult.w);
  }else{
   for(let match=0;match<4;match++){const source=bestIndices[match];if(source>=0)addSourceInfluences(source,1/Math.max(Math.sqrt(bestDistances[match]),1e-10));}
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
export function createSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,sourceTriangles=null,influenceCount=4,maxIndexedSourceVertices=24000}){
 validateTransferInput(sourcePositions,sourceIndices,sourceWeights,influenceCount,maxIndexedSourceVertices);
 const sourceCount=sourcePositions.length/3,sampleIndices=sampleSourceVertices(sourcePositions,maxIndexedSourceVertices),tree=buildTree(sourcePositions,sampleIndices);
 const triangleAdjacency=buildTriangleAdjacency(sourceTriangles,sourceCount),triangleMarks=triangleAdjacency?new Uint32Array(triangleAdjacency.triangleCount):null;
 const run=(targetPositions)=>{
  const {targetCount,skinIndex,skinWeight}=prepareTarget(targetPositions);
  const totals=transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start:0,end:targetCount,sourceTriangles,triangleAdjacency,triangleMarks});
  return{skinIndex,skinWeight,sourceVertexCount:sourceCount,indexedSourceVertexCount:sampleIndices.length,targetVertexCount:targetCount,influenceCount,maxDistance:totals.maxDistance,averageDistance:targetCount?totals.totalDistance/targetCount:0};
 };
 run.async=async(targetPositions,{chunkSize=256,onProgress=null}={})=>{
  const {targetCount,skinIndex,skinWeight}=prepareTarget(targetPositions);
  const chunk=Math.max(64,Math.min(2048,Math.floor(Number(chunkSize)||256)));
  let maxDistance=0,totalDistance=0,lastReported=0;
  for(let start=0;start<targetCount;start+=chunk){
   const end=Math.min(targetCount,start+chunk);
   const totals=transferRange({tree,sourcePositions,sourceIndices,sourceWeights,influenceCount,targetPositions,skinIndex,skinWeight,start,end,sourceTriangles,triangleAdjacency,triangleMarks});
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
