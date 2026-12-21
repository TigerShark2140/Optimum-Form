import { CSG } from "./vendor/three-csg.js";

function validateClosedSingleSurface(geometry, tolerance=1e-5){
 const position=geometry.getAttribute("position");
 if(!position||position.count<12||position.count%3!==0)return{valid:false,reason:"The union did not produce a usable triangle surface."};
 const parent=new Int32Array(position.count);
 for(let i=0;i<parent.length;i++)parent[i]=i;
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
 const vertexMap=new Map(),edgeCounts=new Map();
 const keyFor=i=>[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v/tolerance)).join(",");
 for(let i=0;i<position.count;i++){
  const key=keyFor(i),previous=vertexMap.get(key);
  if(previous===undefined)vertexMap.set(key,i);else join(i,previous);
 }
 for(let i=0;i<position.count;i+=3){
  join(i,i+1);join(i+1,i+2);
  for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){
   const ka=keyFor(a),kb=keyFor(b),edge=ka<kb?ka+"|"+kb:kb+"|"+ka;
   edgeCounts.set(edge,(edgeCounts.get(edge)||0)+1);
  }
 }
 const components=new Set();
 for(let i=0;i<position.count;i++)components.add(find(i));
 const openEdges=[...edgeCounts.values()].filter(count=>count!==2).length;
 if(components.size!==1)return{valid:false,reason:"The result still contains "+components.size+" disconnected surfaces. Move the pieces so they overlap, then weld again.",components:components.size,openEdges};
 if(openEdges)return{valid:false,reason:"The result has "+openEdges+" open or non-manifold edges and cannot be saved as a solid.",components:components.size,openEdges};
 return{valid:true,components:1,openEdges:0,triangles:position.count/3};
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
  const source=mesh.geometry;
  const positions=source.getAttribute("position");
  if(!positions||positions.count<3)return{valid:false,reason:"A selected piece has no usable surface geometry."};
  const triangles=source.index?source.index.count/3:positions.count/3;
  triangleCount+=triangles;
  if(triangleCount>60000)return{valid:false,reason:"This assembly is too detailed for a safe on-device weld. Reduce the number of pieces or simplify their geometry first."};
  const relative=new THREE.Matrix4().multiplyMatrices(inverseGroup,mesh.matrixWorld);
  const geometry=source.clone();
  geometry.applyMatrix4(relative);
  if(!geometry.getAttribute("normal"))geometry.computeVertexNormals();
  geometries.push(geometry);
 }
 let result;
 try{result=CSG.union(geometries);}
 catch(error){return{valid:false,reason:"The offline Boolean union failed: "+(error?.message||String(error))};}
 if(!result||!result.getAttribute("position"))return{valid:false,reason:"The Boolean operation returned an empty surface."};
 result.computeVertexNormals();
 result.computeBoundingBox();result.computeBoundingSphere();
 const validation=validateClosedSingleSurface(result);
 if(!validation.valid)return{...validation,valid:false};
 return{valid:true,geometry:result,triangleCount:validation.triangles,componentCount:validation.components,sourceCount:meshes.length,material:meshes[0].material};
}
