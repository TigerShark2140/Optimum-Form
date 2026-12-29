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


// Surface-aware transfer for Boolean output vertices. Unlike nearest-vertex
// sampling, this finds the closest point on a source triangle and interpolates
// its three vertices' bone influences using the exact barycentric coordinates.
function closestPointOnTriangle(px,py,pz,a,b,c,out){
 const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2],acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2];
 const apx=px-a[0],apy=py-a[1],apz=pz-a[2];
 const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz;
 let u=0,v=0,w=0,qx,qy,qz;
 if(d1<=0&&d2<=0){u=1;qx=a[0];qy=a[1];qz=a[2];}
 else{
  const bpx=px-b[0],bpy=py-b[1],bpz=pz-b[2],d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;
  if(d3>=0&&d4<=d3){v=1;qx=b[0];qy=b[1];qz=b[2];}
  else{
   const vc=d1*d4-d3*d2;
   if(vc<=0&&d1>=0&&d3<=0){v=d1/(d1-d3);u=1-v;qx=a[0]+v*abx;qy=a[1]+v*aby;qz=a[2]+v*abz;}
   else{
    const cpx=px-c[0],cpy=py-c[1],cpz=pz-c[2],d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;
    if(d6>=0&&d5<=d6){w=1;qx=c[0];qy=c[1];qz=c[2];}
    else{
     const vb=d5*d2-d1*d6;
     if(vb<=0&&d2>=0&&d6<=0){w=d2/(d2-d6);u=1-w;qx=a[0]+w*acx;qy=a[1]+w*acy;qz=a[2]+w*acz;}
     else{
      const va=d3*d6-d5*d4;
      if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){w=(d4-d3)/((d4-d3)+(d5-d6));v=1-w;qx=b[0]+w*(c[0]-b[0]);qy=b[1]+w*(c[1]-b[1]);qz=b[2]+w*(c[2]-b[2]);}
      else{const inverse=1/(va+vb+vc);v=vb*inverse;w=vc*inverse;u=1-v-w;qx=u*a[0]+v*b[0]+w*c[0];qy=u*a[1]+v*b[1]+w*c[1];qz=u*a[2]+v*b[2]+w*c[2];}
     }
    }
   }
  }
 }
 const dx=px-qx,dy=py-qy,dz=pz-qz;
 out[0]=u;out[1]=v;out[2]=w;out[3]=dx*dx+dy*dy+dz*dz;
 return out;
}
function boundsDistanceSq(node,x,y,z){
 const dx=x<node.min[0]?node.min[0]-x:x>node.max[0]?x-node.max[0]:0;
 const dy=y<node.min[1]?node.min[1]-y:y>node.max[1]?y-node.max[1]:0;
 const dz=z<node.min[2]?node.min[2]-z:z>node.max[2]?z-node.max[2]:0;
 return dx*dx+dy*dy+dz*dz;
}
function buildSurfaceTree(triangles,depth=0){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const triangle of triangles)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],triangle.min[axis]);max[axis]=Math.max(max[axis],triangle.max[axis]);}
 if(triangles.length<=8)return{min,max,triangles};
 const axis=[0,1,2].reduce((best,value)=>max[value]-min[value]>max[best]-min[best]?value:best,0);
 triangles.sort((a,b)=>a.center[axis]-b.center[axis]);
 const middle=triangles.length>>1;
 return{min,max,left:buildSurfaceTree(triangles.slice(0,middle),depth+1),right:buildSurfaceTree(triangles.slice(middle),depth+1)};
}
function visitSurfaceTree(node,sourcePositions,x,y,z,best,closest){
 if(boundsDistanceSq(node,x,y,z)>best.distanceSq)return;
 if(node.triangles){
  for(const triangle of node.triangles){
   const a=[coordinate(sourcePositions,triangle.a,0),coordinate(sourcePositions,triangle.a,1),coordinate(sourcePositions,triangle.a,2)];
   const b=[coordinate(sourcePositions,triangle.b,0),coordinate(sourcePositions,triangle.b,1),coordinate(sourcePositions,triangle.b,2)];
   const c=[coordinate(sourcePositions,triangle.c,0),coordinate(sourcePositions,triangle.c,1),coordinate(sourcePositions,triangle.c,2)];
   const candidate=closestPointOnTriangle(x,y,z,a,b,c,closest);
   if(candidate[3]<best.distanceSq){best.distanceSq=candidate[3];best.triangle=triangle;best.barycentric=[candidate[0],candidate[1],candidate[2]];}
  }
  return;
 }
 const leftDistance=boundsDistanceSq(node.left,x,y,z),rightDistance=boundsDistanceSq(node.right,x,y,z);
 if(leftDistance<=rightDistance){visitSurfaceTree(node.left,sourcePositions,x,y,z,best,closest);visitSurfaceTree(node.right,sourcePositions,x,y,z,best,closest);}
 else{visitSurfaceTree(node.right,sourcePositions,x,y,z,best,closest);visitSurfaceTree(node.left,sourcePositions,x,y,z,best,closest);}
}
function validateSurfaceTransferInput(sourcePositions,sourceIndices,sourceWeights,sourceTriangleIndices){
 validateTransferInput(sourcePositions,sourceIndices,sourceWeights,4,24000);
 if(!sourceTriangleIndices||sourceTriangleIndices.length%3)throw new Error("Surface skin transfer requires complete source triangles.");
 const vertexCount=sourcePositions.length/3;
 for(let i=0;i<sourceTriangleIndices.length;i++)if(!Number.isInteger(Number(sourceTriangleIndices[i]))||Number(sourceTriangleIndices[i])<0||Number(sourceTriangleIndices[i])>=vertexCount)throw new Error("A source triangle references a vertex outside the source mesh.");
}
export function createSurfaceSkinWeightTransferIndex({sourcePositions,sourceIndices,sourceWeights,sourceTriangleIndices,maxSkinTransferDistance=Infinity}){
 validateSurfaceTransferInput(sourcePositions,sourceIndices,sourceWeights,sourceTriangleIndices);
 const triangles=[];
 for(let i=0;i<sourceTriangleIndices.length;i+=3){
  const a=Number(sourceTriangleIndices[i]),b=Number(sourceTriangleIndices[i+1]),c=Number(sourceTriangleIndices[i+2]);
  const ax=coordinate(sourcePositions,a,0),ay=coordinate(sourcePositions,a,1),az=coordinate(sourcePositions,a,2);
  const bx=coordinate(sourcePositions,b,0),by=coordinate(sourcePositions,b,1),bz=coordinate(sourcePositions,b,2);
  const cx=coordinate(sourcePositions,c,0),cy=coordinate(sourcePositions,c,1),cz=coordinate(sourcePositions,c,2);
  const areaX=(by-ay)*(cz-az)-(bz-az)*(cy-ay),areaY=(bz-az)*(cx-ax)-(bx-ax)*(cz-az),areaZ=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
  if(areaX*areaX+areaY*areaY+areaZ*areaZ<1e-18)continue;
  triangles.push({a,b,c,min:[Math.min(ax,bx,cx),Math.min(ay,by,cy),Math.min(az,bz,cz)],max:[Math.max(ax,bx,cx),Math.max(ay,by,cy),Math.max(az,bz,cz)],center:[(ax+bx+cx)/3,(ay+by+cy)/3,(az+bz+cz)/3]});
 }
 if(!triangles.length)throw new Error("Surface skin transfer found no non-degenerate source triangles.");
 const tree=buildSurfaceTree(triangles),sourceCount=sourcePositions.length/3;
 const run=targetPositions=>{
  const target=prepareTarget(targetPositions),{targetCount,skinIndex,skinWeight}=target;
  let maxDistance=0,totalDistance=0;
  const closest=new Float64Array(4),boneIds=new Uint16Array(12),boneTotals=new Float64Array(12),strongIds=new Uint16Array(4),strongTotals=new Float64Array(4);
  for(let vertex=0;vertex<targetCount;vertex++){
   const x=targetPositions[vertex*3],y=targetPositions[vertex*3+1],z=targetPositions[vertex*3+2],best={distanceSq:Infinity,triangle:null,barycentric:null};
   visitSurfaceTree(tree,sourcePositions,x,y,z,best,closest);
   if(!best.triangle)throw new Error("No source surface could be matched to a welded vertex.");
   const distance=Math.sqrt(best.distanceSq);maxDistance=Math.max(maxDistance,distance);totalDistance+=distance;
   if(distance>maxSkinTransferDistance)throw new Error("A welded vertex is too far from the source surface for safe skin transfer ("+distance.toFixed(3)+" m).");
   let unique=0;
   const sourceVertices=[best.triangle.a,best.triangle.b,best.triangle.c];
   for(let corner=0;corner<3;corner++){
    const source=sourceVertices[corner],blend=best.barycentric[corner];
    if(!(blend>0))continue;
    for(let slot=0;slot<4;slot++){
     const weight=Number(sourceWeights[source*4+slot])*blend;if(!(weight>0))continue;
     const bone=Number(sourceIndices[source*4+slot]);let found=-1;
     for(let i=0;i<unique;i++)if(boneIds[i]===bone){found=i;break;}
     if(found<0){found=unique;boneIds[unique]=bone;boneTotals[unique]=0;unique++;}
     boneTotals[found]+=weight;
    }
   }
   strongIds.fill(0);strongTotals.fill(0);let strongestCount=0;
   for(let i=0;i<unique;i++){
    const weight=boneTotals[i];let at=strongestCount;
    while(at>0&&strongTotals[at-1]<weight){if(at<4){strongTotals[at]=strongTotals[at-1];strongIds[at]=strongIds[at-1];}at--;}
    if(at<4){strongTotals[at]=weight;strongIds[at]=boneIds[i];if(strongestCount<4)strongestCount++;}
   }
   let sum=0;for(let i=0;i<strongestCount;i++)sum+=strongTotals[i];
   if(!(sum>0))throw new Error("A welded vertex could not inherit any positive bone influence.");
   const offset=vertex*4;
   for(let slot=0;slot<4;slot++){skinIndex[offset+slot]=slot<strongestCount?strongIds[slot]:0;skinWeight[offset+slot]=slot<strongestCount?strongTotals[slot]/sum:0;}
  }
  return{skinIndex,skinWeight,sourceVertexCount:sourceCount,sourceTriangleCount:triangles.length,targetVertexCount:targetCount,maxDistance,averageDistance:targetCount?totalDistance/targetCount:0};
 };
 run.async=async(targetPositions,{chunkSize=256,onProgress=null}={})=>{
  const target=prepareTarget(targetPositions),{targetCount,skinIndex,skinWeight}=target;
  let maxDistance=0,totalDistance=0,lastReported=0;
  const closest=new Float64Array(4),boneIds=new Uint16Array(12),boneTotals=new Float64Array(12),strongIds=new Uint16Array(4),strongTotals=new Float64Array(4);
  const chunk=Math.max(32,Math.min(1024,Math.floor(Number(chunkSize)||256)));
  for(let start=0;start<targetCount;start+=chunk){
   const end=Math.min(targetCount,start+chunk);
   for(let vertex=start;vertex<end;vertex++){
    const x=targetPositions[vertex*3],y=targetPositions[vertex*3+1],z=targetPositions[vertex*3+2],best={distanceSq:Infinity,triangle:null,barycentric:null};
    visitSurfaceTree(tree,sourcePositions,x,y,z,best,closest);
    if(!best.triangle)throw new Error("No source surface could be matched to a welded vertex.");
    const distance=Math.sqrt(best.distanceSq);maxDistance=Math.max(maxDistance,distance);totalDistance+=distance;
    if(distance>maxSkinTransferDistance)throw new Error("A welded vertex is too far from the source surface for safe skin transfer ("+distance.toFixed(3)+" m).");
    let unique=0;
    const sourceVertices=[best.triangle.a,best.triangle.b,best.triangle.c];
    for(let corner=0;corner<3;corner++){
     const source=sourceVertices[corner],blend=best.barycentric[corner];if(!(blend>0))continue;
     for(let slot=0;slot<4;slot++){
      const weight=Number(sourceWeights[source*4+slot])*blend;if(!(weight>0))continue;
      const bone=Number(sourceIndices[source*4+slot]);let found=-1;
      for(let i=0;i<unique;i++)if(boneIds[i]===bone){found=i;break;}
      if(found<0){found=unique;boneIds[unique]=bone;boneTotals[unique]=0;unique++;}
      boneTotals[found]+=weight;
     }
    }
    strongIds.fill(0);strongTotals.fill(0);let strongestCount=0;
    for(let i=0;i<unique;i++){const weight=boneTotals[i];let at=strongestCount;while(at>0&&strongTotals[at-1]<weight){if(at<4){strongTotals[at]=strongTotals[at-1];strongIds[at]=strongIds[at-1];}at--;}if(at<4){strongTotals[at]=weight;strongIds[at]=boneIds[i];if(strongestCount<4)strongestCount++;}}
    let sum=0;for(let i=0;i<strongestCount;i++)sum+=strongTotals[i];if(!(sum>0))throw new Error("A welded vertex could not inherit any positive bone influence.");
    const offset=vertex*4;for(let slot=0;slot<4;slot++){skinIndex[offset+slot]=slot<strongestCount?strongIds[slot]:0;skinWeight[offset+slot]=slot<strongestCount?strongTotals[slot]/sum:0;}
   }
   if(typeof onProgress==="function"){lastReported=end;onProgress(targetCount?end/targetCount:1);}
   if(end<targetCount)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return{skinIndex,skinWeight,sourceVertexCount:sourceCount,sourceTriangleCount:triangles.length,targetVertexCount:targetCount,maxDistance,averageDistance:targetCount?totalDistance/targetCount:0};
 };
 return run;
}
