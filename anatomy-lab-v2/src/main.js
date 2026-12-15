import * as THREE from '../../assets/vendor/three/three.module.js';
import { GLTFLoader } from '../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../assets/vendor/meshoptimizer/meshopt_decoder.mjs';
import { OrbitControls } from '../../assets/vendor/three/examples/jsm/controls/OrbitControls.js';

document.documentElement.classList.toggle('embedded-viewer',new URLSearchParams(window.location.search).get('embed')==='1');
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
const layers={underwear:new THREE.Group(),skin:new THREE.Group(),fat:new THREE.Group(),muscles:new THREE.Group(),tendons:new THREE.Group(),skeleton:new THREE.Group()};
Object.values(layers).forEach(group=>scene.add(group));
const layerLabels={underwear:'Underwear',skin:'Naked skin',fat:'Fat',muscles:'Muscle',tendons:'Tendon',skeleton:'Skeletal'};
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
const visibility={underwear:true,skin:false,fat:false,muscles:false,tendons:false,skeleton:false};
// The last explicitly enabled anatomy layer is the picking target. This lets users
// select deep muscles and bones even while the underwear/skin presentation stays visible.
let selectionTarget=null;
const colors={skin:'#e0b49a',hair:'#3b2a20',fat:'#e8c98e',muscle:'#b5473a',tendon:'#e6dcc8',bone:'#e8dcc4',cartilage:'#b9d3e6',disc:'#9fc5e8',tooth:'#f5f1e6'};
let underwearLayer=null,catalogMap=new Map(),center=new THREE.Vector3(0,.86,0),bounds=null,loaded=false,needsRender=true,skinLayer=null,fatLayer=null,muscleLayer=null,skeletonLayer=null,tendonLayer=null,underwearMesh=null,recoveryBaseColors=null,activeSelectionHighlight=null;
controls.addEventListener('change',()=>{needsRender=true});
function status(message,error=false){statusEl.textContent=message;statusEl.classList.toggle('error',error)}
function baseId(id){return id.endsWith('~neutral')?id.slice(0,-8):id}
function hexBytes(hex){const value=parseInt(hex.slice(1),16);return[(value>>16)&255,(value>>8)&255,value&255]}
const RECOVERY_REGION_RULES=[
 ['chest',/pectoral|serratus/i],['shoulders',/deltoid|supraspinatus|infraspinatus|subscapularis|teres_minor|rotator/i],
 ['triceps',/triceps/i],['biceps',/biceps_brachii|brachialis/i],
 ['forearms',/brachioradialis|flexor_carpi|flexor_digitorum|extensor_carpi|extensor_digitorum|pronator|supinator/i],
 ['lats',/latissimus|teres_major/i],['upper-back',/trapezius|rhomboid|levator_scapulae/i],
 ['lower-back',/erector_spinae|longissimus|iliocostalis|quadratus_lumborum/i],
 ['core',/rectus_abdominis|oblique|transversus_abdominis|abdominal|multifidus/i],
 ['glutes',/gluteus/i],['quadriceps',/rectus_femoris|vastus/i],
 ['hamstrings',/biceps_femoris|semitendinosus|semimembranosus/i],['adductors',/adductor/i],
 ['calves',/gastrocnemius|soleus|tibialis_posterior|fibularis/i]
];
function recoveryRegionForPart(id){
 const part=catalogMap.get(baseId(id)),name=String(part?.name||'').toLowerCase().replace(/[- ]/g,'_');
 return RECOVERY_REGION_RULES.find(([,pattern])=>pattern.test(name))?.[0]||null;
}
function applyRecoveryHighlights(enabled,regions=[]){
 const texture=muscleLayer?.state?.texture,data=texture?.image?.data;
 if(!data)return;
 if(!recoveryBaseColors)recoveryBaseColors=new Uint8Array(data);
 if(!enabled){
  data.set(recoveryBaseColors);texture.needsUpdate=true;
  if(window.__anatomyDebug){window.__anatomyDebug.recoveryHighlightsEnabled=false;window.__anatomyDebug.recoveryHighlightedPartCount=0;}
  return;
 }
 const statusByRegion=new Map((Array.isArray(regions)?regions:[]).map(item=>[item.id,item]));
 let mappedParts=0;
 for(let index=0;index<muscleLayer.parts.length;index++){
  const regionId=recoveryRegionForPart(muscleLayer.parts[index]),status=statusByRegion.get(regionId);
  if(regionId)mappedParts++;
  const rgb=hexBytes(status?.color||'#748195'),at=index*4;
  data[at]=rgb[0];data[at+1]=rgb[1];data[at+2]=rgb[2];
 }
 texture.needsUpdate=true;
 if(window.__anatomyDebug){window.__anatomyDebug.recoveryHighlightsEnabled=true;window.__anatomyDebug.recoveryHighlightedPartCount=mappedParts;}
}

function partVisible(id,mode){
 if(!id||id.endsWith('~neutral'))return false;
 const part=catalogMap.get(baseId(id));if(!part)return false;
 if(mode==='underwear')return (part.kind==='skin'||part.kind==='hair')&&id!=='FMA54319'&&id!=='FMA322817';
 if(mode==='skin')return part.kind==='skin'||(part.kind==='hair'&&id!=='FMA54319');
 if(mode==='fat')return part.kind==='skin';
 if(mode==='muscle')return part.kind==='muscle';
 if(mode==='tendon')return part.kind==='tendon'||part.kind==='connective';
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
  if(options.briefs)shader.uniforms.briefs={value:options.briefs};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float _part;\nuniform sampler2D partState;\nflat out int vPart;'+(options.briefs?'\nout vec3 vBriefWorld;':''))
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvPart = int(_part);'+(options.briefs?'\nvBriefWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;':''))
   .replace('#include <project_vertex>','#include <project_vertex>\nvec4 partTexel = texelFetch(partState, ivec2(vPart % 256, vPart / 256), 0);\nif (partTexel.a < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform sampler2D partState;\nflat in int vPart;'+(options.briefs?'\nin vec3 vBriefWorld;\nuniform vec4 briefs;':''))
   .replace('#include <color_fragment>','#include <color_fragment>\nvec4 partTexel = texelFetch(partState, ivec2(vPart % 256, vPart / 256), 0);\ndiffuseColor.rgb = partTexel.rgb;'+(options.briefs?'\nfloat briefX = abs(vBriefWorld.x - briefs.x);\nfloat briefBottom = mix(briefs.z, briefs.z - (briefs.w - briefs.z) * 0.34, smoothstep(0.0, briefs.y, briefX));\nfloat briefMask = step(briefX, briefs.y) * step(briefBottom, vBriefWorld.y) * step(vBriefWorld.y, briefs.w);\nif (briefMask > 0.5) diffuseColor.rgb = vec3(0.035, 0.24, 0.72);':''));
 };
 material.customProgramCacheKey=()=> options.briefs?'optimum-form-skin-painted-blue-briefs-v2':'optimum-form-part-state-v1';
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
 return{meshes,parts:meta.parts,boxes:meta.boxes};
}
function buildLayer(sourceScene,expected,displayLayer,mode,target,options={}){
 const root=sourceScene.clone(true),data=readLayer(root,expected),state=makePartState(data.parts,mode),material=makePartMaterial(state.texture,options),transparentMaterial=makePartMaterial(state.texture,{transparent:true,opacity:1,depthWrite:false,...options});
 for(const mesh of data.meshes){mesh.material=material;mesh.userData.layer=displayLayer;mesh.userData.mode=mode;mesh.userData.partIds=data.parts}
 target.add(root);
 return{root,meshes:data.meshes,parts:data.parts,boxes:data.boxes,state,material,transparentMaterial};
}
function buildGroinSkinBridge(underwearLayer,briefsUniforms){
 const partIndex=underwearLayer.parts.findIndex(id=>baseId(id)==='FMA322817');
 if(partIndex<0)throw new Error('Groin skin reference bounds are missing.');
 const box=underwearLayer.boxes[partIndex];
 if(!Array.isArray(box)||box.length!==6)throw new Error('Groin skin reference bounds are invalid.');
 const min=new THREE.Vector3(box[0],box[1],box[2]),max=new THREE.Vector3(box[3],box[4],box[5]);
 const size=max.clone().sub(min),center=min.clone().add(max).multiplyScalar(.5);
 if(size.x<=0||size.y<=0||size.z<=0)throw new Error('Groin skin reference bounds are empty.');
 // A smooth, skin-toned bridge occupies the opening left by the hidden external
 // genital skin. It is derived from that region's bounds, expanded toward the
 // medial thighs, and remains part of the underwear presentation only.
 const geometry=new THREE.SphereGeometry(1,48,32);
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:colors.skin,roughness:.78,metalness:0,side:THREE.DoubleSide}));
 mesh.name='Groin skin continuity bridge';
 mesh.position.copy(center);
 mesh.scale.set(size.x*.78,size.y*.78,Math.max(size.z*.48,.012));
 mesh.userData.layer='underwear';mesh.userData.mode='underwear';mesh.userData.skinBridge=true;
 mesh.material.onBeforeCompile=shader=>{
  shader.uniforms.briefs={value:briefsUniforms};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\\nout vec3 vBriefWorld;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\\nvBriefWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\\nin vec3 vBriefWorld;\\nuniform vec4 briefs;')
   .replace('#include <color_fragment>','#include <color_fragment>\\nfloat briefX=abs(vBriefWorld.x-briefs.x);\\nfloat briefBottom=mix(briefs.z,briefs.z-(briefs.w-briefs.z)*.34,smoothstep(0.0,briefs.y,briefX));\\nfloat briefMask=step(briefX,briefs.y)*step(briefBottom,vBriefWorld.y)*step(vBriefWorld.y,briefs.w);\\nif(briefMask>.5)diffuseColor.rgb=vec3(0.035,0.24,0.72);');
 };
 mesh.material.customProgramCacheKey=()=>'optimum-form-groin-skin-bridge-blue-briefs-v1';
 layers.underwear.add(mesh);
 return mesh;
}
function buildFat(sourceScene){
 const root=sourceScene.clone(true),data=readLayer(root,'skin'),state=makePartState(data.parts,'fat'),material=makePartMaterial(state.texture),transparentMaterial=makePartMaterial(state.texture,{transparent:true,opacity:1,depthWrite:false});
 for(const mesh of data.meshes){mesh.material=material;mesh.userData.layer='fat';mesh.userData.mode='fat';mesh.userData.partIds=data.parts;mesh.userData.label='Subcutaneous fat (illustrative shell)'}
 layers.fat.add(root);
 return{root,meshes:data.meshes,parts:data.parts,state,material,transparentMaterial};
}
function decodeOctNormal(packed){
 const signed=value=>{const byte=value&255;return byte>127?byte-256:byte};
 let x=signed(packed)/127,y=signed((packed>>>8)&255)/127,z=1-Math.abs(x)-Math.abs(y);
 if(z<0){const oldX=x,oldY=y;x=(1-Math.abs(oldY))*(oldX>=0?1:-1);y=(1-Math.abs(oldX))*(oldY>=0?1:-1)}
 const length=Math.hypot(x,y,z)||1;return[x/length,y/length,z/length];
}
async function buildConnectiveLayer(manifest,buffer,target,referenceLayer){
 const chunk=manifest.chunks?.find(item=>item.name==='02_ligaments');
 if(!chunk||buffer.byteLength!==chunk.bytes)throw new Error('Connective-tissue chunk size does not match its manifest.');
 const bytes=new Uint8Array(buffer);
 if(bytes.byteLength<16)throw new Error('Connective-tissue chunk is truncated.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const vertexCount=view.getUint32(0,true),indexCount=view.getUint32(4,true),vertexBytes=view.getUint32(8,true),indexBytes=view.getUint32(12,true);
 if(16+vertexBytes+indexBytes!==bytes.byteLength)throw new Error('Connective-tissue chunk has invalid buffer lengths.');
 await MeshoptDecoder.ready;
 const decodedVertices=new Uint8Array(vertexCount*20);
 MeshoptDecoder.decodeVertexBuffer(decodedVertices,vertexCount,20,bytes.subarray(16,16+vertexBytes));
 const decodedIndices=new Uint32Array(indexCount);
 MeshoptDecoder.decodeIndexBuffer(new Uint8Array(decodedIndices.buffer),indexCount,4,bytes.subarray(16+vertexBytes));
 const packed=new Uint16Array(decodedVertices.buffer,decodedVertices.byteOffset,decodedVertices.byteLength/2);
 const qmin=manifest.qmin,qscale=manifest.qscale;
 const pattern=/tendon|tendinous|aponeurosis|retinaculum|fascia|ligament|iliotibial tract|linea alba|interosseous membrane/i;
 const selected=manifest.pieces.map((part,index)=>({part,index})).filter(({part})=>part.s==='ligaments'&&pattern.test(part.en||''));
 if(selected.length<35)throw new Error('Connective-tissue inventory is unexpectedly small ('+selected.length+').');
 const selectedByIndex=new Map(selected.map(entry=>[entry.index,entry.part]));
 const fmaCounts=new Map();for(const {part} of selected)if(part.fma)fmaCounts.set(part.fma,(fmaCounts.get(part.fma)||0)+1);
 const referenceIndexById=new Map(referenceLayer.parts.map((id,index)=>[id,index]));
 const alignmentSamples=[];
 for(const {part} of selected){
  if(!part.fma||fmaCounts.get(part.fma)!==1)continue;
  const referenceIndex=referenceIndexById.get(part.fma),referenceBox=referenceIndex===undefined?null:referenceLayer.boxes[referenceIndex];
  if(!Array.isArray(referenceBox)||referenceBox.length!==6)continue;
  const sourceBox=part.bM;if(!Array.isArray(sourceBox)||sourceBox.length!==6)continue;
  const delta=[0,1,2].map(axis=>(referenceBox[axis]+referenceBox[axis+3]-((sourceBox[axis]+sourceBox[axis+3])*.001))/2);
  alignmentSamples.push({name:part.en,delta});
 }
 if(alignmentSamples.length<3)throw new Error('Not enough shared tendon landmarks to align the connective-tissue model.');
 const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)]};
 const alignment=[0,1,2].map(axis=>median(alignmentSamples.map(sample=>sample.delta[axis])));
 for(let axis=0;axis<3;axis++){
  const values=alignmentSamples.map(sample=>sample.delta[axis]);
  if(Math.max(...values)-Math.min(...values)>.005)throw new Error('Shared anatomy landmarks disagree on connective-tissue alignment.');
 }
 const trianglesByPart=new Map(selected.map(entry=>[entry.index,[]]));
 for(let i=0;i<decodedIndices.length;i+=3){
  const a=decodedIndices[i],b=decodedIndices[i+1],d=decodedIndices[i+2],partIndex=packed[a*10+3];
  if(!selectedByIndex.has(partIndex))continue;
  if(packed[b*10+3]!==partIndex||packed[d*10+3]!==partIndex)throw new Error('A connective-tissue triangle crosses anatomical part boundaries.');
  const triangles=trianglesByPart.get(partIndex);triangles.push(a,b,d);
 }
 const material=new THREE.MeshStandardMaterial({color:colors.tendon,roughness:.78,metalness:0,side:THREE.DoubleSide});
 const transparentMaterial=material.clone();transparentMaterial.transparent=true;transparentMaterial.opacity=1;transparentMaterial.depthWrite=false;
 const meshes=[],visibleParts=new Set(),partIds=[];
 for(const {part,index} of selected){
  const sourceTriangles=trianglesByPart.get(index);
  if(!sourceTriangles?.length)continue;
  const vertexMap=new Map(),positions=[],normals=[],localIndices=[];
  for(const globalIndex of sourceTriangles){
   let localIndex=vertexMap.get(globalIndex);
   if(localIndex===undefined){
    localIndex=vertexMap.size;vertexMap.set(globalIndex,localIndex);
    const offset=globalIndex*10;
    positions.push((qmin[0]+packed[offset]*qscale[0])*.001+alignment[0],(qmin[1]+packed[offset+1]*qscale[1])*.001+alignment[1],(qmin[2]+packed[offset+2]*qscale[2])*.001+alignment[2]);
    normals.push(...decodeOctNormal(packed[offset+8]));
   }
   localIndices.push(localIndex);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setIndex(localIndices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const partId=String(part.id),mesh=new THREE.Mesh(geometry,material);
  mesh.name=part.en;mesh.userData.layer='tendons';mesh.userData.mode='tendon';mesh.userData.partId=partId;mesh.userData.partIds=[partId];mesh.userData.sourceType=part.k==='proc'?'schematic':'source';
  target.add(mesh);meshes.push(mesh);visibleParts.add(partId);partIds.push(partId);
  catalogMap.set(partId,{id:partId,name:part.en,system:'connective',kind:'connective',side:'midline',region:'',sourceType:mesh.userData.sourceType});
 }
 if(meshes.length!==selected.length)throw new Error('Not every selected connective-tissue structure had renderable geometry ('+meshes.length+'/'+selected.length+').');
 return{root:target,meshes,parts:partIds,state:{visibleParts,sensitive:{}},material,transparentMaterial,sourceCount:selected.filter(entry=>entry.part.k!=='proc').length,schematicCount:selected.filter(entry=>entry.part.k==='proc').length,alignment,alignmentLandmarks:alignmentSamples};
}
function anatomyNameKey(name,sideHint=''){
 let value=String(name||'').trim(),side=String(sideHint||'').toLowerCase();
 const suffix=value.match(/\.([lr])$/i);
 if(suffix){side=suffix[1].toLowerCase()==='l'?'left':'right';value=value.slice(0,-2)}
 value=value.replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
 if(side==='left'||side==='right'){value=value.replace(/^(left|right)\s+/,'');return side+' '+value}
 return value;
}
function anatomyDisplayName(name,side){
 const base=String(name||'').replace(/\.[lr]$/i,'').trim();
 return side==='left'||side==='right'?(side[0].toUpperCase()+side.slice(1)+' '+base):base;
}
function getChunkMesh(sourceScene,label){
 sourceScene.updateMatrixWorld(true);
 const meshes=[];sourceScene.traverse(object=>{if(object.isMesh)meshes.push(object)});
 if(meshes.length!==1)throw new Error(label+' GLB must contain one merged mesh; found '+meshes.length+'.');
 const mesh=meshes[0],ids=mesh.geometry?.getAttribute('_id');
 if(!mesh.geometry?.getAttribute('position')||!ids||ids.itemSize!==2)throw new Error(label+' GLB is missing its two-component per-structure _ID attribute.');
 return mesh;
}
function collectChunkPartBounds(mesh,meshStart,meshCount){
 const geometry=mesh.geometry,positions=geometry.getAttribute('position'),ids=geometry.getAttribute('_id'),boxes=new Map(),point=new THREE.Vector3();
 const end=meshStart+meshCount;
 for(let index=0;index<positions.count;index++){
  const partIndex=Math.round(ids.getX(index));
  if(partIndex<meshStart||partIndex>=end)continue;
  point.fromBufferAttribute(positions,index).applyMatrix4(mesh.matrixWorld);
  let box=boxes.get(partIndex);
  if(!box){box=new THREE.Box3().makeEmpty();boxes.set(partIndex,box)}
  box.expandByPoint(point);
 }
 return boxes;
}
function fitZAnatomyRegistration(samples){
 const sourceCenter=[0,1,2].map(axis=>samples.reduce((sum,sample)=>sum+sample.sourceCenter[axis],0)/samples.length);
 const targetCenter=[0,1,2].map(axis=>samples.reduce((sum,sample)=>sum+sample.referenceCenter[axis],0)/samples.length);
 const covariance=[[0,0,0],[0,0,0],[0,0,0]];
 for(const sample of samples)for(let row=0;row<3;row++)for(let column=0;column<3;column++)covariance[row][column]+=(sample.sourceCenter[row]-sourceCenter[row])*(sample.referenceCenter[column]-targetCenter[column]);
 const [[Sxx,Sxy,Sxz],[Syx,Syy,Syz],[Szx,Szy,Szz]]=covariance;
 const N=[
  [Sxx+Syy+Szz,Syz-Szy,Szx-Sxz,Sxy-Syx],
  [Syz-Szy,Sxx-Syy-Szz,Sxy+Syx,Szx+Sxz],
  [Szx-Sxz,Sxy+Syx,-Sxx+Syy-Szz,Syz+Szy],
  [Sxy-Syx,Szx+Sxz,Syz+Szy,-Sxx-Syy+Szz]
 ];
 const shift=Math.max(1,...N.flat().map(value=>Math.abs(value)))*4;
 let quaternion=[1,0,0,0];
 for(let iteration=0;iteration<100;iteration++){
  const next=N.map((row,index)=>row.reduce((sum,value,column)=>sum+(value+(index===column?shift:0))*quaternion[column],0));
  const length=Math.hypot(...next);
  if(!length)throw new Error('Z-Anatomy registration could not solve its bone landmarks.');
  for(let index=0;index<4;index++)next[index]/=length;
  if(next.reduce((sum,value,index)=>sum+value*quaternion[index],0)<0)for(let index=0;index<4;index++)next[index]*=-1;
  const change=Math.hypot(...next.map((value,index)=>value-quaternion[index]));
  quaternion=next;
  if(change<1e-12)break;
 }
 const[w,x,y,z]=quaternion;
 const rotate=point=>[
  (1-2*(y*y+z*z))*point[0]+2*(x*y-z*w)*point[1]+2*(x*z+y*w)*point[2],
  2*(x*y+z*w)*point[0]+(1-2*(x*x+z*z))*point[1]+2*(y*z-x*w)*point[2],
  2*(x*z-y*w)*point[0]+2*(y*z+x*w)*point[1]+(1-2*(x*x+y*y))*point[2]
 ];
 let numerator=0,denominator=0;
 for(const sample of samples){
  const source=sample.sourceCenter.map((value,index)=>value-sourceCenter[index]);
  const target=sample.referenceCenter.map((value,index)=>value-targetCenter[index]);
  const rotated=rotate(source);
  numerator+=target.reduce((sum,value,index)=>sum+value*rotated[index],0);
  denominator+=source.reduce((sum,value)=>sum+value*value,0);
 }
 const scale=numerator/denominator;
 if(!Number.isFinite(scale)||scale<.95||scale>1.05)throw new Error('Z-Anatomy registration requires an unsafe uniform scale of '+scale.toFixed(4)+'.');
 const rotatedCenter=rotate(sourceCenter);
 const translation=targetCenter.map((value,index)=>value-scale*rotatedCenter[index]);
 const fitted=samples.map(sample=>{
  const rotated=rotate(sample.sourceCenter).map(value=>value*scale);
  const predicted=rotated.map((value,index)=>value+translation[index]);
  const residual=sample.referenceCenter.map((value,index)=>value-predicted[index]);
  return{name:sample.name,partId:sample.partId,residualMm:Math.hypot(...residual)*1000};
 });
 const residual=Math.max(...fitted.map(sample=>sample.residualMm));
 const rotationDegrees=2*Math.acos(Math.min(1,Math.abs(w)))*180/Math.PI;
 const transformMatrix=new THREE.Matrix4().compose(new THREE.Vector3(...translation),new THREE.Quaternion(x,y,z,w),new THREE.Vector3(scale,scale,scale));
 if(residual>15){const detail=fitted.map(sample=>sample.name+':'+sample.residualMm.toFixed(1)+' mm').join('; ');throw new Error('Z-Anatomy bone registration residual is '+residual.toFixed(1)+' mm after rigid/scale fitting. Per-bone residuals: '+detail);}
 return{transformMatrix,alignment:translation,alignmentScale:scale,alignmentRotationDegrees:rotationDegrees,alignmentLandmarks:fitted,alignmentResidualMm:residual};
}
function alignZAnatomyBones(bonesScene,referenceLayer,catalog){
 const mesh=getChunkMesh(bonesScene,'Z-Anatomy alignment-bone');
 const boxes=collectChunkPartBounds(mesh,catalog.alignmentChunk.meshStart,catalog.alignmentChunk.meshCount);
 const referenceIndexById=new Map(referenceLayer.parts.map((id,index)=>[id,index]));
 const currentBoneByName=new Map();
 for(const[id,part]of catalogMap){
  if(part.kind!=='bone')continue;
  const key=anatomyNameKey(part.name,part.side);
  if(key&&!currentBoneByName.has(key))currentBoneByName.set(key,id);
 }
 const samples=[];
 for(const bone of catalog.alignmentBones){
  const id=currentBoneByName.get(anatomyNameKey(bone.name,bone.side));
  if(!id)continue;
  const sourceBox=boxes.get(catalog.alignmentChunk.meshStart+bone.meshIndex);
  const referenceIndex=referenceIndexById.get(id),referenceBox=referenceIndex===undefined?null:referenceLayer.boxes[referenceIndex];
  if(!sourceBox||!Array.isArray(referenceBox)||referenceBox.length!==6)continue;
  const sourceCenter=sourceBox.getCenter(new THREE.Vector3()).toArray();
  const referenceCenter=new THREE.Vector3((referenceBox[0]+referenceBox[3])/2,(referenceBox[1]+referenceBox[4])/2,(referenceBox[2]+referenceBox[5])/2).toArray();
  samples.push({name:bone.name,partId:id,sourceCenter,referenceCenter});
 }
 if(samples.length<6)throw new Error('Not enough shared lower-limb bone landmarks to align the supplemental connective-tissue model ('+samples.length+').');
 return fitZAnatomyRegistration(samples);
}
function addZAnatomyConnectiveLayer(jointsScene,bonesScene,catalog,layer,referenceLayer){
 const registration=alignZAnatomyBones(bonesScene,referenceLayer,catalog);
 const sourceMesh=getChunkMesh(jointsScene,'Z-Anatomy connective');
 const geometry=sourceMesh.geometry,positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),ids=geometry.getAttribute('_id'),sourceIndex=geometry.getIndex();
 const selectedByIndex=new Map(catalog.structures.map(structure=>[catalog.jointsChunk.meshStart+structure.meshIndex,structure]));
 const trianglesByIndex=new Map([...selectedByIndex.keys()].map(index=>[index,[]]));
 const elementCount=sourceIndex?sourceIndex.count:positions.count;
 if(elementCount%3!==0)throw new Error('Z-Anatomy connective chunk has an incomplete triangle.');
 for(let offset=0;offset<elementCount;offset+=3){
  const a=sourceIndex?Math.round(sourceIndex.getX(offset)):offset;
  const b=sourceIndex?Math.round(sourceIndex.getX(offset+1)):offset+1;
  const d=sourceIndex?Math.round(sourceIndex.getX(offset+2)):offset+2;
  const partIndex=Math.round(ids.getX(a));
  if(!selectedByIndex.has(partIndex))continue;
  if(Math.round(ids.getX(b))!==partIndex||Math.round(ids.getX(d))!==partIndex)throw new Error('A Z-Anatomy connective triangle crosses structure boundaries.');
  trianglesByIndex.get(partIndex).push(a,b,d);
 }
 const existingNames=new Set(layer.parts.map(id=>{const part=catalogMap.get(id);return anatomyNameKey(part?.name,part?.side)}));
 const sourceWorldMatrix=new THREE.Matrix4().multiplyMatrices(registration.transformMatrix,sourceMesh.matrixWorld);
 const normalMatrix=new THREE.Matrix3().getNormalMatrix(sourceWorldMatrix);
 const addedIds=new Set(),addedMeshes=[];
 for(const structure of catalog.structures){
  const partIndex=catalog.jointsChunk.meshStart+structure.meshIndex,sourceTriangles=trianglesByIndex.get(partIndex);
  if(!sourceTriangles?.length)throw new Error('Z-Anatomy connective structure has no triangles: '+structure.name+'.');
  const key=anatomyNameKey(structure.name,structure.side);
  if(existingNames.has(key))continue;
  const vertexMap=new Map(),vertices=[],normalValues=[],localIndices=[];
  for(const globalIndex of sourceTriangles){
   let localIndex=vertexMap.get(globalIndex);
   if(localIndex===undefined){
    localIndex=vertexMap.size;vertexMap.set(globalIndex,localIndex);
    const point=new THREE.Vector3().fromBufferAttribute(positions,globalIndex).applyMatrix4(sourceWorldMatrix);
    vertices.push(point.x,point.y,point.z);
    if(normals){
     const normal=new THREE.Vector3().fromBufferAttribute(normals,globalIndex).applyMatrix3(normalMatrix).normalize();
     normalValues.push(normal.x,normal.y,normal.z);
    }
   }
   localIndices.push(localIndex);
  }
  const partGeometry=new THREE.BufferGeometry();
  partGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  if(normalValues.length===vertices.length)partGeometry.setAttribute('normal',new THREE.Float32BufferAttribute(normalValues,3));
  partGeometry.setIndex(localIndices);
  if(normalValues.length!==vertices.length)partGeometry.computeVertexNormals();
  partGeometry.computeBoundingBox();partGeometry.computeBoundingSphere();
  const id=structure.id,name=anatomyDisplayName(structure.name,structure.side),mesh=new THREE.Mesh(partGeometry,layer.material);
  mesh.name=name;mesh.userData.layer='tendons';mesh.userData.mode='tendon';mesh.userData.partId=id;mesh.userData.partIds=[id];mesh.userData.sourceType='source';
  layer.root.add(mesh);layer.meshes.push(mesh);layer.parts.push(id);layer.state.visibleParts.add(id);addedIds.add(id);addedMeshes.push(mesh);
  catalogMap.set(id,{id,name,system:'connective',kind:'connective',side:structure.side||'midline',region:/sacro|pubic|iliolumbar|obturator|inguinal/i.test(name)?'Pelvis':'Lower limb',sourceType:'source',sourceLicense:'CC BY-SA 4.0'});
 }
 layer.sourceCount+=addedIds.size;
 layer.zAnatomySourceCount=addedIds.size;
 layer.zAnatomyPelvicNames=catalog.pelvicStructureNames.filter(name=>catalog.structures.some(structure=>structure.name===name&&addedIds.has(structure.id))).map(name=>{
  const structure=catalog.structures.find(item=>item.name===name);
  return anatomyDisplayName(name,structure?.side);
 });
 layer.zAnatomyRegistration=registration;
 for(const source of [sourceMesh]){
  source.geometry?.dispose();
  if(Array.isArray(source.material))source.material.forEach(material=>material.dispose());else source.material?.dispose();
 }
 const boneMesh=getChunkMesh(bonesScene,'Z-Anatomy alignment-bone');
 boneMesh.geometry?.dispose();
 if(Array.isArray(boneMesh.material))boneMesh.material.forEach(material=>material.dispose());else boneMesh.material?.dispose();
 return{partCount:addedIds.size,pelvicNames:layer.zAnatomyPelvicNames,alignment:registration.alignment,alignmentScale:registration.alignmentScale,alignmentRotationDegrees:registration.alignmentRotationDegrees,alignmentResidualMm:registration.alignmentResidualMm,alignmentLandmarks:registration.alignmentLandmarks};
}
function groupStats(group){const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());let meshes=0,vertices=0;group.traverse(object=>{if(object.isMesh){meshes++;vertices+=object.geometry?.attributes?.position?.count||0}});return{meshes,vertices,min:box.min.toArray(),max:box.max.toArray(),size:size.toArray()}}
function setExplode(value){
 needsRender=true;
 const amount=value/100,f={underwear:1,skin:1+amount*.10,fat:.993+amount*.06,muscles:1+amount*.02,tendons:1+amount*.02,skeleton:1-amount*.06};
 for(const[key,group]of Object.entries(layers)){const scale=f[key];group.scale.setScalar(scale);group.position.set(center.x*(1-scale),center.y*(1-scale),center.z*(1-scale))}
 const setLayerOpacity=(layer,opacity)=>{if(!layer)return;layer.transparentMaterial.opacity=opacity;const material=amount>.01?layer.transparentMaterial:layer.material;for(const mesh of layer.meshes)mesh.material=material};
 setLayerOpacity(skinLayer,Math.max(.2,1-amount));setLayerOpacity(fatLayer,Math.max(.3,1-amount*.85));setLayerOpacity(muscleLayer,Math.max(.18,1-amount*.95));setLayerOpacity(tendonLayer,Math.max(.35,1-amount*.65));
}
window.addEventListener('message',event=>{
 if(event.origin!==window.location.origin||event.source!==window.parent)return;
 const message=event.data;
 if(message?.type==='optimum-anatomy-recovery-highlights')applyRecoveryHighlights(Boolean(message.enabled),message.regions||[]);
 if(message?.type==='optimum-anatomy-reset-view')document.getElementById('resetView')?.click();
 if(message?.type==='optimum-anatomy-layer-toggle'&&visibility[message.layer]!==undefined){
  lastPickAt=-Infinity;
  const layer=message.layer;visibility[layer]=Boolean(message.enabled);
  if(layer==='underwear'&&message.enabled)visibility.skin=false;
  if(layer==='skin'&&message.enabled)visibility.underwear=false;
  if(message.enabled&&layer!=='underwear')selectionTarget=layer;
  else if(!message.enabled&&selectionTarget===layer)selectionTarget=['muscles','skeleton','tendons','fat','skin'].find(key=>visibility[key])||null;
  updateVisibility();
 }
 if(message?.type==='optimum-anatomy-show-all-layers')preset('all');
 if(message?.type==='optimum-anatomy-set-view'&&['three','front','back','side'].includes(message.view))setView(message.view);
 if(message?.type==='optimum-anatomy-auto-rotate'){
  controls.autoRotate=Boolean(message.enabled);needsRender=true;
  document.getElementById('autoRotate')?.classList.toggle('active',controls.autoRotate);
 }
 if(message?.type==='optimum-anatomy-explode'){
  const value=Math.max(0,Math.min(100,Number(message.value)||0));
  document.getElementById('explode').value=String(value);
  document.getElementById('explodeValue').textContent=value+'%';setExplode(value);
 }
});
function updateVisibility(){
 needsRender=true;
 for(const[key,group]of Object.entries(layers))group.visible=Boolean(visibility[key]);
 document.querySelectorAll('[data-layer]').forEach(input=>input.checked=visibility[input.dataset.layer]);
 document.querySelectorAll('[data-preset]').forEach(button=>button.classList.remove('active'));
 const active=Object.keys(visibility).filter(key=>visibility[key]);
 if(active.length===1){const button=document.querySelector('[data-preset="'+active[0]+'"]');if(button)button.classList.add('active');if(active[0]==='skin')document.querySelector('[data-preset="surface"]')?.classList.add('active')}
}
function preset(name){lastPickAt=-Infinity;Object.keys(visibility).forEach(key=>visibility[key]=false);if(name==='all'){Object.keys(visibility).forEach(key=>visibility[key]=true);selectionTarget='muscles'}else if(visibility[name]!==undefined){visibility[name]=true;selectionTarget=name==='underwear'?null:name}updateVisibility()}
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
function clearSelectionHighlight(){
 if(!activeSelectionHighlight)return;
 const {texture,index,rgba}=activeSelectionHighlight,data=texture?.image?.data;
 if(data&&index>=0){const at=index*4;data.set(rgba,at);texture.needsUpdate=true}
 activeSelectionHighlight=null;needsRender=true;
}
function highlightSelectedPart(mesh,partId){
 clearSelectionHighlight();
 const layer=mesh?.userData?.layer==='muscles'?muscleLayer:mesh?.userData?.layer==='skeleton'?skeletonLayer:null;
 if(!layer?.state?.texture||!Array.isArray(mesh.userData.partIds))return;
 const index=mesh.userData.partIds.indexOf(partId);
 if(index<0)return;
 const texture=layer.state.texture,data=texture.image.data,at=index*4;
 activeSelectionHighlight={texture,index,rgba:Array.from(data.slice(at,at+4))};
 data[at]=38;data[at+1]=145;data[at+2]=255;data[at+3]=255;
 texture.needsUpdate=true;needsRender=true;
}
function reportPick(detail){
 if(window.__anatomyDebug)window.__anatomyDebug.lastPick=detail;
 if(window.parent!==window)window.parent.postMessage({type:'optimum-anatomy-pick-debug',detail},window.location.origin);
}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerDown=null,touchDown=null,lastPickAt=-Infinity;
// Capture the initial contact at the window level, before OrbitControls can
// capture or retarget the pointer inside iOS's embedded standalone viewer.
window.addEventListener('pointerdown',event=>{
 if(event.isPrimary===false)return;
 const rect=canvas.getBoundingClientRect();
 if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
 pointerDown={x:event.clientX,y:event.clientY,pointerId:event.pointerId};
 // Defer selection until release so a drag/rotation never changes the active layer.
},true);
function selectAnatomyAt(clientX,clientY){
 lastPickAt=performance.now();
 if(!loaded){reportPick({selected:null,reason:'Model is not loaded yet',loaded:false,clientX,clientY});return}
 let target=selectionTarget;
 // Never change layers as a side effect of touching the model. A selectable
 // layer must be chosen explicitly with the layer controls first.
 if(!visibility[target]||!layers[target].visible){
  reportPick({target:target||null,hitCount:0,selected:null,reason:'No selectable layer is active',loaded,clientX,clientY});
  return;
 }
 const rect=canvas.getBoundingClientRect();
 if(!rect.width||!rect.height)return;
 pointer.set((clientX-rect.left)/rect.width*2-1,-((clientY-rect.top)/rect.height*2-1));
 raycaster.setFromCamera(pointer,camera);
 const visible=[];
 layers[target].traverse(object=>{
  if(object.isMesh&&object.visible){
   object.updateWorldMatrix(true,false);
   visible.push(object);
  }
 });
 const hits=raycaster.intersectObjects(visible,false);
 let chosen=null,partId=null;
 for(const hit of hits){
  const mesh=hit.object,attribute=mesh.geometry.getAttribute('_part');
  if(!hit.face)continue;
  const index=attribute?Math.round(attribute.getX(hit.face.a)):0;
  const id=mesh.userData.partId||mesh.userData.partIds?.[index];
  if(!id||!partIsVisible(id,mesh.userData.mode))continue;
  chosen=hit;partId=id;break;
 }
 if(!chosen){
  reportPick({target,hitCount:hits.length,meshCount:visible.length,selected:null,reason:'No selectable anatomy mesh intersected',loaded,clientX,clientY,canvas:{left:rect.left,top:rect.top,width:rect.width,height:rect.height}});
  return;
 }
 const mesh=chosen.object,part=partId?catalogMap.get(baseId(partId)):null;
 let name=part?englishStructureName(part):(mesh.userData.label||mesh.name||'Anatomical structure');
 if(mesh.userData.layer==='fat')name='Subcutaneous fat · '+name;
 if(part?.sourceType==='schematic')name+=' · schematic reconstruction';
 highlightSelectedPart(mesh,partId);
 document.getElementById('selectionLayer').textContent=layerLabels[mesh.userData.layer]||'ANATOMY';
 document.getElementById('selectionName').textContent=name;
 document.getElementById('selection').hidden=false;
 reportPick({target,hitCount:hits.length,selected:{id:partId,name,kind:part?.kind||mesh.userData.mode||'structure',layer:mesh.userData.layer||''},loaded,clientX,clientY,mesh:mesh.name||'anatomy mesh'});
 if(window.parent!==window){
  const selected={id:partId,name,kind:part?.kind||mesh.userData.mode||'structure',system:part?.system||'',region:part?.region||'',side:part?.side||'',layer:mesh.userData.layer||'',sourceType:part?.sourceType||mesh.userData.sourceType||'source'};
  window.parent.postMessage({type:'optimum-anatomy-selection',structure:selected},window.location.origin);
 }
}
// Listen at window capture level: iOS can retarget a touch's pointerup after
// OrbitControls captures the pointer, so a canvas-only pointerup can be missed.
window.addEventListener('pointerup',event=>{
 if(!pointerDown)return;
 const down=pointerDown;pointerDown=null;
 if(down.pointerId!==undefined&&event.pointerId!==down.pointerId)return;
 if(Math.hypot(event.clientX-down.x,event.clientY-down.y)>12)return;
 const rect=canvas.getBoundingClientRect();
 if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
 if(performance.now()-lastPickAt<500)return;
 selectAnatomyAt(event.clientX,event.clientY);
},true);
window.addEventListener('pointercancel',()=>{pointerDown=null},true);
// iOS standalone Safari can occasionally lose the pointerup/click sequence
// when OrbitControls captures a touch. Keep a native touch fallback as well.
// Also capture native touchstart globally. Some iOS WebKit versions retarget
// touch sequences inside an iframe, so relying on a canvas-bubble listener is
// not sufficient for the first contact.
window.addEventListener('touchstart',event=>{
 if(event.touches.length!==1){touchDown=null;return}
 const touch=event.touches[0],rect=canvas.getBoundingClientRect();
 if(touch.clientX<rect.left||touch.clientX>rect.right||touch.clientY<rect.top||touch.clientY>rect.bottom){touchDown=null;return}
 touchDown={x:touch.clientX,y:touch.clientY};
 // Wait for touchend; touchstart may become a rotation gesture.
},true);
window.addEventListener('touchend',event=>{
 if(!touchDown)return;
 const down=touchDown;touchDown=null;
 const touch=event.changedTouches[0];
 if(!touch||Math.hypot(touch.clientX-down.x,touch.clientY-down.y)>12)return;
 const rect=canvas.getBoundingClientRect();
 if(touch.clientX<rect.left||touch.clientX>rect.right||touch.clientY<rect.top||touch.clientY>rect.bottom)return;
 if(performance.now()-lastPickAt<500)return;
 selectAnatomyAt(touch.clientX,touch.clientY);
},true);
window.addEventListener('touchcancel',()=>{touchDown=null},true);
// Safari/iOS may synthesize a click even when pointer capture retargets or
// cancels the original pointer sequence. Use that tap as a fallback, while
// suppressing duplicate picks when pointerup or touchend already handled it.
canvas.addEventListener('click',event=>{
 if(performance.now()-lastPickAt<500)return;
 pointerDown=null;touchDown=null;
 selectAnatomyAt(event.clientX,event.clientY);
},true);
document.querySelectorAll('[data-layer]').forEach(input=>input.addEventListener('change',()=>{lastPickAt=-Infinity;const layer=input.dataset.layer;visibility[layer]=input.checked;if(layer==='underwear'&&input.checked)visibility.skin=false;if(layer==='skin'&&input.checked)visibility.underwear=false;if(input.checked&&layer!=='underwear')selectionTarget=layer;else if(!input.checked&&selectionTarget===layer)selectionTarget=['muscles','skeleton','tendons','fat','skin'].find(key=>visibility[key])||null;updateVisibility()}));
document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>preset(button.dataset.preset)));
document.getElementById('allLayers').addEventListener('click',()=>preset('all'));
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
document.getElementById('autoRotate').addEventListener('click',event=>{controls.autoRotate=!controls.autoRotate;needsRender=true;event.currentTarget.classList.toggle('active',controls.autoRotate)});
document.getElementById('resetView').addEventListener('click',()=>{controls.autoRotate=false;document.getElementById('autoRotate').classList.remove('active');document.getElementById('explode').value='0';document.getElementById('explodeValue').textContent='0%';setExplode(0);setView('three')});
document.getElementById('explode').addEventListener('input',event=>{document.getElementById('explodeValue').textContent=event.target.value+'%';setExplode(Number(event.target.value))});
document.getElementById('clearSelection').addEventListener('click',()=>{clearSelectionHighlight();document.getElementById('selection').hidden=true});
document.getElementById('creditsButton').addEventListener('click',()=>document.getElementById('credits').showModal());
function setupPanelToggle(selector,id,collapsedLabel){
 const panel=document.querySelector(selector),button=document.getElementById(id);
 // Controls now live below the model in normal document flow; start expanded.
 const sync=()=>{const collapsed=panel.classList.contains('collapsed');button.textContent=collapsed?collapsedLabel:'Hide';button.setAttribute('aria-expanded',String(!collapsed))};
 sync();button.addEventListener('click',()=>{panel.classList.toggle('collapsed');sync()});
}

setupPanelToggle('.tools','toggleTools','View');

async function load(){
 try{
  status('Loading coordinated male anatomy…');
  const base=new URL('../../assets/anatomy/',import.meta.url).href;
  const atlasBase=new URL('../../assets/anatomy-atlas/data/',import.meta.url).href;
  const zAnatomyBase=new URL('../../assets/anatomy-atlas/z-anatomy/',import.meta.url).href;
  const [catalogResponse,skinGltf,muscleGltf,skeletonGltf,connectiveManifestResponse,connectiveChunkResponse,zCatalogResponse,zJointsGltf,zBonesGltf]=await Promise.all([
   fetch(base+'catalog.json'),loader.loadAsync(base+'body-skin.glb'),loader.loadAsync(base+'body-muscles.glb'),loader.loadAsync(base+'body-skeleton.glb'),fetch(atlasBase+'manifest.json'),fetch(atlasBase+'02_ligaments.bin'),fetch(zAnatomyBase+'connective-catalog.json'),loader.loadAsync(zAnatomyBase+'joints_of_lower_limb.glb'),loader.loadAsync(zAnatomyBase+'bones_of_lower_limb.glb')
  ]);
  if(!catalogResponse.ok)throw new Error('Part catalog request failed: HTTP '+catalogResponse.status);
  if(!connectiveManifestResponse.ok)throw new Error('Connective-tissue manifest request failed: HTTP '+connectiveManifestResponse.status);
  if(!connectiveChunkResponse.ok)throw new Error('Connective-tissue geometry request failed: HTTP '+connectiveChunkResponse.status);
  if(!zCatalogResponse.ok)throw new Error('Supplemental connective-tissue catalog request failed: HTTP '+zCatalogResponse.status);
  const [catalog,connectiveManifest,connectiveChunk,zCatalog]=await Promise.all([catalogResponse.json(),connectiveManifestResponse.json(),connectiveChunkResponse.arrayBuffer(),zCatalogResponse.json()]);catalogMap=new Map(catalog.parts.map(part=>[part.id,part]));
  status('Building the six layer views…');
  const briefsUniforms=new THREE.Vector4();
  underwearLayer=buildLayer(skinGltf.scene,'skin','underwear','underwear',layers.underwear,{briefs:briefsUniforms});\n  const groinSkinBridge=buildGroinSkinBridge(underwearLayer,briefsUniforms);
  skinLayer=buildLayer(skinGltf.scene,'skin','skin','skin',layers.skin);
  fatLayer=buildFat(skinGltf.scene);
  muscleLayer=buildLayer(muscleGltf.scene,'muscles','muscles','muscle',layers.muscles);
  skeletonLayer=buildLayer(skeletonGltf.scene,'skeleton','skeleton','skeleton',layers.skeleton);
  const skeleton=skeletonLayer;
  tendonLayer=await buildConnectiveLayer(connectiveManifest,connectiveChunk,layers.tendons,muscleLayer);
  const zAnatomyConnective=addZAnatomyConnectiveLayer(zJointsGltf.scene,zBonesGltf.scene,zCatalog,tendonLayer,skeleton);
  bounds=new THREE.Box3().setFromObject(layers.skin);center=bounds.getCenter(new THREE.Vector3());
  // Paint the boxer-brief area directly onto the skin surface in its material shader.
  // No separate garment geometry, panel, or floating cover is created.
  const bodySize=bounds.getSize(new THREE.Vector3()),bodyHeight=bodySize.y,bodyWidth=bodySize.x;
  const briefTop=bounds.min.y+bodyHeight*.535;
  const briefHem=bounds.min.y+bodyHeight*.425;
  const briefCrotch=bounds.min.y+bodyHeight*.395;
  briefsUniforms.set(center.x,bodyWidth*.205,briefHem,briefTop);
  setExplode(0);updateVisibility();loaded=true;resize();setView('three');status('Ready · 6 layers');
  if(window.parent!==window)window.parent.postMessage({type:'optimum-anatomy-ready',layers:Object.keys(layers)},window.location.origin);
  window.__anatomyDebug={
   underwear:groupStats(layers.underwear),underwearSkinParts:underwearLayer.state.visibleParts.size,underwearUsesSkinSurface:true,underwearSeparateCoverMeshes:0,underwearSkinBridge: Boolean(groinSkinBridge),underwearExternalGenitalHidden:!underwearLayer.state.sensitive.externalGenitalSkin,underwearPubicHairHidden:!underwearLayer.state.sensitive.pubicHair,skin:groupStats(layers.skin),fat:groupStats(layers.fat),muscles:groupStats(layers.muscles),tendons:groupStats(layers.tendons),skeleton:groupStats(layers.skeleton),
   underwearMeshes:groupStats(layers.underwear).meshes,skinParts:skinLayer.parts.length,muscleParts:muscleLayer.parts.length,skeletonParts:skeleton.parts.length,
   externalGenitalSkinVisible:skinLayer.state.sensitive.externalGenitalSkin,pubicHairVisible:skinLayer.state.sensitive.pubicHair,
   tendonPartCount:tendonLayer.state.visibleParts.size,tendonSourceCount:tendonLayer.sourceCount,tendonSchematicCount:tendonLayer.schematicCount,tendonAlignment:tendonLayer.alignment,tendonAlignmentLandmarks:tendonLayer.alignmentLandmarks,tendonNames:tendonLayer.parts.map(id=>catalogMap.get(id)?.name||id),zAnatomyConnectivePartCount:zAnatomyConnective.partCount,zAnatomyPelvicNames:zAnatomyConnective.pelvicNames,zAnatomyAlignment:zAnatomyConnective.alignment,zAnatomyAlignmentScale:zAnatomyConnective.alignmentScale,zAnatomyAlignmentRotationDegrees:zAnatomyConnective.alignmentRotationDegrees,zAnatomyAlignmentResidualMm:zAnatomyConnective.alignmentResidualMm,zAnatomyAlignmentLandmarks:zAnatomyConnective.alignmentLandmarks,muscleVisiblePartCount:muscleLayer.state.visibleParts.size,skeletonVisiblePartCount:skeleton.state.visibleParts.size
  };
  // Return a real, visible point on the requested anatomy layer for reliable
  // end-to-end touch tests (and diagnostics), rather than guessing screen pixels.
  window.__anatomyDebug.pickPoint=(target)=>{
   const rect=canvas.getBoundingClientRect();
   camera.updateMatrixWorld();scene.updateMatrixWorld(true);
   const candidates=[];
   layers[target]?.traverse(object=>{
    if(!object.isMesh||!object.visible||!object.geometry)return;
    const position=object.geometry.getAttribute('position'),partAttribute=object.geometry.getAttribute('_part');
    if(!position||!partAttribute)return;
    const stride=Math.max(1,Math.floor(position.count/160));
    for(let vertex=0;vertex<position.count;vertex+=stride){
     const index=Math.round(partAttribute.getX(vertex)),id=object.userData.partId||object.userData.partIds?.[index];
     if(!id||!partIsVisible(id,object.userData.mode))continue;
     const kind=catalogMap.get(baseId(id))?.kind||object.userData.mode||'structure';
     if(target==='skeleton'&&kind!=='bone')continue;
     const world=new THREE.Vector3().fromBufferAttribute(position,vertex).applyMatrix4(object.matrixWorld);
     const projected=world.project(camera);
     if(projected.z< -1||projected.z>1||Math.abs(projected.x)>.92||Math.abs(projected.y)>.92)continue;
     candidates.push({x:(projected.x+1)*rect.width/2,y:(1-projected.y)*rect.height/2,id,kind,distance:Math.hypot(projected.x,projected.y)});
    }
   });
   candidates.sort((a,b)=>a.distance-b.distance);
   return candidates[0]||null;
  };
 }catch(error){console.error('Six-layer anatomy failed to load:',error);const detail=error?.message||'unknown error';status('Model failed to load · '+detail,true);if(window.parent!==window)window.parent.postMessage({type:'optimum-anatomy-error',error:detail},window.location.origin)}
}
function animate(){requestAnimationFrame(animate);controls.update();if(controls.autoRotate)needsRender=true;if(needsRender){renderer.render(scene,camera);needsRender=false}}
resize();animate();load();