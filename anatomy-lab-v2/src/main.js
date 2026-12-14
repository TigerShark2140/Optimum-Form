import * as THREE from '../../assets/vendor/three/three.module.js';
import { GLTFLoader } from '../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../assets/vendor/meshoptimizer/meshopt_decoder.mjs';
import { OrbitControls } from '../../assets/vendor/three/examples/jsm/controls/OrbitControls.js';

const canvas=document.getElementById('scene'),statusEl=document.getElementById('status');
const scene=new THREE.Scene();scene.background=new THREE.Color('#090d12');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const camera=new THREE.PerspectiveCamera(36,1,.01,30);camera.position.set(.3,1.05,3.5);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.07;controls.enablePan=true;controls.minDistance=.65;controls.maxDistance=6;controls.maxPolarAngle=Math.PI*.92;
scene.add(new THREE.HemisphereLight(0xe3e9f1,0x20232b,2));
const key=new THREE.DirectionalLight(0xffe4d2,2.8);key.position.set(2.8,3.5,3.8);scene.add(key);
const fill=new THREE.DirectionalLight(0x9bb9e5,1.1);fill.position.set(-3.2,1.8,-2.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffffff,1.4);rim.position.set(0,2.8,-3.5);scene.add(rim);
const loader=new GLTFLoader();
// The Human Autonomy GLB layers were encoded with meshoptimizer 1.2.0.
// Three.js r180's bundled decoder is a different version and cannot decode
// these buffers. Use the matching pinned decoder downloaded by the deploy job.
loader.setMeshoptDecoder(MeshoptDecoder);
const layers={skin:new THREE.Group(),fat:new THREE.Group(),muscles:new THREE.Group(),tendons:new THREE.Group(),skeleton:new THREE.Group()};
Object.values(layers).forEach(group=>scene.add(group));
const layerLabels={skin:'Outer body / skin',fat:'Subcutaneous fat',muscles:'Muscles',tendons:'Tendons',skeleton:'Skeleton / bones'};
const cjkCharacters=/[\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF\\u3040-\\u30FF\\u31F0-\\u31FF]/u;
const anatomyKindNames={skin:'Skin',muscle:'Muscle',tendon:'Tendon',bone:'Bone',cartilage:'Cartilage',disc:'Intervertebral disc',tooth:'Tooth',hair:'Hair'};
function englishStructureName(part){
 const sourceName=String(part?.name||'').trim();
 if(sourceName&&!cjkCharacters.test(sourceName))return sourceName;
 const clean=value=>String(value||'').trim().replace(/[_-]+/g,' ').replace(/\\s+/g,' ');
 const region=clean(part?.region);
 const system=clean(part?.system);
 const side=clean(part?.side);
 const kind=anatomyKindNames[part?.kind]||'Anatomical structure';
 const context=[side&&side!=='midline'?side:'',region&&!cjkCharacters.test(region)?region:'',!region&&system&&!cjkCharacters.test(system)?system:'',kind].filter(Boolean);
 return context.join(' ').replace(/\\b\\w/g,char=>char.toUpperCase())||'Anatomical structure';
}
const visibility={skin:true,fat:false,muscles:false,tendons:false,skeleton:false};
const colors={skin:'#e0b49a',hair:'#3b2a20',fat:'#e8c98e',muscle:'#b5473a',tendon:'#e6dcc8',bone:'#e8dcc4',cartilage:'#b9d3e6',disc:'#9fc5e8',tooth:'#f5f1e6'};
let catalogMap=new Map(),center=new THREE.Vector3(0,.86,0),bounds=null,loaded=false,needsRender=true,skinLayer=null,fatLayer=null,muscleLayer=null,tendonLayer=null;
controls.addEventListener('change',()=>{needsRender=true});
function status(message,error=false){statusEl.textContent=message;statusEl.classList.toggle('error',error)}
function baseId(id){return id.endsWith('~neutral')?id.slice(0,-8):id}
function hexBytes(hex){const value=parseInt(hex.slice(1),16);return[(value>>16)&255,(value>>8)&255,value&255]}
function partVisible(id,mode){
 if(!id||id.endsWith('~neutral'))return false;
 const part=catalogMap.get(baseId(id));if(!part)return false;
 if(mode==='skin')return part.kind==='skin'||(part.kind==='hair'&&id!=='FMA54319');
 if(mode==='fat')return part.kind==='skin';
 if(mode==='muscle')return part.kind==='muscle';
 if(mode==='tendon')return part.kind==='tendon';
 if(mode==='skeleton')return ['bone','cartilage','disc','tooth'].includes(part.kind);
 return false;
}
function makePartState(partIds,mode){
 const width=256,height=Math.max(1,Math.ceil(partIds.length/width)),data=new Uint8Array(width*height*4);
 const visibleParts=new Set(),sensitive={externalGenitalSkin:false,pubicHair:false};
 for(let i=0;i<partIds.length;i++){
  const id=partIds[i],base=baseId(id),part=catalogMap.get(base),visible=partVisible(id,mode);
  const colorKey=mode==='fat'?'fat':part?.kind;
  const rgb=hexBytes(colors[colorKey]||'#d8dce2'),at=i*4;
  data[at]=rgb[0];data[at+1]=rgb[1];data[at+2]=rgb[2];data[at+3]=visible?255:0;
  if(visible)visibleParts.add(base);
  if(id==='FMA322817')sensitive.externalGenitalSkin=visible;
  if(id==='FMA54319')sensitive.pubicHair=visible;
 }
 const texture=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.UnsignedByteType);
 texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;texture.flipY=false;texture.unpackAlignment=1;texture.needsUpdate=true;
 return{texture,visibleParts,sensitive};
}
function makePartMaterial(texture,options={}){
 const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:0,side:THREE.DoubleSide,transparent:Boolean(options.transparent),opacity:options.opacity??1,depthWrite:options.depthWrite??true});
 material.onBeforeCompile=shader=>{
  shader.uniforms.partState={value:texture};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float _part;\nuniform sampler2D partState;\nflat out int vPart;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvPart = int(_part);')
   .replace('#include <project_vertex>','#include <project_vertex>\nvec4 partTexel = texelFetch(partState, ivec2(vPart % 256, vPart / 256), 0);\nif (partTexel.a < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform sampler2D partState;\nflat in int vPart;')
   .replace('#include <color_fragment>','#include <color_fragment>\nvec4 partTexel = texelFetch(partState, ivec2(vPart % 256, vPart / 256), 0);\ndiffuseColor.rgb = partTexel.rgb;');
 };
 material.customProgramCacheKey=()=> 'optimum-form-part-state-v1';
 material.userData.partStateTexture=texture;
 return material;
}
function readLayer(root,expected){
 root.updateMatrixWorld(true);const found=[];root.traverse(object=>{if(object.userData?.humanBody)found.push(object)});
 if(found.length!==1)throw new Error(expected+' layer metadata missing or duplicated ('+found.length+').');
 const node=found[0],meta=node.userData.humanBody;
 if(meta.formatVersion!==1||meta.layer!==expected)throw new Error('Unexpected '+expected+' layer metadata.');
 if(!Array.isArray(meta.parts)||!meta.parts.length||!Array.isArray(meta.boxes)||meta.boxes.length!==meta.parts.length)throw new Error(expected+' layer part table is invalid.');
 const meshes=[];node.traverse(object=>{if(object.isMesh&&object.geometry?.attributes?.position)meshes.push(object)});
 if(!meshes.length)throw new Error(expected+' layer has no renderable mesh chunks.');
 for(const mesh of meshes){
  const part=mesh.geometry.getAttribute('_part');
  if(!part)throw new Error(expected+' mesh is missing its per-vertex part map.');
  for(let i=0;i<part.count;i++){const index=Math.round(part.getX(i));if(index<0||index>=meta.parts.length)throw new Error(expected+' mesh has a part index outside its part table.')}
 }
 return{meshes,parts:meta.parts};
}
function buildLayer(sourceScene,expected,displayLayer,mode,target){
 const root=sourceScene.clone(true),data=readLayer(root,expected),state=makePartState(data.parts,mode),material=makePartMaterial(state.texture),transparentMaterial=makePartMaterial(state.texture,{transparent:true,opacity:1,depthWrite:false});
 for(const mesh of data.meshes){mesh.material=material;mesh.userData.layer=displayLayer;mesh.userData.mode=mode;mesh.userData.partIds=data.parts}
 target.add(root);
 return{root,meshes:data.meshes,parts:data.parts,state,material,transparentMaterial};
}
function buildFat(sourceScene){
 const root=sourceScene.clone(true),data=readLayer(root,'skin'),state=makePartState(data.parts,'fat'),material=makePartMaterial(state.texture),transparentMaterial=makePartMaterial(state.texture,{transparent:true,opacity:1,depthWrite:false});
 for(const mesh of data.meshes){mesh.material=material;mesh.userData.layer='fat';mesh.userData.mode='fat';mesh.userData.partIds=data.parts;mesh.userData.label='Subcutaneous fat (illustrative shell)'}
 layers.fat.add(root);
 return{root,meshes:data.meshes,parts:data.parts,state,material,transparentMaterial};
}
function groupStats(group){const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());let meshes=0,vertices=0;group.traverse(object=>{if(object.isMesh){meshes++;vertices+=object.geometry?.attributes?.position?.count||0}});return{meshes,vertices,min:box.min.toArray(),max:box.max.toArray(),size:size.toArray()}}
function setExplode(value){
 needsRender=true;
 const amount=value/100,f={skin:1+amount*.10,fat:.993+amount*.06,muscles:1+amount*.02,tendons:1+amount*.02,skeleton:1-amount*.06};
 for(const[key,group]of Object.entries(layers)){const scale=f[key];group.scale.setScalar(scale);group.position.set(center.x*(1-scale),center.y*(1-scale),center.z*(1-scale))}
 const setLayerOpacity=(layer,opacity)=>{if(!layer)return;layer.transparentMaterial.opacity=opacity;const material=amount>.01?layer.transparentMaterial:layer.material;for(const mesh of layer.meshes)mesh.material=material};
 setLayerOpacity(skinLayer,Math.max(.2,1-amount));setLayerOpacity(fatLayer,Math.max(.3,1-amount*.85));setLayerOpacity(muscleLayer,Math.max(.18,1-amount*.95));setLayerOpacity(tendonLayer,Math.max(.35,1-amount*.65));
}
function updateVisibility(){
 needsRender=true;
 for(const[key,group]of Object.entries(layers))group.visible=visibility[key];
 document.querySelectorAll('[data-layer]').forEach(input=>input.checked=visibility[input.dataset.layer]);
 document.querySelectorAll('[data-preset]').forEach(button=>button.classList.remove('active'));
 const active=Object.keys(visibility).filter(key=>visibility[key]);
 if(active.length===1){const button=document.querySelector('[data-preset="'+active[0]+'"]');if(button)button.classList.add('active');if(active[0]==='skin')document.querySelector('[data-preset="surface"]')?.classList.add('active')}
}
function preset(name){Object.keys(visibility).forEach(key=>visibility[key]=false);if(name==='surface')visibility.skin=true;else if(name==='all')Object.keys(visibility).forEach(key=>visibility[key]=true);else if(visibility[name]!==undefined)visibility[name]=true;updateVisibility()}
function resize(){const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();needsRender=true}addEventListener('resize',resize,{passive:true});
function setView(name){
 const size=bounds?bounds.getSize(new THREE.Vector3()):new THREE.Vector3(.5,1.73,.3),distance=Math.max(size.y*2.08,2.45);
 controls.target.copy(center);
 if(name==='front')camera.position.set(center.x,center.y,center.z+distance);
 else if(name==='back')camera.position.set(center.x,center.y,center.z-distance);
 else if(name==='side')camera.position.set(center.x+distance,center.y,center.z);
 else camera.position.set(center.x+distance*.32,center.y+size.y*.06,center.z+distance*.95);
 camera.lookAt(center);controls.update();document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===name));
}
function partIsVisible(id,mode){return partVisible(id,mode)}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerDown=null;
canvas.addEventListener('pointerdown',event=>pointerDown={x:event.clientX,y:event.clientY});
canvas.addEventListener('pointerup',event=>{
 if(!pointerDown)return;const moved=Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y);pointerDown=null;if(moved>6||!loaded)return;
 const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));raycaster.setFromCamera(pointer,camera);
 const priority=['skin','fat','muscles','tendons','skeleton'],frontLayer=priority.find(key=>visibility[key]&&layers[key].visible),visible=[];
 if(frontLayer)layers[frontLayer].traverse(object=>{if(object.isMesh&&object.visible)visible.push(object)});
 const hits=raycaster.intersectObjects(visible,false);let chosen=null,partId=null;
 for(const hit of hits){const attribute=hit.object.geometry.getAttribute('_part');if(!attribute||!hit.face)continue;const index=Math.round(attribute.getX(hit.face.a)),id=hit.object.userData.partIds?.[index];if(!partIsVisible(id,hit.object.userData.mode))continue;chosen=hit;partId=id;break}
 if(!chosen)return;
 const mesh=chosen.object,part=partId?catalogMap.get(baseId(partId)):null;
 let name=part?englishStructureName(part):(mesh.userData.label||mesh.name||'Anatomical structure');
 if(mesh.userData.layer==='fat')name='Subcutaneous fat · '+name;
 document.getElementById('selectionLayer').textContent=layerLabels[mesh.userData.layer]||'ANATOMY';
 document.getElementById('selectionName').textContent=name;
 document.getElementById('selection').hidden=false;
});
document.querySelectorAll('[data-layer]').forEach(input=>input.addEventListener('change',()=>{visibility[input.dataset.layer]=input.checked;updateVisibility()}));
document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>preset(button.dataset.preset)));
document.getElementById('allLayers').addEventListener('click',()=>preset('all'));
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
document.getElementById('autoRotate').addEventListener('click',event=>{controls.autoRotate=!controls.autoRotate;needsRender=true;event.currentTarget.classList.toggle('active',controls.autoRotate)});
document.getElementById('resetView').addEventListener('click',()=>{controls.autoRotate=false;document.getElementById('autoRotate').classList.remove('active');document.getElementById('explode').value='0';document.getElementById('explodeValue').textContent='0%';setExplode(0);setView('three')});
document.getElementById('explode').addEventListener('input',event=>{document.getElementById('explodeValue').textContent=event.target.value+'%';setExplode(Number(event.target.value))});
document.getElementById('clearSelection').addEventListener('click',()=>document.getElementById('selection').hidden=true);
document.getElementById('creditsButton').addEventListener('click',()=>document.getElementById('credits').showModal());
function setupPanelToggle(selector,id,collapsedLabel){
 const panel=document.querySelector(selector),button=document.getElementById(id);
 // Controls now live below the model in normal document flow; start expanded.
 const sync=()=>{const collapsed=panel.classList.contains('collapsed');button.textContent=collapsed?collapsedLabel:'Hide';button.setAttribute('aria-expanded',String(!collapsed))};
 sync();button.addEventListener('click',()=>{panel.classList.toggle('collapsed');sync()});
}
setupPanelToggle('.layers','toggleLayers','Layers');
setupPanelToggle('.tools','toggleTools','View');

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
  skinLayer=buildLayer(skinGltf.scene,'skin','skin','skin',layers.skin);
  fatLayer=buildFat(skinGltf.scene);
  muscleLayer=buildLayer(muscleGltf.scene,'muscles','muscles','muscle',layers.muscles);
  tendonLayer=buildLayer(muscleGltf.scene,'muscles','tendons','tendon',layers.tendons);
  const skeleton=buildLayer(skeletonGltf.scene,'skeleton','skeleton','skeleton',layers.skeleton);
  bounds=new THREE.Box3().setFromObject(layers.skin);center=bounds.getCenter(new THREE.Vector3());
  setExplode(0);updateVisibility();loaded=true;resize();setView('three');status('Ready · 5 layers');
  window.__anatomyDebug={
   skin:groupStats(layers.skin),fat:groupStats(layers.fat),muscles:groupStats(layers.muscles),tendons:groupStats(layers.tendons),skeleton:groupStats(layers.skeleton),
   skinParts:skinLayer.parts.length,muscleParts:muscleLayer.parts.length,skeletonParts:skeleton.parts.length,
   externalGenitalSkinVisible:skinLayer.state.sensitive.externalGenitalSkin,pubicHairVisible:skinLayer.state.sensitive.pubicHair,
   tendonPartCount:tendonLayer.state.visibleParts.size,muscleVisiblePartCount:muscleLayer.state.visibleParts.size,skeletonVisiblePartCount:skeleton.state.visibleParts.size
  };
 }catch(error){console.error('Five-layer anatomy failed to load:',error);status('Model failed to load · '+(error?.message||'unknown error'),true)}
}
function animate(){requestAnimationFrame(animate);controls.update();if(controls.autoRotate)needsRender=true;if(needsRender){renderer.render(scene,camera);needsRender=false}}
resize();animate();load();