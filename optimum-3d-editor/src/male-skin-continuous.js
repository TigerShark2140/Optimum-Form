// Animation-first skin rebuild: preserve the proven source joint bridges, then
// weld every body region and bridge into one continuous skinned surface.
import { buildMaleSkin as buildSegmentedSource } from "./male-skin.js?v=23";

function createSkinTextures(THREE){
 const size=1024,colour=document.createElement("canvas"),rough=document.createElement("canvas"),bump=document.createElement("canvas");
 for(const canvas of [colour,rough,bump]){canvas.width=size;canvas.height=size;}
 const c=colour.getContext("2d"),r=rough.getContext("2d"),b=bump.getContext("2d");
 const image=c.createImageData(size,size),roughImage=r.createImageData(size,size),bumpImage=b.createImageData(size,size);
 let seed=214013;const random=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
 for(let i=0;i<size*size;i++){
  const n=(random()-.5)*13,variation=(random()-.5)*5;
  image.data[i*4]=Math.max(0,Math.min(255,220+n+variation));
  image.data[i*4+1]=Math.max(0,Math.min(255,174+n*.78));
  image.data[i*4+2]=Math.max(0,Math.min(255,151+n*.72));
  image.data[i*4+3]=255;
  const rv=Math.max(0,Math.min(255,184+(random()-.5)*20));
  roughImage.data[i*4]=roughImage.data[i*4+1]=roughImage.data[i*4+2]=rv;roughImage.data[i*4+3]=255;
  const pore=random()<.035?-18:random()<.045?12:0,bv=Math.max(0,Math.min(255,128+pore+(random()-.5)*9));
  bumpImage.data[i*4]=bumpImage.data[i*4+1]=bumpImage.data[i*4+2]=bv;bumpImage.data[i*4+3]=255;
 }
 c.putImageData(image,0,0);r.putImageData(roughImage,0,0);b.putImageData(bumpImage,0,0);
 for(let i=0;i<18000;i++){
  const x=random()*size,y=random()*size,rad=.25+random()*.8;
  b.fillStyle=random()>.5?"rgba(255,255,255,.14)":"rgba(0,0,0,.12)";b.beginPath();b.arc(x,y,rad,0,Math.PI*2);b.fill();
 }
 const map=new THREE.CanvasTexture(colour),roughnessMap=new THREE.CanvasTexture(rough),bumpMap=new THREE.CanvasTexture(bump);
 map.colorSpace=THREE.SRGBColorSpace;
 for(const texture of [map,roughnessMap,bumpMap]){texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;}
 return{map,roughnessMap,bumpMap};
}
function muscleRelief(THREE,point,normal,bounds){
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),h=size.y,x=point.x-center.x;
 const front=Math.max(0,normal.z);if(front<.15)return 0;
 const gaussian=(a,b,wx,wy)=>Math.exp(-((a/wx)**2+(b/wy)**2)*1.65);
 const pecY=bounds.min.y+h*.735,pecX=size.x*.115,pecW=size.x*.105,pecH=h*.038;
 let relief=(gaussian(x-pecX,point.y-pecY,pecW,pecH)+gaussian(x+pecX,point.y-pecY,pecW,pecH))*.0045;
 const abY=[.665,.625,.585],abX=size.x*.052,abW=size.x*.047,abH=h*.018;
 for(const row of abY)for(const side of [-1,1])relief+=gaussian(x-side*abX,point.y-(bounds.min.y+h*row),abW,abH)*.0019;
 return relief*front;
}
const quantize=value=>Math.round(value*100000);
const positionKey=p=>[p.x,p.y,p.z].map(quantize).join(",");
const uvKey=(uv,index)=>uv?[quantize(uv.getX(index)),quantize(uv.getY(index))].join(","):"0,0";
const getComponent=(attribute,index,component)=>component===0?attribute.getX(index):component===1?attribute.getY(index):component===2?attribute.getZ(index):attribute.getW(index);
function meshTriangles(geometry){
 if(geometry.index)return geometry.index.array;
 return Array.from({length:geometry.getAttribute("position").count},(_,index)=>index);
}
function mergeBodySections(THREE,source,root,skeleton,targetBounds,partBoneMap){
 const keep=new Set(["neutral-pelvis-base","legacy-1-shaft","legacy-1-glans"]);
 const group=source.group;root.updateMatrixWorld(true);group.updateWorldMatrix(true,false);
 const inverseGroup=group.matrixWorld.clone().invert();
 const positions=[],uvs=[],indices=[],vertices=new Map(),normalSums=new Map(),weightSums=new Map(),weightCounts=new Map();
 let sourceVertexCount=0,sourceTriangleCount=0;
 const bodySections=Object.entries(source.sections).filter(([key])=>!keep.has(key));
 for(const [sectionKey,section] of bodySections){
  for(const mesh of [...section.children]){
   if(!mesh.isSkinnedMesh)continue;
   mesh.updateWorldMatrix(true,false);
   const transform=inverseGroup.clone().multiply(mesh.matrixWorld),normalMatrix=new THREE.Matrix3().getNormalMatrix(transform);
   const geometry=mesh.geometry,p=geometry.getAttribute("position"),n=geometry.getAttribute("normal"),uv=geometry.getAttribute("uv"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
   if(!p||!skinIndex||!skinWeight)throw new Error("A source skin section is missing vertex positions or rig weights.");
   const remap=new Uint32Array(p.count);
   for(let vertex=0;vertex<p.count;vertex++){
    const point=new THREE.Vector3(p.getX(vertex),p.getY(vertex),p.getZ(vertex)).applyMatrix4(transform);
    const normal=n?new THREE.Vector3(n.getX(vertex),n.getY(vertex),n.getZ(vertex)).applyMatrix3(normalMatrix).normalize():new THREE.Vector3(0,1,0);
    // Weld by position alone across UV seams. The procedural skin texture
    // uses a continuous cylindrical UV projection, so part boundaries cannot
    // leave duplicate vertices or dotted gaps in the rendered shell.
    const pk=positionKey(point),key=pk;
    if(!normalSums.has(pk)){normalSums.set(pk,new THREE.Vector3());weightSums.set(pk,new Map());weightCounts.set(pk,0);}
    normalSums.get(pk).add(normal);weightCounts.set(pk,weightCounts.get(pk)+1);
    const sums=weightSums.get(pk);
    for(let slot=0;slot<4;slot++){
     const weight=getComponent(skinWeight,vertex,slot),bone=Math.round(getComponent(skinIndex,vertex,slot));
     if(weight>1e-7)sums.set(bone,(sums.get(bone)||0)+weight);
    }
    if(!vertices.has(key)){
     vertices.set(key,positions.length/3);positions.push(point.x,point.y,point.z);
     const aligned=point.clone().multiplyScalar(source.scale).add(new THREE.Vector3(...source.offset));
     const center=targetBounds.getCenter(new THREE.Vector3()),size=targetBounds.getSize(new THREE.Vector3());
     uvs.push(Math.atan2(aligned.z-center.z,aligned.x-center.x)/(Math.PI*2)+.5,(aligned.y-targetBounds.min.y)/size.y);
    }
    remap[vertex]=vertices.get(key);sourceVertexCount++;
   }
   const triangleIndices=meshTriangles(geometry);
   for(const index of triangleIndices)indices.push(remap[index]);
   sourceTriangleCount+=triangleIndices.length/3;
  }
  group.remove(section);
  section.traverse(object=>{if(object.isMesh)object.geometry?.dispose();});
 }
 const baseVertexCount=positions.length/3,normals=new Float32Array(baseVertexCount*3),skinIndices=new Uint16Array(baseVertexCount*4),skinWeights=new Float32Array(baseVertexCount*4);
 // Some source regions meet with opposite vertex-normal winding. Build a
 // geometric fallback so those welded seam vertices cannot shade as black.
 const fallbackNormals=Array.from({length:baseVertexCount},()=>new THREE.Vector3());
 for(let face=0;face<indices.length;face+=3){
  const ia=indices[face],ib=indices[face+1],ic=indices[face+2];
  const a=new THREE.Vector3(positions[ia*3],positions[ia*3+1],positions[ia*3+2]);
  const b=new THREE.Vector3(positions[ib*3],positions[ib*3+1],positions[ib*3+2]);
  const c=new THREE.Vector3(positions[ic*3],positions[ic*3+1],positions[ic*3+2]);
  const faceNormal=b.sub(a).cross(c.sub(a));
  if(faceNormal.lengthSq()>1e-12){fallbackNormals[ia].add(faceNormal);fallbackNormals[ib].add(faceNormal);fallbackNormals[ic].add(faceNormal);}
 }
 let normalFallbackVertices=0;
 const scale=source.scale,offset=new THREE.Vector3(...source.offset);
 for(const [key,index] of vertices){
  const pk=key.split("|")[0],normal=normalSums.get(pk)?.clone()||new THREE.Vector3();
  if(normal.lengthSq()<1e-8){normal.copy(fallbackNormals[index]);normalFallbackVertices++;}
  if(normal.lengthSq()<1e-8)normal.set(0,1,0);
  normal.normalize();
  normals[index*3]=normal.x;normals[index*3+1]=normal.y;normals[index*3+2]=normal.z;
  const aligned=new THREE.Vector3(positions[index*3],positions[index*3+1],positions[index*3+2]).multiplyScalar(scale).add(offset);
  const relief=muscleRelief(THREE,aligned,normal,targetBounds);
  if(relief){positions[index*3]+=normal.x*relief/scale;positions[index*3+1]+=normal.y*relief/scale;positions[index*3+2]+=normal.z*relief/scale;}
  const sums=weightSums.get(pk)||new Map(),count=weightCounts.get(pk)||1;
  const top=[...sums].map(([bone,value])=>[bone,value/count]).sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((sum,item)=>sum+item[1],0)||1;
  top.forEach(([bone,value],slot)=>{skinIndices[index*4+slot]=bone;skinWeights[index*4+slot]=value/total;});
 }
 const shoulderPatchSpecs=[];
 let shoulderWebVertexCount=0,shoulderWebTriangleCount=0;
 const spineBoneIndex=skeleton.bones.findIndex(bone=>/spine/i.test(bone.name));
 const createShoulderWeb=(side)=>{
  const sectionKey="upper-arm-"+side;
  const boundary=source.boundaryTopology?.boundaryLoopProximities?.find(item=>item.section===sectionKey&&item.nearestEndpoint==="start");
  const mapping=partBoneMap?.[side==="l"?"FMA37723":"FMA37722"];
  if(!boundary?.center||!Number.isInteger(mapping?.a))return;
  const torsoBoneIndex=Number.isInteger(mapping.startBridgeBone)&&mapping.startBridgeBone>=0?mapping.startBridgeBone:spineBoneIndex;
  if(!Number.isInteger(torsoBoneIndex)||torsoBoneIndex<0)return;
  const sideSign=side==="l"?1:-1;
  const centerTarget=new THREE.Vector3(...boundary.center);centerTarget.x+=sideSign*.008;centerTarget.y+=.016;centerTarget.z+=.060;
  const centerLocal=centerTarget.clone().sub(offset).divideScalar(scale);
  // A shallow axillary bridge follows the shoulder contour; a round, deep
  // patch reads as a ball sitting on top of the shoulder in the skin view.
  const radii=new THREE.Vector3(.065,.070,.012).divideScalar(scale);
  const patch=new THREE.SphereGeometry(1,24,16).toNonIndexed(),pp=patch.getAttribute("position"),pu=patch.getAttribute("uv");
  const patchPositions=[],patchNormals=[],patchUvs=[],patchSkinIndices=[],patchSkinWeights=[];
  for(let vertex=0;vertex<pp.count;vertex++){
   const unit=new THREE.Vector3(pp.getX(vertex),pp.getY(vertex),pp.getZ(vertex));
   const point=centerLocal.clone().add(new THREE.Vector3(unit.x*radii.x,unit.y*radii.y,unit.z*radii.z));
   const normal=new THREE.Vector3(unit.x/radii.x,unit.y/radii.y,unit.z/radii.z).normalize();
   patchPositions.push(point.x,point.y,point.z);patchUvs.push(pu.getX(vertex),pu.getY(vertex));
   patchNormals.push(normal.x,normal.y,normal.z);
   const shoulderWeight=THREE.MathUtils.clamp(.48+(unit.x*sideSign)*.22,.24,.76),torsoWeight=1-shoulderWeight;
   patchSkinIndices.push(torsoBoneIndex,mapping.a,0,0);patchSkinWeights.push(torsoWeight,shoulderWeight,0,0);
  }
  const patchGeometry=new THREE.BufferGeometry();
  patchGeometry.setAttribute("position",new THREE.Float32BufferAttribute(patchPositions,3));
  patchGeometry.setAttribute("normal",new THREE.Float32BufferAttribute(patchNormals,3));
  patchGeometry.setAttribute("uv",new THREE.Float32BufferAttribute(patchUvs,2));
  patchGeometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(patchSkinIndices,4));
  patchGeometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(patchSkinWeights,4));
  patchGeometry.computeBoundingBox();patchGeometry.computeBoundingSphere();
  const triangleCount=pp.count/3;
  shoulderPatchSpecs.push({side,geometry:patchGeometry,vertexCount:pp.count,triangleCount,bones:[torsoBoneIndex,mapping.a]});
  shoulderWebVertexCount+=pp.count;shoulderWebTriangleCount+=triangleCount;patch.dispose();
 };
 createShoulderWeb("l");createShoulderWeb("r");
 const vertexCount=baseVertexCount;
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
 geometry.setIndex(indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const textures=createSkinTextures(THREE);
 const material=new THREE.MeshPhysicalMaterial({color:0xffffff,map:textures.map,roughness:.68,roughnessMap:textures.roughnessMap,bumpMap:textures.bumpMap,bumpScale:.00028,metalness:0,clearcoat:.055,clearcoatRoughness:.86,sheen:.12,sheenColor:new THREE.Color(0xd59a83),side:THREE.DoubleSide});
 const bodySection=new THREE.Group();bodySection.name="Male skin section · body";bodySection.userData={skinSection:"body",continuousUnifiedSurface:true,independentlyReplaceable:true};
 const body=new THREE.SkinnedMesh(geometry,material);
 body.name="Male continuous skin shell · unified welded surface";body.castShadow=false;body.receiveShadow=false;body.frustumCulled=false;body.visible=false;
 body.userData={skinLayer:true,skinSection:"body",continuousUnifiedSurface:true};bodySection.add(body);group.add(bodySection);
 const shoulderWebGroup=new THREE.Group();shoulderWebGroup.name="Male skin section · shoulder transitions";shoulderWebGroup.visible=false;shoulderWebGroup.userData={skinSection:"shoulder-web",skinLayer:true};
 const shoulderPatchMaterial=material;
 for(const spec of shoulderPatchSpecs){
  const patchMesh=new THREE.SkinnedMesh(spec.geometry,shoulderPatchMaterial);
  patchMesh.name="Male shoulder skin transition · "+spec.side;patchMesh.castShadow=false;patchMesh.receiveShadow=false;patchMesh.frustumCulled=false;
  patchMesh.userData={skinLayer:true,skinSection:"shoulder-web",shoulderTransition:true};shoulderWebGroup.add(patchMesh);
 }
 group.add(shoulderWebGroup);
 root.updateMatrixWorld(true);body.bind(skeleton);for(const patchMesh of shoulderWebGroup.children)patchMesh.bind(skeleton);
 const neutral=source.sections["neutral-pelvis-base"];
 if(neutral)neutral.traverse(object=>{if(object.isSkinnedMesh){object.material=material.clone();object.castShadow=true;object.receiveShadow=true;}});
 const sections={body:bodySection,"shoulder-web":shoulderWebGroup,...Object.fromEntries([...keep].filter(key=>source.sections[key]).map(key=>[key,source.sections[key]]))};
 const sectionCounts={body:{meshCount:1,visibleTriangles:indices.length/3},"shoulder-web":{meshCount:shoulderPatchSpecs.length,visibleTriangles:shoulderWebTriangleCount}};
 const sectionBoneUsage={body:[],"shoulder-web":[...new Set(shoulderPatchSpecs.flatMap(spec=>spec.bones.map(index=>skeleton.bones[index]?.name||"UNKNOWN")))].sort()};
 const used=new Set();
 for(let vertex=0;vertex<skinIndices.length/4;vertex++)for(let slot=0;slot<4;slot++)if(skinWeights[vertex*4+slot]>.00001)used.add(skeleton.bones[skinIndices[vertex*4+slot]]?.name||"UNKNOWN");
 sectionBoneUsage.body=[...used].sort();
 for(const key of keep){
  const section=source.sections[key];if(!section)continue;
  const meshes=[];section.traverse(object=>{if(object.isSkinnedMesh)meshes.push(object);});
  sectionCounts[key]={meshCount:meshes.length,visibleTriangles:meshes.reduce((sum,mesh)=>sum+(mesh.geometry.index?.count||mesh.geometry.getAttribute("position")?.count||0)/3,0)};
  sectionBoneUsage[key]=source.sectionBoneUsage?.[key]||[];
 }
 const weldedVertices=Math.max(0,sourceTriangleCount*3-baseVertexCount);
 const boundaryTopology={...(source.boundaryTopology||{}),continuousUnifiedSurface:true,bodySkinnedMeshes:1,independentJointShells:0,independentJointCaps:0,weldedVertices,bodyVertexCount:vertexCount,bodyTriangles:indices.length/3,normalFallbackVertices,legacyJointBridgeSleeves:source.boundaryTopology?.sleeveExtensionCount||0,axillaryWebCount:shoulderPatchSpecs.length,shoulderTransitionCount:shoulderPatchSpecs.length,shoulderWebVertices:shoulderWebVertexCount,shoulderWebTriangles:shoulderWebTriangleCount};
 const retainedMeshes=Object.values(sectionCounts).reduce((sum,item)=>sum+item.meshCount,0);
 const retainedVertices=vertexCount+Object.entries(sections).filter(([key])=>key!=="body").reduce((sum,[,section])=>{let count=0;section.traverse(object=>{if(object.isSkinnedMesh)count+=object.geometry.getAttribute("position")?.count||0;});return sum+count;},0);
 const retainedTriangles=indices.length/3+Object.entries(sections).filter(([key])=>key!=="body").reduce((sum,[,section])=>{let count=0;section.traverse(object=>{if(object.isSkinnedMesh)count+=(object.geometry.index?.count||object.geometry.getAttribute("position")?.count||0)/3;});return sum+count;},0);
 return{sections,sectionCounts,sectionBoneUsage,boundaryTopology,meshCount:retainedMeshes,count:retainedMeshes,skinnedVertices:retainedVertices,visibleTriangles:retainedTriangles,receivesShadow:false,bodySourceVertices:sourceVertexCount};
}
export async function buildMaleSkin(args){
 const source=await buildSegmentedSource(args);
 const merged=mergeBodySections(args.THREE,source,args.root,args.skeleton,args.targetBounds,args.partBoneMap);
 Object.assign(source,merged);
 source.group.userData={...(source.group.userData||{}),continuousUnifiedSurface:true,animationFirst:true};
 return source;
}
