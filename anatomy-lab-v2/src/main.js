import * as THREE from '../../assets/vendor/three/three.module.js';
import { GLTFLoader } from '../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from '../../assets/vendor/three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from '../../assets/vendor/meshoptimizer/meshopt_decoder.mjs';

const canvas=document.getElementById('scene'),statusEl=document.getElementById('status');
const scene=new THREE.Scene();scene.background=new THREE.Color('#090d12');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const camera=new THREE.PerspectiveCamera(34,1,.01,30);camera.position.set(.25,1.02,2.65);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.07;controls.enablePan=true;controls.minDistance=.65;controls.maxDistance=5.5;controls.maxPolarAngle=Math.PI*.92;controls.target.set(0,.9,0);
scene.add(new THREE.HemisphereLight(0xe3e9f1,0x20232b,2));
const key=new THREE.DirectionalLight(0xffe4d2,2.8);key.position.set(2.8,3.5,3.8);scene.add(key);
const fill=new THREE.DirectionalLight(0x9bb9e5,1.1);fill.position.set(-3.2,1.8,-2.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1.4);rim.position.set(0,2.8,-3.5);scene.add(rim);
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const layers={skin:new THREE.Group(),fat:new THREE.Group(),muscles:new THREE.Group(),tendons:new THREE.Group(),skeleton:new THREE.Group()};
Object.values(layers).forEach(g=>scene.add(g));
const labels={skin:'Outer body / skin',fat:'Subcutaneous fat',muscles:'Muscles',tendons:'Tendons',skeleton:'Skeleton / bones'};
const visibility={skin:true,fat:false,muscles:false,tendons:false,skeleton:false};
let center=new THREE.Vector3(0,.9,0),bounds=null,loaded=false;
function status(message,error=false){statusEl.textContent=message;statusEl.classList.toggle('error',error)}
function layerOf(mesh){let s=String(mesh.userData?.layer||'').toLowerCase();if(s.includes('skeleton'))return 'skeleton';if(s.includes('muscle'))return 'muscles';let n=mesh.parent;while(n){s=String(n.name||'').toLowerCase();if(s.includes('skeleton'))return 'skeleton';if(s.includes('muscle'))return 'muscles';n=n.parent}return ''}
function flat(mesh){const g=mesh.geometry.clone();mesh.updateWorldMatrix(true,false);g.applyMatrix4(mesh.matrixWorld);g.computeBoundingBox();g.computeBoundingSphere();return g}
function getSkinMeshes(root){root.updateMatrixWorld(true);const group=root.children.find(c=>c.name.toLowerCase()==='skin')||root.getObjectByName('skin');if(!group)throw new Error('Male skin group not found in the body model.');const out=[];group.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position)out.push({name:o.name,geometry:flat(o)})});if(!out.length)throw new Error('Male skin model contains no renderable meshes.');return out}
function makeSkinFat(items){
 const sm=new THREE.MeshPhysicalMaterial({color:'#e0b394',roughness:.72,metalness:0,sheen:.18,sheenRoughness:.75,side:THREE.DoubleSide});
 const fm=new THREE.MeshStandardMaterial({color:'#e8c98e',roughness:.96,side:THREE.DoubleSide});
 for(const item of items){
  const sg=item.geometry.clone(),skin=new THREE.Mesh(sg,sm);skin.name=item.name||'Skin surface';skin.userData.layer='skin';skin.userData.label='Outer body / skin';layers.skin.add(skin);
  const fg=item.geometry.clone();if(!fg.attributes.normal)fg.computeVertexNormals();const p=fg.attributes.position,n=fg.attributes.normal;
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)-n.getX(i)*.006,p.getY(i)-n.getY(i)*.006,p.getZ(i)-n.getZ(i)*.006);
  p.needsUpdate=true;fg.computeVertexNormals();fg.computeBoundingSphere();const fat=new THREE.Mesh(fg,fm);fat.name='Illustrative subcutaneous fat shell';fat.userData.layer='fat';fat.userData.label='Subcutaneous fat (illustrative shell)';layers.fat.add(fat);
 }
}
function indices(g){return g.index?g.index.array:Uint32Array.from({length:g.attributes.position.count},(_,i)=>i)}
function indexedView(source,index){
 const view=new THREE.BufferGeometry();
 for(const [name,attribute] of Object.entries(source.attributes))view.setAttribute(name,attribute);
 view.setIndex(index);
 if(source.boundingBox)view.boundingBox=source.boundingBox.clone();
 if(source.boundingSphere)view.boundingSphere=source.boundingSphere.clone();
 return view;
}
function splitTendons(g){
 const c=g.attributes.color,idx=indices(g);if(!c)return{muscle:g,tendon:null};const mi=[],ti=[];
 for(let i=0;i+2<idx.length;i+=3){const a=idx[i],b=idx[i+1],d=idx[i+2],r=(c.getX(a)+c.getX(b)+c.getX(d))/3,gr=(c.getY(a)+c.getY(b)+c.getY(d))/3;(r-gr<.17?ti:mi).push(a,b,d)}
 const muscle=indexedView(g,mi);muscle.computeBoundingSphere();let tendon=null;if(ti.length){tendon=indexedView(g,ti);tendon.computeBoundingSphere()}return{muscle,tendon}
}
function addEcorche(root){
 root.updateMatrixWorld(true);
 const mm=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.72,side:THREE.DoubleSide});
 const tm=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.82,side:THREE.DoubleSide});
 const bm=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.66,side:THREE.DoubleSide});
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position)return;const kind=layerOf(o);if(!kind)return;const g=flat(o);
  if(kind==='skeleton'){const m=new THREE.Mesh(g,bm);m.name=o.name||'Skeleton structure';m.userData.layer='skeleton';m.userData.label=o.userData?.name||o.name||'Bone';layers.skeleton.add(m);return}
  const split=splitTendons(g);
  if(split.muscle.index?.count){const m=new THREE.Mesh(split.muscle,mm);m.name=o.name||'Muscle';m.userData.layer='muscles';m.userData.label=o.userData?.name||o.name||'Muscle';layers.muscles.add(m)}
  if(split.tendon?.index?.count){const t=new THREE.Mesh(split.tendon,tm);t.name=(o.name||'Muscle')+' · tendon';t.userData.layer='tendons';t.userData.label=(o.userData?.name||o.name||'Muscle')+' · tendon/aponeurosis';layers.tendons.add(t)}
 });
}
function alignLayers(){
 const sb=new THREE.Box3().setFromObject(layers.skin),combined=new THREE.Group();combined.add(layers.muscles.clone(),layers.tendons.clone(),layers.skeleton.clone());const eb=new THREE.Box3().setFromObject(combined);
 const ss=sb.getSize(new THREE.Vector3()),es=eb.getSize(new THREE.Vector3());if(!ss.y||!es.y)throw new Error('Anatomy layer bounds could not be measured.');
 const scale=ss.y/es.y,sc=sb.getCenter(new THREE.Vector3()),ec=eb.getCenter(new THREE.Vector3()),off=new THREE.Vector3(sc.x-ec.x*scale,sb.min.y-eb.min.y*scale,sc.z-ec.z*scale);
 const transformed=new Set();
 for(const group of [layers.muscles,layers.tendons,layers.skeleton])group.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;if(!transformed.has(p)){transformed.add(p);for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*scale+off.x,p.getY(i)*scale+off.y,p.getZ(i)*scale+off.z);p.needsUpdate=true}o.geometry.computeBoundingSphere()});
 bounds=sb;center=sc;
 window.__anatomyDebug={skin:groupStats(layers.skin),fat:groupStats(layers.fat),muscles:groupStats(layers.muscles),tendons:groupStats(layers.tendons),skeleton:groupStats(layers.skeleton),center:center.toArray()};
}
function groupStats(group){
 const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());let meshes=0,vertices=0;
 group.traverse(o=>{if(o.isMesh){meshes++;vertices+=o.geometry?.attributes?.position?.count||0}});
 return{meshes,vertices,min:box.min.toArray(),max:box.max.toArray(),size:size.toArray()};
}
function explode(value){const a=value/100,f={skin:1+a*.045,fat:1+a*.027,muscles:1+a*.008,tendons:1+a*.008,skeleton:1-a*.022};for(const [k,g]of Object.entries(layers)){const s=f[k];g.scale.setScalar(s);g.position.set(center.x*(1-s),center.y*(1-s),center.z*(1-s))}}
function updateVisibility(){for(const [k,g]of Object.entries(layers))g.visible=visibility[k];document.querySelectorAll('[data-layer]').forEach(x=>x.checked=visibility[x.dataset.layer]);document.querySelectorAll('[data-preset]').forEach(x=>x.classList.remove('active'));const a=Object.keys(visibility).filter(k=>visibility[k]);if(a.length===1){const b=document.querySelector('[data-preset="'+a[0]+'"]');if(b)b.classList.add('active');if(a[0]==='skin')document.querySelector('[data-preset="surface"]')?.classList.add('active')}}
function preset(k){Object.keys(visibility).forEach(x=>visibility[x]=false);if(k==='surface')visibility.skin=true;else if(k==='all')Object.keys(visibility).forEach(x=>visibility[x]=true);else if(visibility[k]!==undefined)visibility[k]=true;updateVisibility()}
function resize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}addEventListener('resize',resize,{passive:true});
function setView(v){const size=bounds?bounds.getSize(new THREE.Vector3()):new THREE.Vector3(.5,1.8,.3),d=Math.max(size.y*1.65,2.25);controls.target.copy(center);if(v==='front')camera.position.set(center.x,center.y,center.z+d);else if(v==='back')camera.position.set(center.x,center.y,center.z-d);else if(v==='side')camera.position.set(center.x+d,center.y,center.z);else camera.position.set(center.x+d*.34,center.y+size.y*.08,center.z+d*.9);camera.lookAt(center);controls.update();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===v))}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
canvas.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});canvas.addEventListener('pointerup',e=>{if(!down)return;const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y);down=null;if(moved>6||!loaded)return;const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));raycaster.setFromCamera(pointer,camera);const list=[];for(const g of Object.values(layers))if(g.visible)g.traverse(o=>{if(o.isMesh&&o.visible)list.push(o)});const hit=raycaster.intersectObjects(list,false)[0];if(!hit)return;document.getElementById('selectionLayer').textContent=labels[hit.object.userData.layer]||'ANATOMY';document.getElementById('selectionName').textContent=hit.object.userData.label||hit.object.name||'Anatomical structure';document.getElementById('selection').hidden=false});
document.querySelectorAll('[data-layer]').forEach(x=>x.addEventListener('change',()=>{visibility[x.dataset.layer]=x.checked;updateVisibility()}));
document.querySelectorAll('[data-preset]').forEach(x=>x.addEventListener('click',()=>preset(x.dataset.preset)));
document.getElementById('allLayers').addEventListener('click',()=>preset('all'));
document.querySelectorAll('[data-view]').forEach(x=>x.addEventListener('click',()=>setView(x.dataset.view)));
document.getElementById('autoRotate').addEventListener('click',e=>{controls.autoRotate=!controls.autoRotate;e.currentTarget.classList.toggle('active',controls.autoRotate)});
document.getElementById('resetView').addEventListener('click',()=>{controls.autoRotate=false;document.getElementById('autoRotate').classList.remove('active');document.getElementById('explode').value='0';document.getElementById('explodeValue').textContent='0%';explode(0);setView('three')});
document.getElementById('explode').addEventListener('input',e=>{document.getElementById('explodeValue').textContent=e.target.value+'%';explode(Number(e.target.value))});
document.getElementById('clearSelection').addEventListener('click',()=>document.getElementById('selection').hidden=true);
document.getElementById('creditsButton').addEventListener('click',()=>document.getElementById('credits').showModal());
async function load(){
 try{
  status('Loading male body surface…');
  const skinUrl=new URL('../../assets/anatomy/anatomy-male.glb',import.meta.url).href,ecoUrl=new URL('../../assets/anatomy/ecorche-male.meshopt.glb',import.meta.url).href;
  const [sg,eg]=await Promise.all([loader.loadAsync(skinUrl),loader.loadAsync(ecoUrl)]);
  status('Building five anatomical layers…');makeSkinFat(getSkinMeshes(sg.scene));addEcorche(eg.scene);alignLayers();explode(0);updateVisibility();loaded=true;resize();setView('three');status('Ready · 5 layers');
 }catch(e){console.error('Five-layer anatomy failed:',e);status('Model failed to load · '+(e?.message||'unknown error'),true)}
}
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}
resize();animate();load();