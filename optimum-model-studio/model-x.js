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
 controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=true;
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