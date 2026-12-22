import { CSG } from "./vendor/three-csg.js";

function validateClosedSingleSurface(geometry,tolerance=1e-5){
 const position=geometry.getAttribute("position");
 if(!position||position.count<12||position.count%3!==0)return{valid:false,reason:"The union did not produce a usable triangle surface."};
 const triangleCount=position.count/3,parent=new Int32Array(triangleCount);
 for(let i=0;i<triangleCount;i++)parent[i]=i;
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
 const edgeMap=new Map(),vertexOwners=new Map();
 const keyFor=i=>[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v/tolerance)).join(",");
 let degenerateTriangles=0;
 for(let triangle=0;triangle<triangleCount;triangle++){
  const i=triangle*3,keys=[keyFor(i),keyFor(i+1),keyFor(i+2)];
  if(new Set(keys).size!==3)degenerateTriangles++;
  // CSG triangulation can leave T-junctions along coplanar faces. Use
  // shared geometric vertices for component connectivity, then separately
  // require every geometric edge to have exactly two incident faces.
  for(const key of keys){
   const owner=vertexOwners.get(key);
   if(owner===undefined)vertexOwners.set(key,triangle);
   else join(triangle,owner);
  }
  for(const [a,b] of [[keys[0],keys[1]],[keys[1],keys[2]],[keys[2],keys[0]]]){
   const edge=a<b?a+"|"+b:b+"|"+a,previous=edgeMap.get(edge);
   if(previous)previous.count++;
   else edgeMap.set(edge,{count:1});
  }
 }
 const components=new Set();
 for(let i=0;i<triangleCount;i++)components.add(find(i));
 const openEdges=[...edgeMap.values()].filter(edge=>edge.count!==2).length;
 if(degenerateTriangles)return{valid:false,reason:"The union contains "+degenerateTriangles+" degenerate triangles and cannot be saved as a solid.",components:components.size,openEdges};
 if(components.size!==1)return{valid:false,reason:"The result still contains "+components.size+" disconnected surfaces. Move the pieces so they overlap, then weld again.",components:components.size,openEdges};
 if(openEdges)return{valid:false,reason:"The result has "+openEdges+" open or non-manifold edges and cannot be saved as a solid.",components:components.size,openEdges};
 return{valid:true,components:1,openEdges:0,triangles:triangleCount};
}

export function weldAssemblyMeshes(THREE,group){
 if(!group||!group.isGroup)return{valid:false,reason:"Select an assembly first."};
 group.updateWorldMatrix(true,true);
 const inverseGroup=new THREE.Matrix4().copy(group.matrixWorld).invert();
 const meshes=[];
 group.traverse(object=>{if(object.isMesh&&object.visible&&object.geometry)meshes.push(object);});
 if(meshes.length<2)return{valid:false,reason:"Add at least two visible pieces before welding."};
 let triangleCount=0;
 const geometries=[];
 for(const mesh of meshes){
  const source=mesh.geometry,positions=source.getAttribute("position");
  if(!positions||positions.count<3)return{valid:false,reason:"A selected piece has no usable surface geometry."};
  triangleCount+=source.index?source.index.count/3:positions.count/3;
  if(triangleCount>20000)return{valid:false,reason:"This assembly is too detailed for a safe on-device weld (20,000-triangle limit). Reduce the number of pieces or simplify their geometry first."};
  const relative=new THREE.Matrix4().multiplyMatrices(inverseGroup,mesh.matrixWorld),geometry=source.clone();
  geometry.applyMatrix4(relative);
  if(!geometry.getAttribute("normal"))geometry.computeVertexNormals();
  geometries.push(geometry);
 }
 let result;
 try{result=CSG.BufferGeometry(CSG.union(geometries));}
 catch(error){return{valid:false,reason:"The offline Boolean union failed: "+(error?.message||String(error))};}
 if(!result||!result.getAttribute("position"))return{valid:false,reason:"The Boolean operation returned an empty surface."};
 result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();
 const validation=validateClosedSingleSurface(result);
 if(!validation.valid)return{...validation,valid:false};
 return{valid:true,geometry:result,triangleCount:validation.triangles,componentCount:validation.components,sourceCount:meshes.length,material:meshes[0].material};
}
