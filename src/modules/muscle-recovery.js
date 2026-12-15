import { getAllRecords, getRecord, putRecord } from "../core/database.js";
import { EXERCISES, EXPANDED_PROGRAM_EXERCISES } from "./workout.js";

import { getAnatomyModelUrl, getAnatomyModelSex } from "./anatomy-model.js";
import { mountSharedAnatomyViewer } from "./shared-anatomy-viewer.js";
import { getRecoveryRecommendations } from "./anatomy-recommendations.js";
const THREE_LOADER_URL = "../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
const ORBIT_CONTROLS_URL = "../../assets/vendor/three/examples/jsm/controls/OrbitControls.js";
const MESHOPT_URL = "../../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
const OVERRIDES_ID = "muscle-recovery-overrides";
const DISPLAY_ID = "muscle-recovery-display";

export const MUSCLE_REGIONS = Object.freeze([
  {id:"chest",label:"Chest",baseHours:48,exercise:/chest|pectoral|pecs/i,mesh:/pectoral|serratus/i},
  {id:"shoulders",label:"Shoulders",baseHours:42,exercise:/shoulder|deltoid/i,mesh:/deltoid|supraspinatus|infraspinatus|subscapularis|teres_minor|rotator/i},
  {id:"triceps",label:"Triceps",baseHours:36,exercise:/triceps/i,mesh:/triceps/i},
  {id:"biceps",label:"Biceps",baseHours:36,exercise:/biceps/i,mesh:/biceps_brachii|brachialis/i},
  {id:"forearms",label:"Forearms & grip",baseHours:30,exercise:/forearm|grip/i,mesh:/brachioradialis|flexor_carpi|flexor_digitorum|extensor_carpi|extensor_digitorum|pronator|supinator/i},
  {id:"lats",label:"Lats",baseHours:48,exercise:/\blats?\b|latissimus/i,mesh:/latissimus|teres_major/i},
  {id:"upper-back",label:"Upper back",baseHours:48,exercise:/upper back|trapezius|rhomboid/i,mesh:/trapezius|rhomboid|levator_scapulae/i},
  {id:"lower-back",label:"Lower back",baseHours:42,exercise:/lower back|erector spinae/i,mesh:/erector_spinae|longissimus|iliocostalis|quadratus_lumborum/i},
  {id:"core",label:"Core & abdominals",baseHours:36,exercise:/core|abdom|trunk|stabiliz/i,mesh:/rectus_abdominis|oblique|transversus_abdominis|abdominal|multifidus/i},
  {id:"glutes",label:"Glutes",baseHours:48,exercise:/glute|hip extens/i,mesh:/gluteus/i},
  {id:"quadriceps",label:"Quadriceps",baseHours:48,exercise:/quadriceps|\bquads?\b/i,mesh:/rectus_femoris|vastus/i},
  {id:"hamstrings",label:"Hamstrings",baseHours:48,exercise:/hamstring/i,mesh:/biceps_femoris|semitendinosus|semimembranosus/i},
  {id:"adductors",label:"Inner thighs",baseHours:40,exercise:/adductor|inner thigh/i,mesh:/adductor/i},
  {id:"calves",label:"Calves",baseHours:36,exercise:/calf|calves|gastrocnemius|soleus/i,mesh:/gastrocnemius|soleus|tibialis_posterior|fibularis/i}
]);

const STATUS = Object.freeze({
  red:{label:"Recovering",color:"#e34b4b"},
  yellow:{label:"Partially recovered",color:"#e5b52e"},
  green:{label:"Estimated recovered",color:"#32a66c"},
  unknown:{label:"No training data",color:"#748195"}
});

export function getExerciseMuscleRegions(exerciseOrText) {
  const text = typeof exerciseOrText === "string" ? exerciseOrText : String(exerciseOrText?.muscles || "");
  return MUSCLE_REGIONS.filter(region => region.exercise.test(text)).map(region => region.id);
}

export function getMuscleRegionForStructure(name = "") {
  const value = String(name).toLowerCase().replace(/[- ]/g,"_");
  return MUSCLE_REGIONS.find(region => region.mesh.test(value))?.id || null;
}

export function recoveryStatusForProgress(progress) {
  const value = Math.max(0,Math.min(100,Number(progress)||0));
  return value >= 90 ? "green" : value >= 50 ? "yellow" : "red";
}

export function calculateMuscleRecovery(sessions = [], now = Date.now(), overrides = {}) {
  const regions = Object.fromEntries(MUSCLE_REGIONS.map(region => [region.id,{
    id:region.id,label:region.label,baseHours:region.baseHours,lastTrainedAt:null,
    recoveryHours:null,elapsedHours:null,progress:null,status:"unknown",load7d:0,
    recentSets:0,manual:false
  }]));
  const cutoff = Number(now) - 7 * 24 * 60 * 60 * 1000;
  const exerciseLibrary=[...EXERCISES,...EXPANDED_PROGRAM_EXERCISES];
  const exerciseById = new Map(exerciseLibrary.flatMap(exercise=>[[exercise.id,exercise],[String(exercise.name||"").toLowerCase(),exercise]]));
  const ordered = (Array.isArray(sessions)?sessions:[])
    .filter(session => session?.kind === "session" && Number.isFinite(new Date(session.completedAt).getTime()) && new Date(session.completedAt).getTime() <= Number(now))
    .sort((a,b) => new Date(a.completedAt)-new Date(b.completedAt));

  for (const session of ordered) {
    const completedAt = new Date(session.completedAt).getTime();
    const effort = Number(session.effortRating);
    const effortFactor = Number.isFinite(effort) && effort >= 1 && effort <= 10 ? 0.85 + effort / 10 * 0.35 : 1.06;
    for (const entry of Array.isArray(session.entries)?session.entries:[]) {
      const exercise = exerciseById.get(entry?.exerciseId) || exerciseById.get(String(entry?.exerciseName||entry?.name||"").toLowerCase()) || entry?.exercise || (entry?.muscles?{muscles:entry.muscles}:null);
      if (!exercise) continue;
      const groups = getExerciseMuscleRegions(exercise);
      if (!groups.length) continue;
      const sets = Math.max(1,Array.isArray(entry.sets)?entry.sets.length:0);
      const volumeFactor = 1 + Math.min(0.5,Math.max(0,sets-3)*0.035);
      for (const id of groups) {
        const item = regions[id];
        if (completedAt >= cutoff) {
          item.load7d += sets * (Number.isFinite(effort)&&effort>=1&&effort<=10?Math.max(0.5,effort/6):1);
          item.recentSets += sets;
        }
        if (!item.lastTrainedAt || completedAt >= new Date(item.lastTrainedAt).getTime()) {
          item.lastTrainedAt = new Date(completedAt).toISOString();
          item.recoveryHours = Math.round(item.baseHours * volumeFactor * effortFactor);
        }
      }
    }
  }

  for (const region of MUSCLE_REGIONS) {
    const item = regions[region.id];
    if (item.lastTrainedAt && item.recoveryHours) {
      item.elapsedHours = Math.max(0,(Number(now)-new Date(item.lastTrainedAt).getTime())/3600000);
      item.progress = Math.max(0,Math.min(100,item.elapsedHours/item.recoveryHours*100));
      item.status = recoveryStatusForProgress(item.progress);
    }
    const manual = overrides?.[region.id];
    if (manual && ["red","yellow","green"].includes(manual.status)) {
      item.status = manual.status;
      item.manual = true;
    }
    item.statusLabel = STATUS[item.status].label;
    item.color = STATUS[item.status].color;
    item.hoursRemaining = item.lastTrainedAt && item.recoveryHours
      ? Math.max(0,Math.ceil(item.recoveryHours-item.elapsedHours)) : 0;
  }
  return MUSCLE_REGIONS.map(region => regions[region.id]);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function dateLabel(value) {
  if(!value)return "No recent session recorded";
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date.toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"Date unavailable";
}
function getStatusSummary(regions) {
  return regions.reduce((summary,region)=>{summary[region.status]++;return summary;},{red:0,yellow:0,green:0,unknown:0});
}
function regionMarkup(region,selectedId) {
  return '<button type="button" class="muscle-region-option '+(selectedId===region.id?"selected":"")+'" data-muscle-region="'+region.id+'" aria-pressed="'+(selectedId===region.id)+'"><span class="muscle-status-dot" style="--muscle-status:'+region.color+'"></span><span>'+escapeHtml(region.label)+'</span><small>'+region.statusLabel+'</small></button>';
}

async function loadThreeRuntime() {
  // Load each dependency separately so Safari reports which module URL fails.
  // Keep the "three" import-map entry available for Three.js add-on dependencies.
  const load = async (label, specifier) => {
    let responseInfo = "resource check unavailable";
    try {
      const response = await fetch(specifier, { cache: "no-store" });
      const contentType = response.headers.get("content-type") || "missing content-type";
      responseInfo = "HTTP " + response.status + ", " + contentType;
      if (!response.ok) throw new Error(label + " resource returned " + responseInfo);
      if (!/(javascript|ecmascript)/i.test(contentType)) {
        const preview = (await response.clone().text()).slice(0, 90).replace(/\\s+/g, " ");
        throw new Error(label + " returned an unexpected content type (" + responseInfo + "). Response begins: " + preview);
      }
      return await import(specifier);
    } catch (error) {
      const detail = String(error?.message || error || "Unknown module error").slice(0, 220);
      throw new Error(label + " (" + specifier + ") could not be imported: " + detail + " [" + responseInfo + "]", {cause:error});
    }
  };
  const THREE = await load("Three.js core", new URL("../../assets/vendor/three/three.module.js", import.meta.url).href);
  const loaderModule = await load("GLTFLoader", new URL(THREE_LOADER_URL, import.meta.url).href);
  const controlsModule = await load("OrbitControls", new URL(ORBIT_CONTROLS_URL, import.meta.url).href);
  const decoderModule = await load("Meshopt decoder", new URL(MESHOPT_URL, import.meta.url).href);
  return {THREE,GLTFLoader:loaderModule.GLTFLoader,OrbitControls:controlsModule.OrbitControls,MeshoptDecoder:decoderModule.MeshoptDecoder};
}

export async function mountAnatomyViewer(root,getRegions,highlightEnabled,onSelect,onReady,options={}) {
  const host=root.querySelector("#muscle-model-viewer");
  const status=root.querySelector("#muscle-model-status");
  const loadButton=root.querySelector("#muscle-model-load");
  if(!host||!loadButton)return;
  let disposed=false,renderer=null,controls=null,resizeObserver=null,frameHandle=0,modelMeshes=[],scene=null,camera=null,loadStage="preparing viewer";
  let selectedMesh=null;
  const dispose=()=>{
    if(disposed)return;
    disposed=true;
    if(frameHandle)cancelAnimationFrame(frameHandle);
    resizeObserver?.disconnect();
    controls?.dispose();
    renderer?.dispose();
    window.removeEventListener("resize",resize);
    if(renderer?.domElement?.parentNode)renderer.domElement.remove();
  };
  const resize=()=>{
    if(!renderer||!host.isConnected)return;
    const width=Math.max(1,host.clientWidth),height=Math.max(280,host.clientHeight);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
    renderer.render(scene,camera);
  };
  loadButton.addEventListener("click",async()=>{
    loadButton.disabled=true;
    status.textContent="Preparing the 3D viewer…";
    loadStage="loading Three.js modules";
    try {
      const {THREE,GLTFLoader,OrbitControls,MeshoptDecoder}=await loadThreeRuntime();
      if(disposed||!host.isConnected)return;
      loadStage="initializing the WebGL renderer";
      status.textContent="Initializing 3D graphics…";
      scene=new THREE.Scene();
      scene.background=new THREE.Color(0x080d16);
      camera=new THREE.PerspectiveCamera(34,1,0.01,100);
      const rendererLocal=new THREE.WebGLRenderer({antialias:true,alpha:false});
      renderer=rendererLocal;
      rendererLocal.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
      rendererLocal.outputColorSpace=THREE.SRGBColorSpace;
      // Improve perceived depth and material response without changing source anatomy geometry.
      rendererLocal.toneMapping=THREE.ACESFilmicToneMapping;
      rendererLocal.toneMappingExposure=1.12;
      rendererLocal.shadowMap.enabled=true;
      rendererLocal.shadowMap.type=THREE.PCFSoftShadowMap;
      rendererLocal.domElement.setAttribute("aria-label","Interactive 3D "+getAnatomyModelSex()+" muscle anatomy. Drag to rotate, pinch to zoom, and select a muscle.");
      rendererLocal.domElement.style.touchAction="none";
      host.innerHTML="";
      host.append(rendererLocal.domElement);
      scene.add(new THREE.HemisphereLight(0xe8f1ff,0x182538,1.65));
      const keyLight=new THREE.DirectionalLight(0xfff4e8,2.35);keyLight.position.set(3,4,5);keyLight.castShadow=true;
      keyLight.shadow.mapSize.set(1024,1024);keyLight.shadow.camera.near=0.1;keyLight.shadow.camera.far=30;
      keyLight.shadow.bias=-0.00015;scene.add(keyLight);
      const fillLight=new THREE.DirectionalLight(0x9bc8ff,1.05);fillLight.position.set(-4,2,-3);scene.add(fillLight);
      const rimLight=new THREE.DirectionalLight(0xd8e8ff,1.35);rimLight.position.set(0,1,-5);scene.add(rimLight);
      loadStage="downloading the anatomy model";
      status.textContent="Connecting to the anatomy model…";
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const gltf=await new Promise((resolve,reject)=>loader.load(getAnatomyModelUrl(),resolve,event=>{
        if(event.total>0)status.textContent="Downloading anatomical model… "+Math.round(event.loaded/event.total*100)+"%";
        else status.textContent="Downloading anatomical model…";
      },reject));
      if(disposed||!host.isConnected)return;
      loadStage="checking the anatomy model structure";
      const muscleRoot=gltf.scene.getObjectByName("muscles");
      if(!muscleRoot)throw new Error("The anatomical model did not contain its muscle layer.");
      const systems=new Set(["skin","skeleton","muscles","organs","vessels","nerves"]);
      gltf.scene.traverse(object=>{if(systems.has(String(object.name||"").toLowerCase()))object.visible=object===muscleRoot;});
      muscleRoot.traverse(object=>{
        if(!object.isMesh)return;
        object.userData.regionId=getMuscleRegionForStructure(object.name);
        const cloneMaterial=material=>{
          const copy=material.clone();
          // Preserve authored anatomy colours while softening physically based material response.
          if("roughness" in copy)copy.roughness=Math.min(0.78,Math.max(0.48,Number(copy.roughness)||0.62));
          if("metalness" in copy)copy.metalness=Math.min(0.08,Number(copy.metalness)||0);
          if("envMapIntensity" in copy)copy.envMapIntensity=0.8;
          if(copy.emissive){object.userData.baseEmissive=copy.emissive.clone();copy.emissiveIntensity=0;}
          copy.needsUpdate=true;
          return copy;
        };
        object.material=Array.isArray(object.material)?object.material.map(cloneMaterial):cloneMaterial(object.material);
        modelMeshes.push(object);
      });
      scene.add(gltf.scene);
      const bounds=new THREE.Box3().setFromObject(gltf.scene);
      const center=bounds.getCenter(new THREE.Vector3());
      const size=bounds.getSize(new THREE.Vector3());
      camera.position.set(center.x,center.y+0.08,size.y*1.95);
      camera.near=Math.max(0.001,size.y/1000);camera.far=size.y*20;camera.updateProjectionMatrix();
      controls=new OrbitControls(camera,rendererLocal.domElement);
      controls.target.copy(center);
      controls.enableDamping=true;
      controls.dampingFactor=0.075;
      controls.minDistance=size.y*0.8;
      controls.maxDistance=size.y*4.5;
      controls.minPolarAngle=0.12;
      controls.maxPolarAngle=Math.PI-0.12;
      controls.update();
      const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
      let down=null;
      rendererLocal.domElement.addEventListener("pointerdown",event=>{down={x:event.clientX,y:event.clientY};});
      rendererLocal.domElement.addEventListener("pointerup",event=>{
        if(!down||Math.hypot(event.clientX-down.x,event.clientY-down.y)>7){down=null;return;}
        down=null;
        const rect=rendererLocal.domElement.getBoundingClientRect();
        pointer.x=((event.clientX-rect.left)/rect.width)*2-1;
        pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
        raycaster.setFromCamera(pointer,camera);
        const hit=raycaster.intersectObjects(modelMeshes,true)[0];
        if(hit?.object){selectedMesh=hit.object;onSelect(selectedMesh.name,selectedMesh.userData.regionId);applyHighlights();}
      });
      const applyHighlights=()=>{
        for(const mesh of modelMeshes){
          const region=getRegions().find(item=>item.id===mesh.userData.regionId);
          const selected=mesh===selectedMesh;
          const selectedOnly=options.selectedOnly===true;
          const statusColor=selectedOnly?(selected?(options.selectionColor||"#2d8cff"):"#000000"):(highlightEnabled&&region?region.color:"#000000");
          const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
          for(const material of materials){
            if(material.emissive){material.emissive.set(statusColor);material.emissiveIntensity=selectedOnly?(selected?0.95:0):(highlightEnabled?(selected?0.9:0.48):0);}
          }
        }
      };
      onReady({meshes:modelMeshes,selectRegion(id){
        const target=modelMeshes.find(mesh=>mesh.userData.regionId===id);
        if(target){selectedMesh=target;onSelect(target.name,id);applyHighlights();return true;}
        return false;
      },refresh:applyHighlights,reset(){controls.reset();}});
      applyHighlights();
      resize();
      if(typeof ResizeObserver!=="undefined"){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);}
      window.addEventListener("resize",resize);
      status.textContent="3D anatomy ready. Drag to rotate, pinch to zoom, and tap a muscle.";
      loadButton.hidden=true;
      const animate=()=>{
        if(disposed)return;
        if(!host.isConnected){dispose();return;}
        controls.update();
        rendererLocal.render(scene,camera);
        frameHandle=requestAnimationFrame(animate);
      };
      frameHandle=requestAnimationFrame(animate);
    } catch(error) {
      controls?.dispose();controls=null;renderer?.dispose();renderer?.domElement?.remove();renderer=null;host.innerHTML="";
      console.error("3D muscle anatomy:",{stage:loadStage,error});
      const detail=String(error?.message||error||"Unknown error").slice(0,240);
      status.textContent="3D anatomy failed during "+loadStage+": "+(error?.name||"Error")+": "+detail+". Please send Aiden a screenshot of this message.";
      loadButton.textContent="Try loading again";
      loadButton.disabled=false;
    }
  });
  root.addEventListener("optimum-muscle-highlights-change",event=>{
    highlightEnabled=Boolean(event.detail?.enabled);
    for(const mesh of modelMeshes){
      const region=getRegions().find(item=>item.id===mesh.userData.regionId);
      const selected=mesh===selectedMesh;
      const selectedOnly=options.selectedOnly===true;
      const color=selectedOnly?(selected?(options.selectionColor||"#2d8cff"):"#000000"):(highlightEnabled&&region?region.color:"#000000");
      const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      for(const material of materials)if(material.emissive){material.emissive.set(color);material.emissiveIntensity=selectedOnly?(selected?0.95:0):(highlightEnabled?(selected?0.9:0.48):0);}
    }
  });
  root.addEventListener("optimum-muscle-view-reset",()=>controls?.reset());
  root.addEventListener("optimum-muscle-region-select",event=>{
    const target=modelMeshes.find(mesh=>mesh.userData.regionId===event.detail?.regionId);
    if(target){selectedMesh=target;onSelect(target.name,target.userData.regionId);}
  });
  root.addEventListener("DOMNodeRemoved",dispose,{once:true});
}

export async function renderHomeMuscleRecoveryWidget(root) {
  if(!root)return;
  try{
    const [sessions,overrideRecord]=await Promise.all([
      getAllRecords("workouts"),
      getRecord("settings",OVERRIDES_ID)
    ]);
    const overrides=overrideRecord?.value&&typeof overrideRecord.value==="object"?overrideRecord.value:{};
    const regions=calculateMuscleRecovery(sessions,Date.now(),overrides);
    const summary=getStatusSummary(regions);
    root.innerHTML='<div class="home-muscle-recovery-summary">'+
      '<span><i style="--muscle-status:'+STATUS.red.color+'"></i><strong>'+summary.red+'</strong><small>Recovering</small></span>'+
      '<span><i style="--muscle-status:'+STATUS.yellow.color+'"></i><strong>'+summary.yellow+'</strong><small>Partial</small></span>'+
      '<span><i style="--muscle-status:'+STATUS.green.color+'"></i><strong>'+summary.green+'</strong><small>Estimated recovered</small></span>'+
      '<span><i style="--muscle-status:'+STATUS.unknown.color+'"></i><strong>'+summary.unknown+'</strong><small>No data</small></span>'+
    '</div><p class="muted small-copy">Your muscle recovery colours update from completed workout history as time passes.</p><button type="button" class="button primary" data-go="muscle-recovery">Open 3D Muscle Map</button>';
  }catch(error){
    root.innerHTML='<p class="muted small-copy">Your recovery snapshot could not be loaded. Open the full map to retry.</p>';
    console.error("Home muscle recovery widget:",error);
  }
}

export async function renderMuscleRecovery(root, options = {}) {
  if(!root)return;
  const [sessions,overrideRecord,displayRecord]=await Promise.all([
    getAllRecords("workouts"),
    getRecord("settings",OVERRIDES_ID),
    getRecord("settings",DISPLAY_ID)
  ]);
  const overrides=overrideRecord?.value&&typeof overrideRecord.value==="object"?overrideRecord.value:{};
  let highlightEnabled=displayRecord?.value?.highlights!==false;
  let regions=calculateMuscleRecovery(sessions,Date.now(),overrides);
  const summary=getStatusSummary(regions);
  let selectedRegionId="chest";
  let selectedStructure=null;
  let viewerApi=null;
  const emitHighlights=()=>root.dispatchEvent(new CustomEvent("optimum-muscle-highlights-change",{detail:{enabled:highlightEnabled,regions:regions.map(region=>({id:region.id,status:region.status,color:region.color}))}}));
  root.innerHTML=
    '<section class="muscle-recovery-panel feature-panel">'+
      '<p class="eyebrow">TRAINING LOAD &amp; RECOVERY ESTIMATES</p>'+
      '<h3>3D Muscle Recovery Map</h3>'+
      '<p class="muted small-copy">Explore the male muscular system from every angle. Drag to rotate horizontally, tilt vertically, and pinch or scroll to zoom.</p>'+
      '<div class="muscle-recovery-summary" id="muscle-recovery-summary"><span><i style="--muscle-status:'+STATUS.red.color+'"></i>'+summary.red+' recovering</span><span><i style="--muscle-status:'+STATUS.yellow.color+'"></i>'+summary.yellow+' partial</span><span><i style="--muscle-status:'+STATUS.green.color+'"></i>'+summary.green+' estimated recovered</span><span><i style="--muscle-status:'+STATUS.unknown.color+'"></i>'+summary.unknown+' no data</span></div>'+
      '<div class="muscle-model-controls"><button type="button" class="button primary" id="muscle-model-load">Load 3D anatomy</button><button type="button" class="button secondary" id="muscle-highlights-toggle" aria-pressed="'+highlightEnabled+'">Highlights: '+(highlightEnabled?"On":"Off")+'</button><button type="button" class="button secondary" id="muscle-view-reset">Reset view</button></div>'+
      '<p class="muted small-copy" id="muscle-model-status" role="status" aria-live="polite">The male anatomical model is about 8 MB. Its first download needs internet; it is served from the Optimum Form app and cached on this device for offline use.</p>'+
      '<div class="muscle-model-stage" id="muscle-model-viewer"><div class="muscle-model-placeholder"><strong>3D anatomy not loaded yet</strong><span>Load the model once while online to make it available offline.</span></div></div>'+
      '<div class="muscle-recovery-legend"><span><i style="--muscle-status:'+STATUS.red.color+'"></i>Red · Recovering</span><span><i style="--muscle-status:'+STATUS.yellow.color+'"></i>Yellow · Partially recovered</span><span><i style="--muscle-status:'+STATUS.green.color+'"></i>Green · Estimated recovered</span><span><i style="--muscle-status:'+STATUS.unknown.color+'"></i>Grey · No training data</span></div>'+
      '<section class="muscle-selected-detail" id="muscle-selected-detail" aria-live="polite"><h4>Select a muscle</h4><p class="muted">Tap a muscle on the model or choose a group below to inspect its recovery estimate.</p></section>'+
      '<section class="muscle-region-list"><h4>Muscle groups</h4><div class="muscle-region-options">'+regions.map(region=>regionMarkup(region,selectedRegionId)).join("")+'</div></section>'+
      '<p class="muted small-copy">Recovery estimates use completed workout history, exercise muscle metadata, recorded sets, effort when available and elapsed time. Soreness alone never determines recovery. Green is an estimate, not a guarantee that an injury is absent or that exercise is medically safe.</p>'+
      '<details class="muscle-model-attribution"><summary>3D model credits &amp; licence</summary><p class="small-copy">Male muscular anatomy: BodyParts3D © The Database Center for Life Science (DBCLS), CC BY 4.0; adapted and modified by open-anatomy-3d, CC BY 4.0. Original male model source: <a href="https://github.com/MervinR07/open-anatomy-3d" target="_blank" rel="noopener">Open Anatomy 3D</a>; underlying anatomy: <a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/" target="_blank" rel="noopener">BodyParts3D</a>. Licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Viewer engine: Three.js (MIT); mesh decoder: meshoptimizer (MIT).</p><p class="small-copy">Models are for education and visualisation, not diagnosis or medical decision-making.</p></details>'+
    '</section>';

  if(options.sharedViewer){
    const toggle=root.querySelector("#muscle-highlights-toggle"),summary=root.querySelector("#muscle-recovery-summary");
    summary?.after(toggle);
    if(toggle){const note=document.createElement("p");note.className="muted small-copy";note.textContent="Turn on the Muscle layer in the model above to see these recovery colours on the body.";toggle.after(note);}
  }
  const detail=root.querySelector("#muscle-selected-detail");
  const updateDetail=(name,regionId,structure=null)=>{
    if(structure)selectedStructure=structure;
    const region=regions.find(item=>item.id===regionId);
    if(!region){detail.innerHTML='<h4>'+escapeHtml(name.replace(/_/g," "))+'</h4><p class="muted">This structure is visible in the anatomical model, but it is not yet linked to a tracked exercise group.</p>';return;}
    selectedRegionId=regionId;
    detail.innerHTML='<div class="muscle-detail-heading"><span class="muscle-status-dot" style="--muscle-status:'+region.color+'"></span><div><h4>'+escapeHtml(name.replace(/_/g," "))+'</h4><p class="muted small-copy">'+escapeHtml(region.label)+' · '+(region.manual?"Manually corrected":"Automatic estimate")+'</p></div></div>'+
      '<p><strong>'+region.statusLabel+'</strong>'+(region.lastTrainedAt?' · '+Math.round(region.progress)+'% estimated recovery':'')+'</p>'+
      '<p class="muted small-copy">Last trained: '+dateLabel(region.lastTrainedAt)+'</p>'+
      '<p class="muted small-copy">Recent training load: '+region.recentSets+' sets in the last 7 days.</p>'+
      (region.lastTrainedAt?'<p class="muted small-copy">'+(region.hoursRemaining?region.hoursRemaining+' estimated hours remaining':'Estimated recovery window reached')+'</p>':'<p class="muted small-copy">No completed session has been recorded for this group.</p>')+
      '<section class="anatomy-recovery-recommendations"><h5>Recommended recovery activities</h5><ul>'+getRecoveryRecommendations(regionId,region.status).map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul></section>'+
      '<div class="muscle-manual-controls"><span class="small-copy muted">Correct this estimate</span><button type="button" class="button secondary" data-muscle-correct="red">Recovering</button><button type="button" class="button secondary" data-muscle-correct="yellow">Partial</button><button type="button" class="button secondary" data-muscle-correct="green">Recovered</button><button type="button" class="text-button" data-muscle-correct="auto">Use estimate</button></div>';
    root.querySelectorAll("[data-muscle-region]").forEach(button=>{const active=button.dataset.muscleRegion===regionId;button.classList.toggle("selected",active);button.setAttribute("aria-pressed",String(active));});
    detail.querySelectorAll("[data-muscle-correct]").forEach(button=>button.addEventListener("click",async()=>{
      const value=button.dataset.muscleCorrect;
      const next={...overrides};
      if(value==="auto")delete next[regionId];else next[regionId]={status:value,updatedAt:new Date().toISOString()};
      try{
        await putRecord("settings",{id:OVERRIDES_ID,value:next,updatedAt:new Date().toISOString()});
        Object.keys(overrides).forEach(key=>delete overrides[key]);Object.assign(overrides,next);
        regions=calculateMuscleRecovery(sessions,Date.now(),overrides);
        const totals=getStatusSummary(regions);
        root.querySelector("#muscle-recovery-summary").innerHTML='<span><i style="--muscle-status:'+STATUS.red.color+'"></i>'+totals.red+' recovering</span><span><i style="--muscle-status:'+STATUS.yellow.color+'"></i>'+totals.yellow+' partial</span><span><i style="--muscle-status:'+STATUS.green.color+'"></i>'+totals.green+' estimated recovered</span><span><i style="--muscle-status:'+STATUS.unknown.color+'"></i>'+totals.unknown+' no data</span>';
        updateDetail(name,regionId,selectedStructure);
        root.querySelectorAll("[data-muscle-region]").forEach(item=>{const current=regions.find(region=>region.id===item.dataset.muscleRegion);if(current){item.querySelector("small").textContent=current.statusLabel;item.querySelector(".muscle-status-dot").style.setProperty("--muscle-status",current.color);}});
        emitHighlights();
      }catch(error){detail.insertAdjacentHTML("beforeend",'<p class="muted small-copy" role="alert">Could not save this correction. Your previous estimate remains available.</p>');console.error("Muscle recovery correction:",error);}
    }));
  };

  root.addEventListener("optimum-anatomy-selection", event => { const structure=event.detail?.structure; if(structure) updateDetail(structure.name, event.detail.regionId, structure); });
  root.querySelectorAll("[data-muscle-region]").forEach(button=>button.addEventListener("click",()=>{
    const regionId=button.dataset.muscleRegion;
    const region=regions.find(item=>item.id===regionId);
    const firstName=viewerApi?.meshes.find(mesh=>mesh.userData.regionId===regionId)?.name||region.label;
    if(!viewerApi||!viewerApi.selectRegion(regionId))updateDetail(firstName,regionId);
  }));
  root.querySelector("#muscle-highlights-toggle").addEventListener("click",async event=>{
    highlightEnabled=!highlightEnabled;
    event.currentTarget.textContent="Highlights: "+(highlightEnabled?"On":"Off");
    event.currentTarget.setAttribute("aria-pressed",String(highlightEnabled));
    emitHighlights();
    try{await putRecord("settings",{id:DISPLAY_ID,value:{highlights:highlightEnabled},updatedAt:new Date().toISOString()});}
    catch(error){console.error("Muscle recovery display preference:",error);}
  });
  root.querySelector("#muscle-view-reset").addEventListener("click",()=>root.dispatchEvent(new Event("optimum-muscle-view-reset")));
  if (!options.sharedViewer) await mountSharedAnatomyViewer(root,(name,id)=>updateDetail(name,id),api=>{viewerApi=api;});
  else root.classList.add("shared-anatomy-consumer");
  updateDetail("Chest","chest");
  if(options.sharedViewer)emitHighlights();
}
