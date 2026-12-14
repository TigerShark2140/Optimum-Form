import * as THREE from '../../assets/vendor/three/three.module.js';
import { GLTFLoader } from '../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from '../../assets/vendor/three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from '../../assets/vendor/meshoptimizer/meshopt_decoder.mjs';

const canvas=document.getElementById('scene'),statusEl=document.getElementById('status');
const scene=new THREE.Scene();scene.background=new THREE.Color('#090d12');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const camera=new THREE.PerspectiveCamera(36,1,.01,30);camera.position.set(.3,1.05,3.5);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.07;controls.enablePan=true;controls.minDistance=.65;controls.maxDistance=6;controls.maxPolarAngle=Math.PI*.92;
scene.add(new THREE.HemisphereLight(0xe3e9f1,0x20232b,2));
const key=new THREE.DirectionalLight(0xffe4d2,2.8);key.position.set(2.8,3.5,3.8);scene.add(key);
const fill=new THREE.DirectionalLight(0x9bb9e5,1.1);fill.position.set(-3.2,1.8,-2.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1.4);rim.position.set(0,2.8,-3.5);scene.add(rim);
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const layers={skin:new THREE.Group(),fat:new THREE.Group(),muscles:new THREE.Group(),tendons:new THREE.Group(),skeleton:new THREE.Group()};
Object.values(layers).forEach(g=>scene.add(g));
const layerLabels={skin:'Outer body / skin',fat:'Subcutaneous fat',muscles:'Muscles',tendons:'Tendons',skeleton:'Skeleton / bones'};
const visibility={skin:true,fat:false,muscles:false,tendons:false,skeleton:false};
const materials={
 skin:new THREE.MeshPhysicalMaterial({color:'#e0b49a',roughness:.72,metalness:0,sheen:.16,sheenRoughness:.78,side:THREE.DoubleSide}),
 hair:new THREE.MeshStandardMaterial({color:'#3b2a20',roughness:.9,side:THREE.DoubleSide}),
 fat:new THREE.MeshStandardMaterial({color:'#e8c98e',roughness:.96,side:THREE.DoubleSide}),
 muscle:new THREE.MeshStandardMaterial({color:'#b5473a',roughness:.76,side:THREE.DoubleSide}),
 tendon:new THREE.MeshStandardMaterial({color:'#e6dcc8',roughness:.82,side:THREE.DoubleSide}),
 bone:new THREE.MeshStandardMaterial({color:'#e8dcc4',roughness:.68,side:THREE.DoubleSide}),
 cartilage:new THREE.MeshStandardMaterial({color:'#b9d3e6',roughness:.76,side:THREE.DoubleSide}),
 disc:new THREE.MeshStandardMaterial({color:'#9fc5e8',roughness:.8,side:THREE.DoubleSide}),
 tooth:new THREE.MeshStandardMaterial({color:'#f5f1e6',roughness:.56,side:THREE.DoubleSide})
};
let catalogMap=new Map(),center=new THREE.Vector3(0,.9,0),bounds=null,loaded=false;
function status(message,error=false){statusEl.textContent=message;statusEl.classList.toggle('error',error)}
function baseId(id){return id.endsWith('~neutral')?id.slice(0,-8):id}
function flatten(mesh){const g=mesh.geometry.clone();mesh.updateWorldMatrix(true,false);g.applyMatrix4(mesh.matrixWorld);g.computeBoundingBox();g.computeBoundingSphere();return g}
function readLayer(root,expected){
 root.updateMatrixWorld(true);const found=[];root.traverse(o=>{if(o.userData?.humanBody)found.push(o)});
 if(found.length!==1)throw new Error(expected+' layer metadata missing or duplicated ('+found.length+').');
 const node=found[0],meta=node.userData.humanBody;
 if(meta.formatVersion!==1||meta.layer!==expected)throw new Error('Unexpected '+expected+' layer metadata.');
 if(!Array.isArray(meta.parts)||!meta.parts.length)throw new Error(expected+' layer has no part table.');
 const meshes=[];node.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position)meshes.push(o)});
 if(!meshes.length)throw new Error(expected+' layer has no renderable mesh chunks.');
 return{parts:meta.parts,meshes};
}
function viewGeometry(source,indexList){
 if(!indexList.length)return null;
 const g=new THREE.BufferGeometry();
 for(const [name,attribute] of Object.entries(source.attributes))g.setAttribute(name,attribute);
 g.setIndex(indexList);g.computeBoundingSphere();return g;
}
function triangleBuckets(geometry,partIds,layer){
 const partAttribute=geometry.getAttribute('_part');
 if(!partAttribute)throw new Error(layer+' mesh is missing its per-vertex part map.');
 const sourceIndex=geometry.index?geometry.index.array:Uint32Array.from({length:geometry.attributes.position.count},(_,i)=>i);
 const buckets=new Map(),sensitiveById={};let sensitiveTriangles=0;
 function categoryFor(id){
  if(!id||id.endsWith('~neutral'))return '';
  const part=catalogMap.get(id);if(!part)return '';
  if(layer==='skin')return part.kind==='hair'?'hair':part.kind==='skin'?'skin':'';
  if(layer==='muscles')return part.kind==='tendon'?'tendon':part.kind==='muscle'?'muscle':'';
  if(layer==='skeleton')return ['bone','cartilage','disc','tooth'].includes(part.kind)?part.kind:'';
  return '';
 }
 for(let i=0;i+2<sourceIndex.length;i+=3){
  const a=sourceIndex[i],b=sourceIndex[i+1],c=sourceIndex[i+2];
  const pa=Math.round(partAttribute.getX(a)),pb=Math.round(partAttribute.getX(b)),pc=Math.round(partAttribute.getX(c));
  const pi=pa===pb||pa===pc?pa:pb===pc?pb:pa;
  const id=partIds[pi],part=catalogMap.get(id),category=categoryFor(id);if(part?.sensitive){sensitiveTriangles++;sensitiveById[id]=(sensitiveById[id]||0)+1}if(!category)continue;
  if(!buckets.has(category))buckets.set(category,[]);
  const list=buckets.get(category);list.push(a,b,c);
 }
 return{buckets,sensitiveTriangles,sensitiveById};
}
function addCategoryMesh(source,indices,partIds,layer,category,material,target){
 const geometry=viewGeometry(source,indices);if(!geometry)return null;
 const mesh=new THREE.Mesh(geometry,material);mesh.name=layer+' '+category;mesh.userData.layer=layer;mesh.userData.partIds=partIds;mesh.userData.category=category;target.add(mesh);return mesh;
}
function createFatShell(source,partIds){
 const g=source.clone();if(!g.attributes.normal)g.computeVertexNormals();
 const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)-n.getX(i)*.006,p.getY(i)-n.getY(i)*.006,p.getZ(i)-n.getZ(i)*.006);
 p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new THREE.Mesh(g,materials.fat);mesh.name='Illustrative subcutaneous fat shell';mesh.userData.layer='fat';mesh.userData.partIds=partIds;mesh.userData.label='Subcutaneous fat (illustrative shell)';layers.fat.add(mesh);return mesh;
}
function addLayer(root,expected){
 const data=readLayer(root,expected),counts={},sensitiveById={};let sensitiveTriangles=0;
 for(const sourceMesh of data.meshes){
  const geometry=flatten(sourceMesh),split=triangleBuckets(geometry,data.parts,expected);sensitiveTriangles+=split.sensitiveTriangles;for(const [id,count] of Object.entries(split.sensitiveById))sensitiveById[id]=(sensitiveById[id]||0)+count;
  for(const [category,indices] of split.buckets){
   counts[category]=(counts[category]||0)+indices.length/3;
   if(expected==='skin'){
    if(category==='skin'){
     const skin=addCategoryMesh(geometry,indices,data.parts,'skin','skin',materials.skin,layers.skin);
     if(skin)createFatShell(skin.geometry,data.parts);
    }else if(category==='hair')addCategoryMesh(geometry,indices,data.parts,'skin','hair',materials.hair,layers.skin);
   }else if(expected==='muscles'){
    if(category==='muscle')addCategoryMesh(geometry,indices,data.parts,'muscles','muscle',materials.muscle,layers.muscles);
    if(category==='tendon')addCategoryMesh(geometry,indices,data.parts,'tendons','tendon',materials.tendon,layers.tendons);
   }else if(expected==='skeleton'){
    addCategoryMesh(geometry,indices,data.parts,'skeleton',category,materials[category],layers.skeleton);
   }
  }
 }
 return{parts:data.parts,counts,sensitiveTriangles,sensitiveById};
}
function groupStats(group){const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());let meshes=0,vertices=0;group.traverse(o=>{if(o.isMesh){meshes++;vertices+=o.geometry?.attributes?.position?.count||0}});return{meshes,vertices,min:box.min.toArray(),max:box.max.toArray(),size:size.toArray()}}
function setExplode(value){
 const amount=value/100,f={skin:1+amount*.045,fat:1+amount*.027,muscles:1+amount*.008,tendons:1+amount*.008,skeleton:1-amount*.022};
 for(const [key,group]of Object.entries(layers)){const scale=f[key];group.scale.setScalar(scale);group.position.set(center.x*(1-scale),center.y*(1-scale),center.z*(1-scale))}
}
function updateVisibility(){
 for(const [key,group]of Object.entries(layers))group.visible=visibility[key];
 document.querySelectorAll('[data-layer]').forEach(input=>input.checked=visibility[input.dataset.layer]);
 document.querySelectorAll('[data-preset]').forEach(button=>button.classList.remove('active'));
 const active=Object.keys(visibility).filter(key=>visibility[key]);
 if(active.length===1){const button=document.querySelector('[data-preset="'+active[0]+'"]');if(button)button.classList.add('active');if(active[0]==='skin')document.querySelector('[data-preset="surface"]')?.classList.add('active')}
}
function preset(name){Object.keys(visibility).forEach(key=>visibility[key]=false);if(name==='surface')visibility.skin=true;else if(name==='all')Object.keys(visibility).forEach(key=>visibility[key]=true);else if(visibility[name]!==undefined)visibility[name]=true;updateVisibility()}
function resize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}addEventListener('resize',resize,{passive:true});
function setView(name){
 const size=bounds?bounds.getSize(new THREE.Vector3()):new THREE.Vector3(.5,1.8,.3),distance=Math.max(size.y*2.08,2.45);
 controls.target.copy(center);
 if(name==='front')camera.position.set(center.x,center.y,center.z+distance);
 else if(name==='back')camera.position.set(center.x,center.y,center.z-distance);
 else if(name==='side')camera.position.set(center.x+distance,center.y,center.z);
 else camera.position.set(center.x+distance*.32,center.y+size.y*.06,center.z+distance*.95);
 camera.lookAt(center);controls.update();document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===name));
}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerDown=null;
canvas.addEventListener('pointerdown',event=>pointerDown={x:event.clientX,y:event.clientY});
canvas.addEventListener('pointerup',event=>{
 if(!pointerDown)return;const moved=Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y);pointerDown=null;if(moved>6||!loaded)return;
 const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));raycaster.setFromCamera(pointer,camera);
 const visible=[];for(const group of Object.values(layers))if(group.visible)group.traverse(object=>{if(object.isMesh&&object.visible)visible.push(object)});
 const hit=raycaster.intersectObjects(visible,false)[0];if(!hit)return;
 const mesh=hit.object,partAttribute=mesh.geometry.getAttribute('_part'),partIndex=partAttribute&&hit.face?Math.round(partAttribute.getX(hit.face.a)):-1;
 const partId=partIndex>=0?mesh.userData.partIds?.[partIndex]:null,part=partId?catalogMap.get(baseId(partId)):null;
 let name=part?.name||mesh.userData.label||mesh.name||'Anatomical structure';
 if(mesh.userData.layer==='fat')name='Subcutaneous fat · '+name;
 document.getElementById('selectionLayer').textContent=layerLabels[mesh.userData.layer]||'ANATOMY';
 document.getElementById('selectionName').textContent=name;
 document.getElementById('selection').hidden=false;
});
document.querySelectorAll('[data-layer]').forEach(input=>input.addEventListener('change',()=>{visibility[input.dataset.layer]=input.checked;updateVisibility()}));
document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>preset(button.dataset.preset)));
document.getElementById('allLayers').addEventListener('click',()=>preset('all'));
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
document.getElementById('autoRotate').addEventListener('click',event=>{controls.autoRotate=!controls.autoRotate;event.currentTarget.classList.toggle('active',controls.autoRotate)});
document.getElementById('resetView').addEventListener('click',()=>{controls.autoRotate=false;document.getElementById('autoRotate').classList.remove('active');document.getElementById('explode').value='0';document.getElementById('explodeValue').textContent='0%';setExplode(0);setView('three')});
document.getElementById('explode').addEventListener('input',event=>{document.getElementById('explodeValue').textContent=event.target.value+'%';setExplode(Number(event.target.value))});
document.getElementById('clearSelection').addEventListener('click',()=>document.getElementById('selection').hidden=true);
document.getElementById('creditsButton').addEventListener('click',()=>document.getElementById('credits').showModal());

async function load(){
 try{
  status('Loading coordinated male anatomy…');
  const base=new URL('../../assets/anatomy/',import.meta.url).href;
  const [catalogResponse,skinGltf,muscleGltf,skeletonGltf]=await Promise.all([
   fetch(base+'catalog.json'),loader.loadAsync(base+'body-skin.glb'),loader.loadAsync(base+'body-muscles.glb'),loader.loadAsync(base+'body-skeleton.glb')
  ]);
  if(!catalogResponse.ok)throw new Error('Part catalog request failed: HTTP '+catalogResponse.status);
  const catalog=await catalogResponse.json();catalogMap=new Map(catalog.parts.map(part=>[part.id,part]));
  status('Building the five layer views…');
  const skin=addLayer(skinGltf.scene,'skin'),muscles=addLayer(muscleGltf.scene,'muscles'),skeleton=addLayer(skeletonGltf.scene,'skeleton');
  bounds=new THREE.Box3().setFromObject(layers.skin);center=bounds.getCenter(new THREE.Vector3());
  setExplode(0);updateVisibility();loaded=true;resize();setView('three');status('Ready · 5 layers');
  window.__anatomyDebug={skin:groupStats(layers.skin),fat:groupStats(layers.fat),muscles:groupStats(layers.muscles),tendons:groupStats(layers.tendons),skeleton:groupStats(layers.skeleton),skinParts:skin.parts.length,muscleParts:muscles.parts.length,skeletonParts:skeleton.parts.length,skinCategories:skin.counts,muscleCategories:muscles.counts,skeletonCategories:skeleton.counts,externalGenitalVisible:skin.parts.includes('FMA322817')&&skin.parts.includes('FMA54319'),externalGenitalTriangles:skin.sensitiveTriangles,externalGenitalSkinTriangles:skin.sensitiveById.FMA322817||0,pubicHairTriangles:skin.sensitiveById.FMA54319||0};
 }catch(error){console.error('Five-layer anatomy failed to load:',error);status('Model failed to load · '+(error?.message||'unknown error'),true)}
}
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}
resize();animate();load();