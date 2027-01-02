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
let separationPreviewOn=false, separationMeshes=[], originalBodyGeometry=null, previewBody=null;
function clearSeparationPreview(){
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
function toggleSeparationPreview(){
 const report=document.getElementById("probeDetails");
 const button=document.getElementById("separationPreview");
 if(separationPreviewOn){
  clearSeparationPreview();
  report.textContent="Separation preview hidden. The original source mesh was never changed.";
  return;
 }
 if(!root){
  report.textContent="Inspection could not start: the source model has not finished loading. Wait until SOURCE LOADED appears, then try again.";
  setStatus("SOURCE NOT READY");
  return;
 }
 report.textContent="Inspecting the forearm boundary…";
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
    const left=[],right=[];
    for(let i=0;i+2<idx.count;i+=3){
     const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
     const tri=ids.map(id=>[p.getX(id),p.getY(id),p.getZ(id),n.getX(id),n.getY(id),n.getZ(id)]);
     sourceTriangles++;
     const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3;
     const cy=(tri[0][1]+tri[1][1]+tri[2][1])/3;
     if(cy<115||cy>155)continue;
     if(cx>=45&&cx<=72){right.push(tri);selected++;}
     else if(cx<=-45&&cx>=-72){left.push(tri);selected++;}
    }
    const addPatch=(polygons,label,sign)=>{
     if(!polygons.length){reports.push(label+": no candidate triangles found.");return;}
     const g=geometryFromPolygons(polygons);
     const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffb347,roughness:.78,metalness:0,side:THREE.DoubleSide}));
     mesh.name="Model X "+label+" inspection patch";
     mesh.position.x=sign*.18;
     mesh.renderOrder=7;
     o.add(mesh);
     separationMeshes.push(mesh);
     const boundary=boundaryWireFromGeometry(g);
     if(!boundary){reports.push(label+": no boundary edges were detected.");return;}
     const closed=boundary.components.filter(x=>x.closed).length;
     const open=boundary.components.length-closed;
     const endpoints=boundary.components.reduce((sum,x)=>sum+x.endpoints,0);
     const branches=boundary.components.reduce((sum,x)=>sum+x.branches,0);
     reports.push(label+": "+boundary.edgeCount+" boundary edges; "+boundary.components.length+" connected component(s); "+closed+" closed loop(s); "+open+" open/branched chain(s); "+endpoints+" endpoints; "+branches+" branch vertices.");
     const line=new THREE.LineSegments(boundary.geometry,new THREE.LineBasicMaterial({color:0x38e6d0,depthTest:false,transparent:true,opacity:.98}));
     line.name="Model X "+label+" boundary inspection";
     line.position.copy(mesh.position);
     line.renderOrder=12;
     o.add(line);
     separationMeshes.push(line);
    };
    addPatch(left,"left forearm",-1);
    addPatch(right,"right forearm",1);
   });
   if(!found)throw new Error("The expected body_lambert2_0 mesh was not found.");
   if(!selected)throw new Error("No triangles matched the approved forearm band (|X| 45–72, Y 115–155).");
   separationPreviewOn=true;
   button.classList.add("active");
   button.textContent="Hide forearm separation";
   report.textContent="BOUNDARY INSPECTION COMPLETE. "+selected.toLocaleString()+" candidate surface triangles checked from "+sourceTriangles.toLocaleString()+" source triangles. "+reports.join(" ")+" These are boundaries of the highlighted candidate surface patches, not cut edges. The original body mesh remains intact and untouched. No caps, rig, or saved geometry have been created.";
   setStatus("BOUNDARY INSPECTION COMPLETE",true);
  }catch(error){
   console.error(error);
   report.textContent="INSPECTION ERROR: "+(error?.message||"Unknown error")+". The source mesh remains unchanged.";
   setStatus("INSPECTION ERROR");
  }finally{
   button.disabled=false;
  }
 });
}
document.getElementById("separationPreview").addEventListener("click",toggleSeparationPreview);
