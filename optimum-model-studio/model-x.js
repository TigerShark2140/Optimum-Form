import * as THREE from "three";
import { GLTFLoader } from "../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "../assets/vendor/three/examples/jsm/controls/OrbitControls.js";

const host=document.getElementById("view"), status=document.getElementById("status");
const SOURCE="https://raw.githubusercontent.com/TigerShark2140/Optimum-Form/main/optimum-3d-editor/src/male_figure_study__base_mesh.glb";
let renderer,scene,camera,controls,root,wire=false,initialCamera;
function setStatus(s,ok=false){status.textContent=s;status.style.color=ok?"#a8e6c1":"#f4c979";status.style.borderColor=ok?"#32694a":"#715526";}
function init(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x0b1420);
 camera=new THREE.PerspectiveCamera(34,1,.01,100);
 renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 host.replaceChildren(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xe8f1ff,0x253247,2));
 const key=new THREE.DirectionalLight(0xffffff,2.1);key.position.set(3,4,5);scene.add(key);
 const fill=new THREE.DirectionalLight(0xffd0b7,.65);fill.position.set(-4,2,-3);scene.add(fill);
 controls=new OrbitControls(camera,renderer.domElement);
 controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=true;
 controls.screenSpacePanning=true;controls.zoomToCursor=true;
 controls.rotateSpeed=.85;controls.panSpeed=1.15;controls.zoomSpeed=1;
 controls.touches.ONE=THREE.TOUCH.ROTATE;controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 let tapStart=null;
 renderer.domElement.addEventListener("pointerdown",e=>{tapStart={x:e.clientX,y:e.clientY,time:performance.now(),id:e.pointerId};});
 renderer.domElement.addEventListener("pointerup",e=>{
  if(!tapStart||tapStart.id!==e.pointerId)return;
  const moved=Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y),elapsed=performance.now()-tapStart.time;tapStart=null;
  if(moved>9||elapsed>650||!root)return;
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.x=((e.clientX-rect.left)/rect.width)*2-1;
  pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObject(root,true);
  if(hits.length){controls.target.copy(hits[0].point);controls.update();setStatus("FOCUS POINT SET",true);}
 });
 const resize=()=>{const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
 new ResizeObserver(resize).observe(host);resize();
 const tick=()=>{requestAnimationFrame(tick);controls.update();renderer.render(scene,camera);};tick();
}
function setView(v){
 if(!root)return;const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 const d=Math.max(size.x,size.y,size.z)*2.35;
 const positions={front:[0,size.y*.035,d],side:[d*.95,size.y*.035,0],back:[0,size.y*.035,-d]};
 camera.position.set(...positions[v]);camera.near=Math.max(.001,d/100);camera.far=d*20;camera.updateProjectionMatrix();controls.target.copy(center);controls.update();initialCamera={position:camera.position.clone(),target:center.clone()};
 document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===v));
}
async function load(){
 init();setStatus("LOADING SOURCE");
 try{
  const loader=new GLTFLoader();
  const gltf=await loader.loadAsync(SOURCE);
  root=gltf.scene;scene.add(root);
  root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3());
  root.position.sub(center);root.updateMatrixWorld(true);
  let meshes=0,vertices=0,skins=0;
  root.traverse(o=>{if(!o.isMesh)return;meshes++;vertices+=o.geometry?.attributes?.position?.count||0;if(o.isSkinnedMesh)skins++;o.material=new THREE.MeshStandardMaterial({color:0xd8b39d,roughness:.8,metalness:0,side:THREE.DoubleSide});});
  const animations=gltf.animations?.length||0;
  document.getElementById("meshCount").textContent=meshes;
  document.getElementById("vertexCount").textContent=vertices.toLocaleString();
  document.getElementById("skinCount").textContent=skins;
  document.getElementById("animationCount").textContent=animations;
  document.getElementById("details").textContent="Loaded source geometry. Bounding dimensions: "+box.getSize(new THREE.Vector3()).toArray().map(n=>n.toFixed(3)).join(" × ")+" scene units. Mesh names: "+(()=>{const a=[];root.traverse(o=>{if(o.isMesh)a.push(o.name||"(unnamed)");});return a.join(", ");})();
  setView("front");setStatus("SOURCE LOADED",true);
 }catch(e){console.error(e);setStatus("LOAD FAILED");document.getElementById("details").textContent="Could not load the source mesh: "+(e?.message||"network or format error");}
}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
document.getElementById("wire").addEventListener("click",()=>{wire=!wire;document.getElementById("wire").classList.toggle("active",wire);if(root)root.traverse(o=>{if(o.isMesh){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.wireframe=wire);}});});
document.getElementById("reset").addEventListener("click",()=>setView("front"));
let armProbe=null,armProbeOn=false;
function toggleArmProbe(){
 armProbeOn=!armProbeOn;
 if(armProbe){scene.remove(armProbe);armProbe.geometry.dispose();armProbe.material.dispose();armProbe=null;}
 let triangleCount=0;
 if(armProbeOn&&root){
  root.traverse(o=>{
   if(!o.isMesh||o.name!=="body_lambert2_0")return;
   const src=o.geometry,pos=src.attributes.position,idx=src.index;
   const out=[];
   const total=idx?idx.count:pos.count;
   for(let i=0;i+2<total;i+=3){
    const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2;
    const ax=pos.getX(ia),ay=pos.getY(ia),az=pos.getZ(ia),bx=pos.getX(ib),by=pos.getY(ib),bz=pos.getZ(ib),cx=pos.getX(ic),cy=pos.getY(ic),cz=pos.getZ(ic);
    const x=(ax+bx+cx)/3,y=(ay+by+cy)/3;
    if(Math.abs(x)>=45&&Math.abs(x)<=72&&y>=115&&y<=155){out.push(ax,ay,az,bx,by,bz,cx,cy,cz);triangleCount++;}
   }
   if(out.length){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));g.computeVertexNormals();armProbe=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x35b7ff,transparent:true,opacity:.88,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));armProbe.renderOrder=5;o.add(armProbe);}
  });
 }
 const btn=document.getElementById("armProbe");btn.classList.toggle("active",armProbeOn);btn.textContent=armProbeOn?"Hide arm probe":"Show arm region probe";
 document.getElementById("probeDetails").textContent=armProbeOn?("Highlighted "+triangleCount.toLocaleString()+" surface triangles in the measured side-arm band (|X| 45–72, Y 115–155; hand-end boundary tightened). This is a non-destructive visual check only; no mesh has been cut or moved."):"Probe hidden. Source mesh remains unchanged.";
}

document.getElementById("armProbe").addEventListener("click",toggleArmProbe);
let forearmProbe=null,forearmProbeOn=false;
function toggleForearmProbe(){
 forearmProbeOn=!forearmProbeOn;
 if(forearmProbe){scene.remove(forearmProbe);forearmProbe.geometry.dispose();forearmProbe.material.dispose();forearmProbe=null;}
 let triangleCount=0;
 if(forearmProbeOn&&root){
  root.traverse(o=>{
   if(!o.isMesh||o.name!=="body_lambert2_0")return;
   const src=o.geometry,pos=src.attributes.position,idx=src.index,out=[];
   const total=idx?idx.count:pos.count;
   for(let i=0;i+2<total;i+=3){
    const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2;
    const ax=pos.getX(ia),ay=pos.getY(ia),az=pos.getZ(ia),bx=pos.getX(ib),by=pos.getY(ib),bz=pos.getZ(ib),cx=pos.getX(ic),cy=pos.getY(ic),cz=pos.getZ(ic);
    const x=(ax+bx+cx)/3,y=(ay+by+cy)/3;
    if(Math.abs(x)>=45&&Math.abs(x)<=72&&y>=115&&y<=155){out.push(ax,ay,az,bx,by,bz,cx,cy,cz);triangleCount++;}
   }
   if(out.length){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(out,3));g.computeVertexNormals();forearmProbe=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));forearmProbe.renderOrder=6;o.add(forearmProbe);}
  });
 }
 const btn=document.getElementById("forearmProbe");btn.classList.toggle("active",forearmProbeOn);btn.textContent=forearmProbeOn?"Hide forearm candidate":"Show forearm candidate";
 const info=document.getElementById("probeDetails");
 info.textContent=forearmProbeOn?("Candidate forearm band highlighted in amber: |X| 45–72, Y 115–155. This is a visual boundary check only; no geometry has been separated or changed."):"Forearm candidate hidden. Source mesh remains unchanged.";
}
document.getElementById("forearmProbe").addEventListener("click",toggleForearmProbe);
load();
let separationPreviewOn=false, separationMeshes=[], capMeshes=[], roundedCapMeshes=[], boundaryCenterMarkers=[], originalBodyGeometry=null, previewBody=null, capsPreviewOn=false, roundedCapsPreviewOn=false, boundaryCentersOn=false;
function clearSeparationPreview(){
 for(const m of boundaryCenterMarkers){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}boundaryCenterMarkers=[];boundaryCentersOn=false;const centerButton=document.getElementById("boundaryCenters");if(centerButton){centerButton.classList.remove("active");centerButton.textContent="Preview cut-loop centres";}
 for(const m of capMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}capMeshes=[];capsPreviewOn=false;
 const capButton=document.getElementById("capsPreview");if(capButton){capButton.classList.remove("active");capButton.textContent="Preview temporary flat caps";}
 for(const m of roundedCapMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}roundedCapMeshes=[];roundedCapsPreviewOn=false;const roundedButton=document.getElementById("roundedCapsPreview");if(roundedButton){roundedButton.classList.remove("active");roundedButton.textContent="Preview rounded joint caps";}
 if(previewBody&&originalBodyGeometry){previewBody.geometry.dispose();previewBody.geometry=originalBodyGeometry;}
 for(const m of separationMeshes){m.parent?.remove(m);m.geometry.dispose();m.material.dispose();}
 separationMeshes=[];previewBody=null;originalBodyGeometry=null;separationPreviewOn=false;
 const b=document.getElementById("separationPreview");
 if(b){b.classList.remove("active");b.textContent="Preview forearm separation";}
}
function splitPolygonAt(poly,axis,bound,greater){
 const inside=[],outside=[];
 if(!poly.length)return [inside,outside];
 const isIn=v=>greater?v[axis]>=bound:v[axis]<=bound;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],ai=isIn(a),bi=isIn(b);
  if(ai)inside.push(a);
  if(ai!==bi){
   const t=(bound-a[axis])/(b[axis]-a[axis]),v=a.map((n,k)=>n+(b[k]-n)*t);v[axis]=bound;
   const nl=Math.hypot(v[3],v[4],v[5])||1;v[3]/=nl;v[4]/=nl;v[5]/=nl;
   inside.push(v);outside.push(v);
  }
  if(!ai)outside.push(b);
 }
 return [inside.length>=3?inside:[],outside.length>=3?outside:[]];
}
function splitTriangleByBox(tri,planes){
 let pending=[tri],cut=[];
 for(const [axis,bound,greater] of planes){
  const next=[];
  for(const poly of pending){
   const [inside,outside]=splitPolygonAt(poly,axis,bound,greater);
   if(outside.length)cut.push(outside);
   if(inside.length)next.push(inside);
  }
  pending=next;if(!pending.length)break;
 }
 return {inside:pending,outside:cut};
}
function geometryFromPolygons(polygons){
 const positions=[],normals=[],indices=[],lookup=new Map();
 const add=v=>{
  const key=v.slice(0,3).map(n=>n.toFixed(5)).join(",");
  if(lookup.has(key))return lookup.get(key);
  const id=positions.length/3;lookup.set(key,id);positions.push(v[0],v[1],v[2]);normals.push(v[3],v[4],v[5]);return id;
 };
 for(const poly of polygons){if(poly.length<3)continue;const a=add(poly[0]);for(let i=1;i<poly.length-1;i++)indices.push(a,add(poly[i]),add(poly[i+1]));}
 const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));g.setIndex(indices);return g;
}
function boundaryWireFromGeometry(g){
 const idx=g.index,edgeCounts=new Map(),edgeVerts=new Map();
 if(!idx)return null;
 for(let i=0;i+2<idx.count;i+=3){
  const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
  for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],key=a<b?a+","+b:b+","+a;
   edgeCounts.set(key,(edgeCounts.get(key)||0)+1);edgeVerts.set(key,[a,b]);
  }
 }
 const points=[];
 for(const [key,count] of edgeCounts){
  if(count!==1)continue;
  const [a,b]=edgeVerts.get(key),p=g.attributes.position;
  points.push(p.getX(a),p.getY(a),p.getZ(a),p.getX(b),p.getY(b),p.getZ(b));
 }
 if(!points.length)return null;
 const adjacency=new Map(),edgePairs=[];
 for(const [key,count] of edgeCounts){
  if(count!==1)continue;
  const [a,b]=edgeVerts.get(key);edgePairs.push([a,b]);
  if(!adjacency.has(a))adjacency.set(a,new Set());if(!adjacency.has(b))adjacency.set(b,new Set());
  adjacency.get(a).add(b);adjacency.get(b).add(a);
 }
 const visited=new Set(),components=[];
 for(const start of adjacency.keys()){
  if(visited.has(start))continue;
  const stack=[start],vertices=[];visited.add(start);
  while(stack.length){const v=stack.pop();vertices.push(v);for(const n of adjacency.get(v)||[]){if(!visited.has(n)){visited.add(n);stack.push(n);}}}
  const degrees=vertices.map(v=>(adjacency.get(v)||new Set()).size);
  const vertexSet=new Set(vertices),edges=edgePairs.filter(([a,b])=>vertexSet.has(a)&&vertexSet.has(b)).length;
  components.push({vertices:vertices.length,edges,closed:degrees.every(d=>d===2),endpoints:degrees.filter(d=>d===1).length,branches:degrees.filter(d=>d>2).length});
 }
 const wire=new THREE.BufferGeometry();wire.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
 return {geometry:wire,edgeCount:points.length/6,components};
}
function buildTemporaryBoundaryCaps(sourceGeometry){
 const idx=sourceGeometry.index,pos=sourceGeometry.attributes.position;
 if(!idx||!pos)throw new Error("A forearm surface is missing indexed boundary data.");
 const counts=new Map(),pairs=new Map();
 for(let i=0;i+2<idx.count;i+=3){
  const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
  for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],key=a<b?a+","+b:b+","+a;
   counts.set(key,(counts.get(key)||0)+1);pairs.set(key,[a,b]);
  }
 }
 const adjacency=new Map();
 for(const [key,count] of counts){
  if(count!==1)continue;
  const [a,b]=pairs.get(key);
  if(!adjacency.has(a))adjacency.set(a,[]);if(!adjacency.has(b))adjacency.set(b,[]);
  adjacency.get(a).push(b);adjacency.get(b).push(a);
 }
 const seen=new Set(),triPositions=[];let loops=0;
 for(const start of adjacency.keys()){
  if(seen.has(start))continue;
  const loop=[start];seen.add(start);let previous=-1,current=start,guard=0;
  while(guard++<=adjacency.size+1){
   const neighbors=adjacency.get(current)||[];
   if(neighbors.length!==2)throw new Error("A cut boundary is not a clean closed loop; cap preview stopped safely.");
   const next=neighbors[0]===previous?neighbors[1]:neighbors[0];
   if(next===start)break;
   if(seen.has(next))throw new Error("A cut boundary loop intersects itself; cap preview stopped safely.");
   loop.push(next);seen.add(next);previous=current;current=next;
  }
  if(loop.length<3||!(adjacency.get(current)||[]).includes(start))throw new Error("A cut boundary loop could not be closed safely.");
  const center=new THREE.Vector3();
  for(const id of loop)center.add(new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)));
  center.multiplyScalar(1/loop.length);
  for(let i=0;i<loop.length;i++){
   const a=loop[i],b=loop[(i+1)%loop.length];
   triPositions.push(center.x,center.y,center.z,pos.getX(a),pos.getY(a),pos.getZ(a),pos.getX(b),pos.getY(b),pos.getZ(b));
  }
  loops++;
 }
 if(!loops)throw new Error("No closed cut-boundary loops were found for capping.");
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(triPositions,3));geometry.computeVertexNormals();
 return {geometry,loops};
}

function buildTemporaryRoundedCaps(sourceGeometry){
 const idx=sourceGeometry.index,pos=sourceGeometry.attributes.position;
 if(!idx||!pos)throw new Error("A forearm surface is missing indexed boundary data.");
 const counts=new Map(),pairs=new Map();
 for(let i=0;i+2<idx.count;i+=3){
  const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
  for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],key=a<b?a+","+b:b+","+a;counts.set(key,(counts.get(key)||0)+1);pairs.set(key,[a,b]);}
 }
 const adjacency=new Map();
 for(const [key,count] of counts){if(count!==1)continue;const [a,b]=pairs.get(key);if(!adjacency.has(a))adjacency.set(a,[]);if(!adjacency.has(b))adjacency.set(b,[]);adjacency.get(a).push(b);adjacency.get(b).push(a);}
 const patchCenter=new THREE.Vector3();for(let i=0;i<pos.count;i++)patchCenter.add(new THREE.Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)));patchCenter.multiplyScalar(1/Math.max(1,pos.count));
 const seen=new Set(),vertices=[],indices=[];let loops=0;
 for(const start of adjacency.keys()){
  if(seen.has(start))continue;
  const loop=[start];seen.add(start);let previous=-1,current=start,guard=0;
  while(guard++<=adjacency.size+1){const neighbors=adjacency.get(current)||[];if(neighbors.length!==2)throw new Error("A cut boundary is not a clean closed loop; rounded preview stopped safely.");const next=neighbors[0]===previous?neighbors[1]:neighbors[0];if(next===start)break;if(seen.has(next))throw new Error("A cut boundary loop intersects itself; rounded preview stopped safely.");loop.push(next);seen.add(next);previous=current;current=next;}
  if(loop.length<6||!(adjacency.get(current)||[]).includes(start))throw new Error("A rounded cap boundary could not be closed safely.");
  const center=new THREE.Vector3();for(const id of loop)center.add(new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)));center.multiplyScalar(1/loop.length);
  const axis=center.clone().sub(patchCenter);if(axis.lengthSq()<1e-10)throw new Error("Could not determine the outward direction for a rounded cap.");axis.normalize();
  let radius=0;for(const id of loop)radius+=new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)).distanceTo(center);radius/=loop.length;
  const height=radius*.16,ringIds=[];
  const addVertex=v=>{const id=vertices.length/3;vertices.push(v.x,v.y,v.z);return id;};
  const boundary=loop.map(id=>new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)));
  ringIds.push(boundary.map(addVertex));
  for(const r of [.72,.43,.18]){
   const lift=height*(1-r*r),ring=boundary.map(p=>addVertex(center.clone().add(p.clone().sub(center).multiplyScalar(r)).add(axis.clone().multiplyScalar(lift))));ringIds.push(ring);
  }
  for(let ring=0;ring<ringIds.length-1;ring++)for(let i=0;i<loop.length;i++){
   const n=(i+1)%loop.length,a=ringIds[ring][i],b=ringIds[ring][n],c=ringIds[ring+1][n],d=ringIds[ring+1][i];indices.push(a,b,d,b,c,d);
  }
  const tip=addVertex(center.clone().add(axis.clone().multiplyScalar(height)));
  const last=ringIds[ringIds.length-1];for(let i=0;i<loop.length;i++)indices.push(last[i],last[(i+1)%loop.length],tip);
  loops++;
 }
 if(!loops)throw new Error("No closed cut-boundary loops were found for rounded caps.");
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 return {geometry,loops};
}
function inspectCutBoundary(index,position,selectedIds){
 const edges=new Map();
 const pointKey=id=>[position.getX(id),position.getY(id),position.getZ(id)].map(n=>n.toFixed(5)).join(",");
 const edgeKey=(a,b)=>a<b?a+"|"+b:b+"|"+a;
 for(let t=0;t+2<index.count;t+=3){
  const triId=t/3,isSelected=selectedIds.has(triId);
  const ids=[index.getX(t),index.getX(t+1),index.getX(t+2)];
  for(let k=0;k<3;k++){
   const a=pointKey(ids[k]),b=pointKey(ids[(k+1)%3]),key=edgeKey(a,b);
   let e=edges.get(key);
   if(!e){const pa=a.split(",").map(Number),pb=b.split(",").map(Number);e={a,b,mid:[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2,(pa[2]+pb[2])/2],patch:0,body:0};edges.set(key,e);}
   if(isSelected)e.patch++;else e.body++;
  }
 }
 const patchBoundary=[],bodyBoundary=[],matched=[],nonManifold=[],unmatchedBodyLocal=[];
 for(const e of edges.values()){
  if(e.patch===1)patchBoundary.push(e);
  if(e.body===1)bodyBoundary.push(e);
  if(e.patch===1&&e.body===1)matched.push(e);
  if(e.body===1&&e.patch===0&&e.mid[1]>=105&&e.mid[1]<=165&&Math.abs(e.mid[0])>=35&&Math.abs(e.mid[0])<=85)unmatchedBodyLocal.push(e);
  if(e.patch>0&&e.body>0&&(e.patch+e.body)>2)nonManifold.push(e);
 }
 const adjacency=new Map();
 for(const e of matched){
  if(!adjacency.has(e.a))adjacency.set(e.a,new Set());
  if(!adjacency.has(e.b))adjacency.set(e.b,new Set());
  adjacency.get(e.a).add(e.b);adjacency.get(e.b).add(e.a);
 }
 const visited=new Set(),components=[];
 for(const first of adjacency.keys()){
  if(visited.has(first))continue;
  const stack=[first],verts=[];visited.add(first);
  while(stack.length){
   const v=stack.pop();verts.push(v);
   for(const n of adjacency.get(v)||[])if(!visited.has(n)){visited.add(n);stack.push(n);}
  }
  const degrees=verts.map(v=>(adjacency.get(v)||new Set()).size);
  components.push({closed:degrees.length>0&&degrees.every(d=>d===2),endpoints:degrees.filter(d=>d===1).length,branches:degrees.filter(d=>d>2).length});
 }
 const closed=components.filter(c=>c.closed).length;
 const endpoints=components.reduce((n,c)=>n+c.endpoints,0);
 const branches=components.reduce((n,c)=>n+c.branches,0);
 return {patchEdges:patchBoundary.length,bodyEdges:bodyBoundary.length,matchedEdges:matched.length,unmatchedPatch:patchBoundary.length-matched.length,unmatchedBody:bodyBoundary.length-matched.length,unmatchedBodyNearForearm:unmatchedBodyLocal.length,unmatchedBodyOutsideForearm:bodyBoundary.length-matched.length-unmatchedBodyLocal.length,components:components.length,closed,open:components.length-closed,endpoints,branches,nonManifold:nonManifold.length};
}
function toggleSeparationPreview(){
 const report=document.getElementById("probeDetails");
 const button=document.getElementById("separationPreview");
 if(separationPreviewOn){
  clearSeparationPreview();
  report.textContent="Temporary separation preview hidden. The original source geometry has been restored unchanged.";
  setStatus("SOURCE GEOMETRY RESTORED",true);
  return;
 }
 if(!root){
  report.textContent="Inspection could not start: the source model has not finished loading. Wait until SOURCE LOADED appears, then try again.";
  setStatus("SOURCE NOT READY");
  return;
 }
 report.textContent="Building temporary independent forearm surfaces…";
 button.disabled=true;
 requestAnimationFrame(()=>{
  try{
   let found=false,selected=0,sourceTriangles=0;
   const reports=[];
   root.traverse(o=>{
    if(!o.isMesh||o.name!=="body_lambert2_0")return;
    found=true;
    const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,idx=o.geometry.index;
    if(!p||!n||!idx)throw new Error("The source body mesh is missing required position, normal, or index data.");
    const left=[],right=[],body=[],leftIds=[],rightIds=[];
    for(let i=0;i+2<idx.count;i+=3){
     const triangleId=sourceTriangles++;
     const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
     const tri=ids.map(id=>[p.getX(id),p.getY(id),p.getZ(id),n.getX(id),n.getY(id),n.getZ(id)]);
     const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3;
     const cy=(tri[0][1]+tri[1][1]+tri[2][1])/3;
     if(cy>=115&&cy<=155&&cx>=45&&cx<=72){right.push(tri);rightIds.push(triangleId);selected++;}
     else if(cy>=115&&cy<=155&&cx<=-45&&cx>=-72){left.push(tri);leftIds.push(triangleId);selected++;}
     else body.push(tri);
    }
    if(!left.length||!right.length)throw new Error("Both forearm candidates must be present before separation can be previewed.");
    const bodyGeometry=geometryFromPolygons(body);
    if(!bodyGeometry.attributes.position?.count)throw new Error("The complementary body surface could not be built.");
    previewBody=o;
    originalBodyGeometry=o.geometry;
    o.geometry=new THREE.BufferGeometry();
    const bodyMesh=new THREE.Mesh(bodyGeometry,new THREE.MeshStandardMaterial({color:0xd8b39d,roughness:.8,metalness:0,side:THREE.DoubleSide}));
    bodyMesh.name="Model X temporary complementary body surface";
    bodyMesh.renderOrder=5;
    o.add(bodyMesh);separationMeshes.push(bodyMesh);
    const addPatch=(polygons,label,sign,selectedIds)=>{
     const g=geometryFromPolygons(polygons);
     if(!g.attributes.position?.count)throw new Error("The "+label+" surface could not be built.");
     const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffb347,roughness:.78,metalness:0,side:THREE.DoubleSide}));
     mesh.name="Model X temporary "+label+" separation surface";
     mesh.position.x=sign*.22;mesh.renderOrder=7;o.add(mesh);separationMeshes.push(mesh);
     const boundary=boundaryWireFromGeometry(g);
     if(boundary){
      const line=new THREE.LineSegments(boundary.geometry,new THREE.LineBasicMaterial({color:0x38e6d0,depthTest:false,transparent:true,opacity:.98}));
      line.name="Model X "+label+" open cut boundary";
      line.position.copy(mesh.position);line.renderOrder=12;o.add(line);separationMeshes.push(line);
     }
     const check=inspectCutBoundary(idx,p,new Set(selectedIds));
     reports.push(label+": independent surface triangles "+polygons.length+"; candidate-side boundary edges "+check.patchEdges+"; body-side boundary edges "+check.bodyEdges+"; exactly matched cut edges "+check.matchedEdges+"; unmatched candidate edges "+check.unmatchedPatch+"; unmatched body edges "+check.unmatchedBody+" (near forearm "+check.unmatchedBodyNearForearm+"; outside forearm "+check.unmatchedBodyOutsideForearm+"); matched cut components "+check.components+" ("+check.closed+" closed loop(s), "+check.open+" open/branched chain(s)); endpoints "+check.endpoints+"; branch vertices "+check.branches+"; non-manifold shared edges "+check.nonManifold+".");
    };
    addPatch(left,"left forearm",-1,leftIds);
    addPatch(right,"right forearm",1,rightIds);
   });
   if(!found)throw new Error("The expected body_lambert2_0 mesh was not found.");
   if(!selected)throw new Error("No triangles matched the approved forearm band (|X| 45–72, Y 115–155).");
   separationPreviewOn=true;
   button.classList.add("active");button.textContent="Hide forearm separation";
   report.textContent="TEMPORARY FOREARM SEPARATION PREVIEW COMPLETE. "+selected.toLocaleString()+" forearm triangles are now displayed as two independent, reversible surface pieces; the complementary body surface is displayed separately. "+reports.join(" ")+" The teal lines mark the currently open cut boundaries. End caps have deliberately not been added yet; this preview checks the actual split surfaces first. The original geometry is retained in memory and is restored when the preview is hidden. Nothing is saved or exported.";
   setStatus("TEMPORARY SEPARATION PREVIEW",true);
  }catch(error){
   console.error(error);
   if(previewBody&&originalBodyGeometry){
    previewBody.geometry.dispose();previewBody.geometry=originalBodyGeometry;
    previewBody=null;originalBodyGeometry=null;
   }
   for(const m of separationMeshes){m.parent?.remove(m);m.geometry?.dispose();if(Array.isArray(m.material))m.material.forEach(x=>x.dispose());else m.material?.dispose();}
   separationMeshes=[];
   report.textContent="SEPARATION PREVIEW ERROR: "+(error?.message||"Unknown error")+". The original source geometry has been restored; nothing was saved.";
   setStatus("PREVIEW ERROR");
  }finally{button.disabled=false;}
 });
}
document.getElementById("separationPreview").addEventListener("click",toggleSeparationPreview);

function toggleCapsPreview(){
 const report=document.getElementById("probeDetails"),button=document.getElementById("capsPreview");
 if(!separationPreviewOn){report.textContent="First enable the temporary forearm separation preview. End caps are built only on those isolated temporary pieces.";setStatus("SEPARATION PREVIEW REQUIRED");return;}
 if(capsPreviewOn){for(const m of capMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}capMeshes=[];capsPreviewOn=false;button.classList.remove("active");button.textContent="Preview temporary end caps";report.textContent="Temporary end caps hidden. The two forearm surface pieces remain separated and reversible.";setStatus("OPEN CUT BOUNDARIES",true);return;}
 try{
  const patches=separationMeshes.filter(m=>m.isMesh&&m.name.includes("separation surface"));
  if(patches.length!==2)throw new Error("Both temporary forearm surfaces must be present.");
  let totalLoops=0;
  for(const patch of patches){
   const built=buildTemporaryBoundaryCaps(patch.geometry);totalLoops+=built.loops;
   const cap=new THREE.Mesh(built.geometry,new THREE.MeshStandardMaterial({color:0x42a5ff,roughness:.72,metalness:0,side:THREE.DoubleSide,transparent:true,opacity:.94,depthWrite:true}));
   cap.name="Model X temporary flat closure-cap preview";cap.position.copy(patch.position);cap.renderOrder=9;patch.parent.add(cap);capMeshes.push(cap);
  }
  capsPreviewOn=true;button.classList.add("active");button.textContent="Hide temporary end caps";
  report.textContent="TEMPORARY END-CAP PREVIEW COMPLETE. "+totalLoops+" closed boundary loops have been covered with temporary fan-triangulated closure surfaces (wrist and elbow ends on both forearms). These are deliberately flat prototype caps, not the final rounded joint caps. They are separate, reversible viewer-only geometry; hide them or hide the separation preview to restore the original source. Nothing is saved or exported.";
  setStatus("TEMPORARY CAP PREVIEW",true);
 }catch(error){
  for(const m of capMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}capMeshes=[];capsPreviewOn=false;
  report.textContent="CAP PREVIEW STOPPED SAFELY: "+(error?.message||"Unknown boundary issue")+". The separated surfaces and original source remain unchanged.";
  setStatus("CAP PREVIEW STOPPED");
 }
}
document.getElementById("capsPreview").addEventListener("click",toggleCapsPreview);
function toggleRoundedCapsPreview(){
 const report=document.getElementById("probeDetails"),button=document.getElementById("roundedCapsPreview");
 if(!separationPreviewOn){report.textContent="First enable the temporary forearm separation preview. Rounded caps are built only on those isolated temporary pieces.";setStatus("SEPARATION PREVIEW REQUIRED");return;}
 if(roundedCapsPreviewOn){for(const m of roundedCapMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}roundedCapMeshes=[];roundedCapsPreviewOn=false;button.classList.remove("active");button.textContent="Preview rounded joint caps";report.textContent="Rounded joint-cap preview hidden. The separated forearm surfaces remain unchanged.";setStatus("SEPARATED SURFACES",true);return;}
 try{
  const patches=separationMeshes.filter(m=>m.isMesh&&m.name.includes("separation surface"));if(patches.length!==2)throw new Error("Both temporary forearm surfaces must be present.");let totalLoops=0;
  for(const patch of patches){const built=buildTemporaryRoundedCaps(patch.geometry);totalLoops+=built.loops;const cap=new THREE.Mesh(built.geometry,new THREE.MeshStandardMaterial({color:0x63c7ff,roughness:.62,metalness:0,side:THREE.DoubleSide,transparent:true,opacity:.96,depthWrite:true}));cap.name="Model X temporary rounded joint-cap prototype";cap.position.copy(patch.position);cap.renderOrder=10;patch.parent.add(cap);roundedCapMeshes.push(cap);}
  roundedCapsPreviewOn=true;button.classList.add("active");button.textContent="Hide rounded joint caps";report.textContent="TEMPORARY ROUNDED-CAP PREVIEW COMPLETE. "+totalLoops+" shallow curved caps have been created across both forearms (wrist and elbow ends). These are separate viewer-only prototypes, extending outward from each cut boundary; they are not final joint geometry. Hide this preview or the separation preview to restore the original source. Nothing is saved or exported.";setStatus("ROUNDED CAP PROTOTYPE",true);
 }catch(error){for(const m of roundedCapMeshes){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}roundedCapMeshes=[];roundedCapsPreviewOn=false;report.textContent="ROUNDED-CAP PREVIEW STOPPED SAFELY: "+(error?.message||"Unknown boundary issue")+". The separated surfaces and original source remain unchanged.";setStatus("ROUNDED CAP PREVIEW STOPPED");}
}
document.getElementById("roundedCapsPreview").addEventListener("click",toggleRoundedCapsPreview);

function getBoundaryLoopCenters(sourceGeometry){
 const idx=sourceGeometry.index,pos=sourceGeometry.attributes.position;
 if(!idx||!pos)throw new Error("A forearm surface is missing indexed boundary data.");
 const counts=new Map(),pairs=new Map();
 for(let i=0;i+2<idx.count;i+=3){const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],key=a<b?a+","+b:b+","+a;counts.set(key,(counts.get(key)||0)+1);pairs.set(key,[a,b]);}}
 const adjacency=new Map();for(const [key,count] of counts){if(count!==1)continue;const [a,b]=pairs.get(key);if(!adjacency.has(a))adjacency.set(a,[]);if(!adjacency.has(b))adjacency.set(b,[]);adjacency.get(a).push(b);adjacency.get(b).push(a);}
 const seen=new Set(),centers=[];
 for(const start of adjacency.keys()){
  if(seen.has(start))continue;const loop=[start];seen.add(start);let previous=-1,current=start,guard=0;
  while(guard++<=adjacency.size+1){const neighbors=adjacency.get(current)||[];if(neighbors.length!==2)throw new Error("A cut boundary is not a clean closed loop; centre preview stopped safely.");const next=neighbors[0]===previous?neighbors[1]:neighbors[0];if(next===start)break;if(seen.has(next))throw new Error("A cut boundary loop intersects itself; centre preview stopped safely.");loop.push(next);seen.add(next);previous=current;current=next;}
  if(loop.length<3||!(adjacency.get(current)||[]).includes(start))throw new Error("A cut boundary loop could not be closed safely.");
  const center=new THREE.Vector3();for(const id of loop)center.add(new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)));center.multiplyScalar(1/loop.length);
  let radius=0;for(const id of loop)radius+=new THREE.Vector3(pos.getX(id),pos.getY(id),pos.getZ(id)).distanceTo(center);radius/=loop.length;
  centers.push({center,radius,vertices:loop.length});
 }
 return centers;
}
function toggleBoundaryCenterPreview(){
 const report=document.getElementById("probeDetails"),button=document.getElementById("boundaryCenters");
 if(!separationPreviewOn){report.textContent="First enable the temporary forearm separation preview. Centre markers are placed only on those isolated temporary pieces.";setStatus("SEPARATION PREVIEW REQUIRED");return;}
 if(boundaryCentersOn){for(const m of boundaryCenterMarkers){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}boundaryCenterMarkers=[];boundaryCentersOn=false;button.classList.remove("active");button.textContent="Preview cut-loop centres";report.textContent="Cut-loop centre markers hidden. The separated forearm surfaces and rounded-cap preview remain unchanged.";setStatus("SEPARATED SURFACES",true);return;}
 try{
  const patches=separationMeshes.filter(m=>m.isMesh&&m.name.includes("separation surface"));if(patches.length!==2)throw new Error("Both temporary forearm surfaces must be present.");
  const found=[];
  for(const patch of patches){for(const item of getBoundaryLoopCenters(patch.geometry)){const marker=new THREE.Mesh(new THREE.SphereGeometry(Math.max(item.radius*.12,.12),16,12),new THREE.MeshBasicMaterial({color:0xffd166,depthTest:false,transparent:true,opacity:.98}));marker.name="Model X temporary cut-loop centre marker";marker.position.copy(item.center).add(patch.position);marker.renderOrder=20;patch.parent.add(marker);boundaryCenterMarkers.push(marker);found.push({x:item.center.x,y:item.center.y,z:item.center.z,radius:item.radius,vertices:item.vertices});}}
  if(found.length!==4)throw new Error("Expected four closed cut loops (two per forearm), but found "+found.length+".");
  boundaryCentersOn=true;button.classList.add("active");button.textContent="Hide cut-loop centres";
  report.textContent="TEMPORARY CUT-LOOP CENTRE PREVIEW COMPLETE. Four gold markers identify the geometric centres of the wrist and elbow cut boundaries. Approximate local centre coordinates (X, Y, Z): "+found.map((p,i)=>"loop "+(i+1)+" ("+[p.x,p.y,p.z].map(n=>n.toFixed(2)).join(", ")+")").join("; ")+". These are boundary-centre measurements only, not approved anatomical pivot locations. No mesh has moved, no rig has been created, and nothing is saved or exported.";
  setStatus("CUT-LOOP CENTRES MARKED",true);
 }catch(error){for(const m of boundaryCenterMarkers){m.parent?.remove(m);m.geometry?.dispose();m.material?.dispose();}boundaryCenterMarkers=[];boundaryCentersOn=false;report.textContent="CENTRE PREVIEW STOPPED SAFELY: "+(error?.message||"Unknown boundary issue")+". The separated surfaces and source remain unchanged.";setStatus("CENTRE PREVIEW STOPPED");}
}
document.getElementById("boundaryCenters").addEventListener("click",toggleBoundaryCenterPreview);


