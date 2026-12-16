import * as THREE from "three";
import { GLTFLoader } from "../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "../assets/vendor/three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder as ThreeMeshoptDecoder } from "../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { MeshoptDecoder as HumanMeshoptDecoder } from "../assets/vendor/meshoptimizer/meshopt_decoder.mjs";
import { GLTFExporter } from "../assets/vendor/three/examples/jsm/exporters/GLTFExporter.js";

const host = document.getElementById("threeViewport");
const status = document.querySelector(".viewhead .status");
let renderer, scene, camera, controls, modelRoot, bounds;
let maleBaseRoot = null;
let currentModel = "original", loadToken = 0, wireframe = false;
let skinRoot = null, layerRoots = {}, meshBases = [], latestDraft = null, briefUniforms = [], clothingUniforms = [], femaleMicrotexture = null, maleMicrotexture = null, clothingVisible = false, maleSkinMeshes = [], maleAppearanceRoot = null, maleAppearanceSignature = "";

function message(text) {
  if (!host) return;
  let overlay = host.querySelector(".viewport-message");
  if (!overlay) { overlay = document.createElement("div"); overlay.className = "viewport-message"; host.appendChild(overlay); }
  overlay.textContent = text;
}
function setStatus(text, ok = false) {
  if (!status) return;
  status.textContent = text;
  status.classList.toggle("connected", ok);
}
function init() {
  if (!host || renderer) return;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1420);
  camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute("aria-label", "Interactive 3D body model. Drag to rotate, pinch to zoom, and use camera buttons for preset views.");
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x253247, 2));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(3, 4, 5); key.castShadow = true; key.shadow.mapSize.set(1024,1024); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffa9d5, 0.8); fill.position.set(-4, 2, -3); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(0, 2, -4); scene.add(rim);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.075; controls.enablePan = true;
  controls.minDistance = 0.6; controls.maxDistance = 8;
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
  };
  new ResizeObserver(resize).observe(host); resize();
  const tick = () => { requestAnimationFrame(tick); controls.update(); renderer.render(scene, camera); };
  tick();
}
function disposeObjectResources(root) {
  if (!root) return;
  root.traverse(object => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => material.dispose());
  });
}
function disposeModel() {
  if (maleAppearanceRoot && maleAppearanceRoot.parent !== modelRoot) {
    maleAppearanceRoot.parent?.remove(maleAppearanceRoot);
    disposeObjectResources(maleAppearanceRoot);
  }
  if (modelRoot) {
    scene.remove(modelRoot);
    disposeObjectResources(modelRoot);
  }
  if (femaleMicrotexture) { femaleMicrotexture.dispose(); femaleMicrotexture = null; }
  if (maleMicrotexture) { maleMicrotexture.dispose(); maleMicrotexture = null; }
  modelRoot = null; skinRoot = null; layerRoots = {}; meshBases = []; briefUniforms = []; maleSkinMeshes = []; maleAppearanceRoot = null; maleAppearanceSignature = ""; maleBaseRoot = null;
}
function floatAttribute(source) {
  const data = new Float32Array(source.count * 3);
  for (let i = 0; i < source.count; i++) {
    data[i * 3] = source.getX(i); data[i * 3 + 1] = source.getY(i); data[i * 3 + 2] = source.getZ(i);
  }
  return new THREE.Float32BufferAttribute(data, 3);
}
function prepareGeometryPositions(root) {
  root.traverse(object => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return;
    object.geometry.setAttribute("position", floatAttribute(object.geometry.attributes.position));
    if (object.geometry.attributes.normal) object.geometry.setAttribute("normal", floatAttribute(object.geometry.attributes.normal));
  });
}
function captureBaseGeometry() {
  meshBases = [];
  modelRoot.traverse(object => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return;
    const position = object.geometry.attributes.position;
    const base = position.array.slice();
    const sourceNormal = object.geometry.attributes.normal;
    const normalArray = sourceNormal ? sourceNormal.array.slice() : null;
    const attr = new THREE.Float32BufferAttribute(base.slice(), 3);
    object.geometry.setAttribute("position", attr); object.geometry.deleteAttribute("normal");
    meshBases.push({ mesh: object, array: base, normalArray, attr });
  });
}
function removeEmbeddedMaleGenitalia(root) {
  const meshes = [];
  root.traverse(object => {
    if (object.isMesh && object.geometry?.attributes?.position) meshes.push(object);
  });
  let flattened = 0, candidateCount = 0, sidePointCount = 0, referenceCount = 0, centerlineCount = 0, frontCenterlineCount = 0, flattenedMinNormalizedY = Infinity, flattenedMaxNormalizedY = -Infinity;
  let groinMinZ = Infinity, groinMaxZ = -Infinity, targetMinZ = Infinity, targetMaxZ = -Infinity;
  for (const mesh of meshes) {
    let meshFlattened = 0;
    const position = mesh.geometry.attributes.position;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    if (!box) continue;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const width = Math.max(0.001, size.x), height = Math.max(0.001, size.y);
    const depth = Math.max(0.001, size.z);
    const rowHeight = height * 0.012;
    const sideRows = new Map(), candidates = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const nx = Math.abs((x - center.x) / width), ny = (y - box.min.y) / height;
      if (ny >= 0.42 && ny <= 0.52 && nx <= 0.22) {
        centerlineCount++;
        groinMinZ = Math.min(groinMinZ,z); groinMaxZ = Math.max(groinMaxZ,z);
        if (z > center.z) frontCenterlineCount++;
      }
      if (ny >= 0.44 && ny <= 0.50 && nx <= 0.24 && z > center.z) {
        candidates.push({i,x,y,z,ny,row:Math.round((y-box.min.y)/rowHeight)});
      } else if (ny >= 0.42 && ny <= 0.52 && nx >= 0.16 && nx <= 0.40 && z > center.z) {
        const row = Math.round((y-box.min.y)/rowHeight);
        if (!sideRows.has(row)) sideRows.set(row, []);
        sideRows.get(row).push({x,z});
      }
    }
    candidateCount += candidates.length;
    for (const points of sideRows.values()) sidePointCount += points.length;
    for (const candidate of candidates) {
      const references = [];
      for (let row = candidate.row - 3; row <= candidate.row + 3; row++) {
        for (const side of [-1,1]) {
          const targetX = center.x + side * width * 0.40;
          const points = (sideRows.get(row)||[]).filter(point =>
            Math.abs(point.x-targetX) <= width*0.10
          ).sort((a,b)=>b.z-a.z).slice(0,3);
          if (points.length) references.push(...points.map(point=>point.z));
        }
      }
      if (references.length < 2) continue;
      referenceCount++;
      // Use the lower quartile of the left/right flank samples as the
      // local pelvic envelope. The previous uppermost samples followed the
      // outward bulge itself, leaving most of the integrated source anatomy
      // untouched. A small depth inset keeps the corrected centreline behind
      // the surrounding flank surface without creating a hard planar cut.
      references.sort((a,b)=>a-b);
      const lowerQuartile = references[Math.floor((references.length-1)*0.25)];
      const referenceZ = lowerQuartile;
      const surfaceLimit = referenceZ - depth*0.022;
      const nx = Math.abs((candidate.x-center.x)/width);
      const ny = (candidate.y-box.min.y)/height;
      const smooth = value => { const t=THREE.MathUtils.clamp(value,0,1); return t*t*(3-2*t); };
      const xWeight = 1-smooth((nx-0.08)/0.22);
      const yWeight = smooth((ny-0.39)/0.07) * (1-smooth((ny-0.48)/0.02));
      const weight = THREE.MathUtils.clamp(xWeight*yWeight,0,1);
      if (candidate.z > surfaceLimit && weight > 0.01) {
        position.setZ(candidate.i, candidate.z + (surfaceLimit-candidate.z)*weight);
        flattened++;
        meshFlattened++;
        targetMinZ = Math.min(targetMinZ,surfaceLimit);
        targetMaxZ = Math.max(targetMaxZ,surfaceLimit);
        flattenedMinNormalizedY = Math.min(flattenedMinNormalizedY, candidate.ny);
        flattenedMaxNormalizedY = Math.max(flattenedMaxNormalizedY, candidate.ny);
      }
    }
    if (meshFlattened) {
      position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
    }
  }
  root.userData.embeddedGenitalVerticesFlattened = flattened;
  root.userData.genitalFlattenDiagnostics = {candidateCount,sidePointCount,referenceCount,centerlineCount,frontCenterlineCount,flattenedMinNormalizedY:Number.isFinite(flattenedMinNormalizedY)?flattenedMinNormalizedY:null,flattenedMaxNormalizedY:Number.isFinite(flattenedMaxNormalizedY)?flattenedMaxNormalizedY:null,groinMinZ:Number.isFinite(groinMinZ)?groinMinZ:null,groinMaxZ:Number.isFinite(groinMaxZ)?groinMaxZ:null,targetMinZ:Number.isFinite(targetMinZ)?targetMinZ:null,targetMaxZ:Number.isFinite(targetMaxZ)?targetMaxZ:null};
  return flattened;
}
function applyMaleSkinPresentation(root) {
  maleSkinMeshes = [];
  if (!maleMicrotexture) maleMicrotexture = createSkinMicrotexture();
  root.traverse(object => {
    if (!object.isMesh) return;
    const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
    const materials = sourceMaterials.map(source => {
      const material = source?.clone?.() || new THREE.MeshStandardMaterial();
      material.color.set(maleSkinTones[0]);
      material.roughness = 0.78;
      material.metalness = 0;
      material.side = THREE.DoubleSide;
      // Keep the source skin optically smooth; the procedural bump texture
      // introduced visible repeating ridges across the rendered surface.
      material.bumpMap = null;
      material.normalMap = null;
      material.flatShading = false;
      material.needsUpdate = true;
      return material;
    });
    object.material = Array.isArray(object.material) ? materials : materials[0];
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
    maleSkinMeshes.push(object);
  });
}
const maleSkinTones = ["#d8a88d", "#e9c5a6", "#d7a17e", "#b97855", "#87533b", "#4d3027"];
const maleEyeColors = { blue:"#397eb7", green:"#4c8b5b", brown:"#65402c", hazel:"#9a7540", grey:"#82939d", amber:"#bd8735" };
function maleEllipsoid(parent, name, position, scale, material, segments=20) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.max(12, Math.floor(segments*0.7))), material);
  mesh.name = name; mesh.position.copy(position); mesh.scale.set(scale.x, scale.y, scale.z); parent.add(mesh); return mesh;
}
function createMaleAppearance(skinBounds, appearance={}) {
  const group = new THREE.Group(); group.name = "male-appearance";
  const hairRoot=new THREE.Group();hairRoot.name="male-hair-attachment";group.add(hairRoot);
  const eyesRoot=new THREE.Group();eyesRoot.name="male-eyes-attachment";group.add(eyesRoot);
  const facialHairRoot=new THREE.Group();facialHairRoot.name="male-facial-hair-attachment";group.add(facialHairRoot);
  const size = skinBounds.getSize(new THREE.Vector3()), center = skinBounds.getCenter(new THREE.Vector3());
  const h = size.y, w = size.x, d = size.z;
  const at = (x,y,z) => new THREE.Vector3(center.x+x, skinBounds.min.y+y*h, center.z+z*d);
  // Fit attachments against the actual front-facing skin triangles instead of
  // estimating depth from a fixed fraction of the body's bounding box.
  const frontSurfaceAt = (x,y) => {
    for (const mesh of maleSkinMeshes) mesh.updateWorldMatrix(true,false);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(x,y,skinBounds.max.z + Math.max(d,0.1)),
      new THREE.Vector3(0,0,-1),0,Math.max(d*3,0.5)
    );
    const hit = raycaster.intersectObjects(maleSkinMeshes,true)[0];
    return hit ? hit.point.z : center.z + d*0.18;
  };
  let headTop = skinBounds.min.y + h*0.945;
  for (const mesh of maleSkinMeshes) {
    const pos=mesh.geometry?.attributes?.position;
    if(!pos)continue;
    mesh.updateWorldMatrix(true,false);
    const p=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(p.x-center.x)<w*0.16 && p.y>skinBounds.min.y+h*0.86) headTop=Math.max(headTop,p.y);
    }
  }
  const hair = new THREE.MeshStandardMaterial({color:0x382820,roughness:0.88});
  const hairLight = new THREE.MeshStandardMaterial({color:0x50372b,roughness:0.9});
  const beard = new THREE.MeshStandardMaterial({color:0x382820,roughness:0.95});
  const white = new THREE.MeshStandardMaterial({color:0xf2eee6,roughness:0.35});
  const iris = new THREE.MeshStandardMaterial({color:maleEyeColors[appearance.eyeColor]||maleEyeColors.blue,roughness:0.32});
  const pupil = new THREE.MeshStandardMaterial({color:0x101820,roughness:0.25});
  const skin = new THREE.MeshStandardMaterial({color:maleSkinTones[Math.max(0,Math.min(5,Number(appearance.skinTone)||0))],roughness:0.78,side:THREE.DoubleSide});
  const headY = (headTop-skinBounds.min.y)/h;
  // Measure the actual skull from the loaded source mesh. Whole-body width and
  // depth are poor proxies here (they include shoulders/arms), which made the
  // old ellipsoid cap far too broad and placed the eyes outside their sockets.
  const headPoints=[];
  for (const mesh of maleSkinMeshes) {
    const pos=mesh.geometry?.attributes?.position;
    if(!pos)continue;
    mesh.updateWorldMatrix(true,false);
    const p=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if(p.y>headTop-h*0.060 && p.y<headTop+h*0.003 &&
         Math.abs(p.x-center.x)<w*0.12) headPoints.push(p.clone());
    }
  }
  const headBox=new THREE.Box3();
  if(headPoints.length) headBox.setFromPoints(headPoints);
  else headBox.set(
    new THREE.Vector3(center.x-w*0.055,headTop-h*0.10,center.z-d*0.035),
    new THREE.Vector3(center.x+w*0.055,headTop,center.z+d*0.035)
  );
  const skullSize=headBox.getSize(new THREE.Vector3());
  const skullCenter=headBox.getCenter(new THREE.Vector3());
  const headW=Math.max(skullSize.x*0.5,w*0.025);
  const headD=Math.max(skullSize.z*0.5,d*0.025);
  const headZ=(skullCenter.z-center.z)/d;
  // Six distinct, lightweight hairstyle silhouettes anchored to measured skull bounds.
  const style = appearance.hairStyle || "bald";
  if (style !== "bald") {
    // Keep the scalp underlay almost entirely inside the skull. It is a
    // separate named attachment for selection/diagnostics, not a visible cap.
    const scalpUnderlay=hair.clone();
    scalpUnderlay.transparent=true; scalpUnderlay.opacity=0; scalpUnderlay.depthWrite=false;
    maleEllipsoid(hairRoot,"male-hair-cap",
      new THREE.Vector3(skullCenter.x,headTop-h*0.0025,skullCenter.z),
      new THREE.Vector3(headW*0.82,h*0.0035,headD*0.82),scalpUnderlay,36);
  }
  if (style === "crew") {
    maleEllipsoid(hairRoot,"crew-top",at(0,headY+0.003,headZ-0.006),
      new THREE.Vector3(headW*0.92,h*0.008,headD*0.88),hairLight,24);
  }
  if (style === "side-part") {
    maleEllipsoid(hairRoot,"side-part-fringe",at(-headW*0.24,headY-0.003,headZ+headD*0.72),
      new THREE.Vector3(headW*0.68,h*0.009,headD*0.34),hairLight,22);
    maleEllipsoid(hairRoot,"side-part-sweep",at(headW*0.20,headY+0.004,headZ+headD*0.10),
      new THREE.Vector3(headW*0.66,h*0.009,headD*0.72),hair,22);
  }
  if (style === "swept-back") {
    maleEllipsoid(hairRoot,"swept-back-top",at(0,headY+0.005,headZ-headD*0.28),
      new THREE.Vector3(headW*0.98,h*0.010,headD*1.04),hairLight,24);
    maleEllipsoid(hairRoot,"swept-back-lock",at(0,headY-0.002,headZ-headD*0.78),
      new THREE.Vector3(headW*0.50,h*0.009,headD*0.48),hair,20);
  }
  if (style === "curly") {
    // Curls sit on the scalp cap in concentric rows, with no raised crown
    // floating above the skull.
    for(let i=0;i<28;i++){
      const angle=i*2.399, ring=[0.28,0.55,0.80,0.96][i%4];
      const x=Math.cos(angle)*headW*0.92*ring;
      const z=Math.sin(angle)*headD*0.82*ring;
      // Individual curls hug the measured crown; avoid a raised ring or
      // a broad helmet-shaped surface across the forehead.
      const surfaceY=(headTop-skinBounds.min.y)/h-h*0.002/h-h*0.004*ring*ring/h;
      maleEllipsoid(hairRoot,"curl-"+i,at(x,surfaceY,headZ+z),
        new THREE.Vector3(headW*0.105,h*0.0055,headD*0.105),i%3?hair:hairLight,14);
    }
  }
  if (style === "long") {
    for(const side of [-1,1]) maleEllipsoid(hairRoot,"long-side-lock",at(side*headW*0.91,headY-0.035,headZ-headD*0.06),new THREE.Vector3(headW*0.22,h*0.055,headD*0.27),hair,18);
    maleEllipsoid(hairRoot,"long-back-hair",at(0,headY-0.043,headZ-headD*0.78),new THREE.Vector3(headW*0.85,h*0.060,headD*0.25),hairLight,18);
  }
  // Place the eyes inside the measured facial width and seat them just
  // proud of the ray-cast skin surface so the whites do not float in front.
  for(const side of [-1,1]){
    const eyeX=skullCenter.x+side*headW*0.27;
    const eyeY=headTop-h*0.073;
    const surfaceZ=frontSurfaceAt(eyeX,eyeY);
    const eye=new THREE.Vector3(eyeX,eyeY,surfaceZ+h*0.0020);
    maleEllipsoid(eyesRoot,"eye-white",eye,new THREE.Vector3(headW*0.105,h*0.0052,h*0.0042),white,28);
    maleEllipsoid(eyesRoot,"eye-iris",new THREE.Vector3(eyeX,eyeY,surfaceZ+h*0.0048),new THREE.Vector3(headW*0.050,h*0.0038,h*0.0024),iris,22);
    maleEllipsoid(eyesRoot,"eye-pupil",new THREE.Vector3(eyeX,eyeY,surfaceZ+h*0.0060),new THREE.Vector3(headW*0.026,h*0.0028,h*0.0016),pupil,18);
  }
  // Facial-hair presets: clean, stubble, moustache, goatee, short beard, full beard.
  const facial = appearance.facialHair || "clean";
  if (facial === "stubble") {
    for(let i=0;i<42;i++){
      const x=((i*17)%41-20)/20, y=((i*13)%17-8)/8;
      maleEllipsoid(facialHairRoot,"stubble-"+i,at(x*headW*0.72,0.910+y*0.010,0.17),new THREE.Vector3(w*0.0017,h*0.0018,d*0.0012),beard,8);
    }
  }
  if (["moustache","goatee","short-beard","full-beard"].includes(facial)) {
    maleEllipsoid(facialHairRoot,"moustache-left",at(-headW*0.20,0.914,0.17),new THREE.Vector3(headW*0.27,h*0.006,d*0.010),beard,16);
    maleEllipsoid(facialHairRoot,"moustache-right",at(headW*0.20,0.914,0.17),new THREE.Vector3(headW*0.27,h*0.006,d*0.010),beard,16);
  }
  if (["goatee","short-beard","full-beard"].includes(facial))
    maleEllipsoid(facialHairRoot,"goatee",at(0,0.900,0.17),new THREE.Vector3(headW*0.32,h*0.018,d*0.012),beard,18);
  if (["short-beard","full-beard"].includes(facial))
    maleEllipsoid(facialHairRoot,"beard-jaw",at(0,0.902,0.14),new THREE.Vector3(headW*0.86,h*(facial==="full-beard"?0.030:0.020),headD*0.55),beard,20);
  // Six selectable external-anatomy proportion presets. Hidden beneath boxers.
  const genital = new THREE.Group(); genital.name = "male-genital-anatomy";
  const variants = [
    {width:.78,length:.78,depth:.82,shape:.92,erect:false},
    {width:.92,length:.92,depth:.94,shape:1,erect:false},
    {width:1,length:1,depth:1,shape:1,erect:false},
    {width:1.16,length:1.08,depth:1.12,shape:1.08,erect:false},
    {width:.88,length:1.12,depth:1.14,shape:1,erect:true},
    {width:1,length:1.24,depth:1.20,shape:1.05,erect:true},
    {width:1.14,length:1.36,depth:1.28,shape:1.10,erect:true}
  ];
  const preset=Math.max(0,Math.min(6,Number(appearance.genitalPreset??2)));
  const variant=variants[preset], anatomyMaterial=skin.clone();
  // Treat the naturally flattened front of the pelvic source mesh as a shared
  // mounting bed. Each lobe is seated into the measured skin surface so the
  // rear volume remains integrated while the front silhouette stays rounded.
  const pelvisY=skinBounds.min.y+h*0.462;
  const depthUnit=h/d;
  const mountX=0;
  const mountSurface=frontSurfaceAt(center.x+mountX,pelvisY);
  const mountZ=(mountSurface-center.z)/d;
  const lobeRadiusZ=h*0.0120;
  const lobeRadiusY=h*0.0150;
  const lobeRadiusX=w*0.0160*variant.width;
  const lobeOffset=w*0.0085*variant.width;
  const lobeAt=(x)=>{
    const surface=frontSurfaceAt(center.x+x,pelvisY);
    // Keep each lobe partly buried in the shared envelope. This avoids a
    // pair of visibly separate balls sitting on top of the pelvic surface.
    return at(x,0.462,(surface-center.z+lobeRadiusZ*0.18)/d);
  };
  // The continuous outer envelope establishes one clean silhouette. The two
  // smaller lobes blend into it, while the same fixed bed is reused by every
  // selectable shaft preset.
  maleEllipsoid(genital,"external-anatomy-mount",at(0,0.462,mountZ+(h*0.0080*0.18)/d),
    new THREE.Vector3(w*.038,h*.0185,h*.0110),anatomyMaterial,40);
  maleEllipsoid(genital,"external-anatomy-scrotum-envelope",at(0,0.462,mountZ+(h*0.0080*0.34)/d),
    new THREE.Vector3(w*.040,h*.0195,h*.0130),anatomyMaterial,40);
  maleEllipsoid(genital,"external-anatomy-scrotum-left",lobeAt(-lobeOffset),
    new THREE.Vector3(lobeRadiusX,lobeRadiusY,lobeRadiusZ),anatomyMaterial,36);
  maleEllipsoid(genital,"external-anatomy-scrotum-right",lobeAt(lobeOffset),
    new THREE.Vector3(lobeRadiusX,lobeRadiusY*1.02,lobeRadiusZ*1.04),anatomyMaterial,36);
  // The root overlaps the shared mounting bed slightly, so changing presets
  // never leaves a gap between the fixed base and the selectable anatomy.
  const attachZ=mountZ+(lobeRadiusZ*0.72)/d;
  // The shaft's long axis follows the body's vertical axis (Y); Z is only
  // its shallow front projection. The previous depth-first ellipsoid looked
  // like a thin line in the front view and did not join the shared base cleanly.
  maleEllipsoid(genital,"external-anatomy-root",at(0,0.491,attachZ+depthUnit*.003),
    new THREE.Vector3(w*.018*variant.width,h*.010*variant.shape,h*.0065*variant.depth),anatomyMaterial,32);
  const shaft=maleEllipsoid(genital,"external-anatomy-shaft",at(0,0.477,attachZ+depthUnit*.007),
    new THREE.Vector3(w*.0175*variant.width,h*.020*variant.length,h*.0075*variant.depth),anatomyMaterial,36);
  const glans=maleEllipsoid(genital,"external-anatomy-glans",at(0,0.461,attachZ+depthUnit*.009),
    new THREE.Vector3(w*.0165*variant.width,h*.0095*variant.shape,h*.008*variant.depth),anatomyMaterial,32);
  if(variant.erect){shaft.rotation.x=-0.12;glans.rotation.x=-0.12;}
  genital.visible=!clothingVisible; group.add(genital);
  const pubic = new THREE.Group(); pubic.name="male-pubic-hair";
  const pubicMaterial=hair.clone();
  // Always build the independent pubic-hair attachment; the preference controls
  // visibility only, so toggling it on does not require rebuilding the model.
  for(let i=0;i<17;i++){
    const x=(i-8)/8*w*.045, y=.472+((i%3)-1)*.002;
    const curve=new THREE.CatmullRomCurve3([at(x,y,attachZ+d*.002/d),at(x*0.88,y+.007,attachZ+d*.006/d),at(x*0.72,y+.012,attachZ+d*.002/d)]);
    pubic.add(new THREE.Mesh(new THREE.TubeGeometry(curve,5,Math.max(.0007,w*.0014),4,false),pubicMaterial));
  }
  pubic.visible=!clothingVisible && appearance.pubicHair!==false; group.add(pubic);
  group.userData.genital=genital; group.userData.pubic=pubic; group.userData.attachments={hair:hairRoot,eyes:eyesRoot,facialHair:facialHairRoot,genital,pubic};
  return group;
}
function applyMaleAppearance(flat={}) {
  if(currentModel!=="original"||!skinRoot||!bounds)return;
  const appearance={
    hairStyle:flat.hairStyle||"bald", facialHair:flat.facialHair||"clean",
    eyeColor:flat.eyeColor||"blue", skinTone:Number(flat.skinTone??0),
    pubicHair:flat.pubicHair!==false, genitalPreset:Number(flat.genitalPreset??2)
  };
  const tone=maleSkinTones[Math.max(0,Math.min(5,appearance.skinTone))];
  maleSkinMeshes.forEach(mesh=>{
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    materials.forEach(material=>material.color?.set(tone));
  });
  const signature=JSON.stringify(appearance);
  if(signature===maleAppearanceSignature)return;
  if(maleAppearanceRoot){
    maleAppearanceRoot.parent?.remove(maleAppearanceRoot);
    maleAppearanceRoot.traverse(object=>{object.geometry?.dispose();if(object.material){(Array.isArray(object.material)?object.material:[object.material]).forEach(material=>material.dispose());}});
  }
  maleAppearanceRoot=createMaleAppearance(bounds,appearance); maleAppearanceRoot.position.copy(modelRoot.position).negate(); modelRoot.add(maleAppearanceRoot);
  maleAppearanceSignature=signature;
  const genital=maleAppearanceRoot.userData.genital, pubic=maleAppearanceRoot.userData.pubic;
  if(genital)genital.visible=!clothingVisible;
  if(pubic)pubic.visible=!clothingVisible&&appearance.pubicHair;
}
function createMaleUnderwear(skinBounds) {
  const group = new THREE.Group(); group.name = "underwear";
  const size = skinBounds.getSize(new THREE.Vector3()), center = skinBounds.getCenter(new THREE.Vector3());
  const bodyHeight = size.y, bodyWidth = size.x;
  const half = bodyWidth * 0.205, topHalf = half * 0.94, innerHalf = half * 0.46;
  const topY = skinBounds.min.y + bodyHeight * 0.535, hemY = skinBounds.min.y + bodyHeight * 0.425, crotchY = skinBounds.min.y + bodyHeight * 0.395;
  const garmentMaterial = new THREE.MeshStandardMaterial({ color: 0x263f5b, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  const makeLegShape = legSide => {
    const sign = legSide < 0 ? -1 : 1, shape = new THREE.Shape();
    shape.moveTo(0, topY);
    shape.bezierCurveTo(sign * topHalf * 0.48, topY + bodyHeight * 0.004, sign * topHalf * 0.88, topY - bodyHeight * 0.018, sign * topHalf, topY - bodyHeight * 0.045);
    shape.bezierCurveTo(sign * half * 1.02, topY - bodyHeight * 0.075, sign * half * 0.98, hemY + bodyHeight * 0.045, sign * half * 0.82, hemY);
    shape.quadraticCurveTo(sign * innerHalf * 0.92, hemY - bodyHeight * 0.012, sign * innerHalf * 0.62, crotchY + bodyHeight * 0.012);
    shape.quadraticCurveTo(sign * innerHalf * 0.32, crotchY - bodyHeight * 0.002, 0, crotchY + bodyHeight * 0.004);
    shape.lineTo(0, topY); return shape;
  };
  const makeGarment = side => {
    const panels = new THREE.Group(); panels.name = side > 0 ? "brief-front-panels" : "brief-rear-panels";
    for (const legSide of [-1, 1]) {
      const geometry = new THREE.ShapeGeometry(makeLegShape(legSide), 32), position = geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), xRatio = Math.min(0.98, Math.abs(x) / (bodyWidth * 0.5));
        const yRatio = Math.min(0.92, Math.abs((y - (topY + hemY) * 0.5) / (bodyHeight * 0.105)));
        const surface = Math.sqrt(Math.max(0.025, 1 - xRatio * xRatio * 0.72 - yRatio * yRatio * 0.28));
        position.setZ(i, center.z + side * (size.z * 0.505 * surface + 0.006));
      }
      position.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, garmentMaterial.clone());
      mesh.name = side > 0 ? "athletic-brief-front" : "athletic-brief-back"; panels.add(mesh);
    }
    group.add(panels);
  };
  makeGarment(1); makeGarment(-1);
  const bandMaterial = new THREE.MeshStandardMaterial({ color: 0x54799e, roughness: 0.72 });
  for (const side of [1, -1]) {
    const points = [];
    for (let i = 0; i <= 20; i++) {
      const x = -topHalf + (topHalf * 2 * i / 20), ratio = Math.min(0.98, Math.abs(x) / (bodyWidth * 0.5));
      const surface = Math.sqrt(Math.max(0.025, 1 - ratio * ratio * 0.72));
      points.push(new THREE.Vector3(center.x + x, topY - bodyHeight * 0.006, center.z + side * (size.z * 0.505 * surface + 0.012)));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, bodyHeight * 0.008, 8, false), bandMaterial.clone());
    mesh.name = side > 0 ? "brief-front-waistband" : "brief-rear-waistband"; group.add(mesh);
  }
  return group;
}
function createSkinMicrotexture() {
  const size = 256, pixels = new Uint8Array(size * size); let seed = 73421;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fine = ((seed >>> 24) / 255 - 0.5) * 13;
    const wave = Math.sin(x * 0.19 + Math.sin(y * 0.07)) * 1.8 + Math.sin(y * 0.13 + Math.cos(x * 0.05)) * 1.5;
    pixels[y * size + x] = Math.max(0, Math.min(255, 128 + fine + wave));
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(3, 3);
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
function smoothFemaleSkinSurface(skin) {
  // Breast shaping is performed from the immutable base vertices in applyDraft.
  // This function deliberately does not move torso vertices: doing so here
  // caused cumulative broad chest/rib-cage deformation on repeated slider input.
  if (!skin) return;
  skin.traverse(object => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return;
    object.geometry.computeVertexNormals();
    object.geometry.computeBoundingBox();
    object.geometry.computeBoundingSphere();
  });
}

function makeBriefMaterial(source, initialBounds) {
  const material = source.clone();
  const centerX = (initialBounds.min.x + initialBounds.max.x) / 2, width = (initialBounds.max.x - initialBounds.min.x) * 0.39;
  const bottom = initialBounds.min.y + (initialBounds.max.y - initialBounds.min.y) * 0.365, top = initialBounds.min.y + (initialBounds.max.y - initialBounds.min.y) * 0.565;
  const uniform = { value: new THREE.Vector4(centerX, width, bottom, top) };
  const clothingUniform = { value: clothingVisible ? 1 : 0 };
  material.userData.herBriefUniform = uniform; material.userData.herClothingUniform = clothingUniform; clothingUniforms.push(clothingUniform);
  material.onBeforeCompile = shader => {
    shader.uniforms.herBriefs = uniform; shader.uniforms.herClothingEnabled = clothingUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHerBriefWorld;\nvarying vec3 vHerSkinLocal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHerBriefWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHerSkinLocal = transformed;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHerBriefWorld;\nvarying vec3 vHerSkinLocal;\nuniform vec4 herBriefs;\nuniform float herClothingEnabled;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat herNX = vHerSkinLocal.x * 0.5 + 0.5;\nfloat herNY = vHerSkinLocal.y * 0.5 + 0.5;\nfloat herFront = smoothstep(0.005, 0.025, vHerSkinLocal.z);\nfloat herX = abs(vHerBriefWorld.x - herBriefs.x);\nfloat herWidth = herBriefs.y;\nfloat herBottom = herBriefs.z;\nfloat herTop = herBriefs.w;\nfloat herLegEdge = herBottom + 0.035 * smoothstep(herWidth * 0.48, herWidth, herX);\nfloat herBriefMask = step(herX, herWidth) * step(herLegEdge, vHerBriefWorld.y) * step(vHerBriefWorld.y, herTop);\nfloat herCupL = length(vec2((herNX - 0.435) / 0.079, (herNY - 0.735) / 0.052));\nfloat herCupR = length(vec2((herNX - 0.565) / 0.079, (herNY - 0.735) / 0.052));\nfloat herBraCups = (1.0 - smoothstep(0.88, 1.02, min(herCupL, herCupR))) * herFront;\nfloat herBraBand = (1.0 - smoothstep(0.006, 0.018, abs(herNY - 0.682))) * step(0.37, herNX) * (1.0 - step(0.63, herNX)) * herFront;\nfloat herClothingMask = max(herBriefMask, max(herBraCups, herBraBand)) * herClothingEnabled;\nvec3 herBlue = vec3(0.035, 0.19, 0.78);\ndiffuseColor.rgb = mix(diffuseColor.rgb, herBlue, herClothingMask);\nfloat herAreolaL = length(vec2((herNX - 0.435) / 0.013, (herNY - 0.735) / 0.011));\nfloat herAreolaR = length(vec2((herNX - 0.565) / 0.013, (herNY - 0.735) / 0.011));\nfloat herNippleL = length(vec2((herNX - 0.435) / 0.0038, (herNY - 0.735) / 0.0038));\nfloat herNippleR = length(vec2((herNX - 0.565) / 0.0038, (herNY - 0.735) / 0.0038));\nfloat herAreolaMask = (1.0 - smoothstep(0.72, 1.0, min(herAreolaL, herAreolaR))) * herFront;\nfloat herNippleMask = (1.0 - smoothstep(0.58, 1.0, min(herNippleL, herNippleR))) * herFront;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.23, 0.25), herAreolaMask * 0.68);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.20, 0.24), herNippleMask * 0.82);");

  };
  material.customProgramCacheKey = () => "optimum-her-painted-blue-briefs-v1"; material.needsUpdate = true; briefUniforms.push(uniform); return material;
}
function applyFemaleSkinPresentation(root) {
  femaleMicrotexture = createSkinMicrotexture();
  const skinBounds = new THREE.Box3().setFromObject(root);
  root.traverse(object => {
    if (!object.isMesh) return;
    object.frustumCulled = false;
    const originals = Array.isArray(object.material) ? object.material : [object.material];
    const briefs = originals.map(original => {
      const base = original.clone(); base.color.set("#d8a88d"); base.side = THREE.DoubleSide; base.roughness = 0.78; base.metalness = 0;
      base.bumpMap = femaleMicrotexture; base.bumpScale = 0.0045; return makeBriefMaterial(base, skinBounds);
    });
    object.material = Array.isArray(object.material) ? briefs : briefs[0];
  });
}
function updateBriefUniforms() {
  if (currentModel !== "her" || !skinRoot || !briefUniforms.length) return;
  const box = new THREE.Box3().setFromObject(skinRoot), size = box.getSize(new THREE.Vector3());
  const centerX = (box.min.x + box.max.x) / 2, width = size.x * 0.39, bottom = box.min.y + size.y * 0.365, top = box.min.y + size.y * 0.565;
  briefUniforms.forEach(uniform => uniform.value.set(centerX, width, bottom, top));
}
function setClothingVisible(enabled) {
  clothingVisible = !!enabled;
  if (currentModel === "original" && layerRoots.underwear) layerRoots.underwear.visible = clothingVisible;
  if (currentModel === "original") { if (maleAppearanceRoot?.userData.genital) maleAppearanceRoot.userData.genital.visible = !clothingVisible; if (maleAppearanceRoot?.userData.pubic) maleAppearanceRoot.userData.pubic.visible = !clothingVisible && Object.assign({}, ...Object.values(latestDraft || {})).pubicHair !== false; }
  clothingUniforms.forEach(uniform => { uniform.value = clothingVisible ? 1 : 0; });
}
function setLayerVisibility() {
  if (!modelRoot) return;
  if (currentModel === "original") Object.entries(layerRoots).forEach(([name, group]) => { group.visible = name === "skin" || (name === "underwear" && clothingVisible); });
  else ["skin", "muscles", "skeleton", "organs", "vessels", "nerves"].forEach(name => { const group = modelRoot.getObjectByName(name); if (group) group.visible = name === "skin"; });
}
async function loadModel(model) {
  const token = ++loadToken; currentModel = model; latestDraft = null; briefUniforms = []; clothingUniforms = []; disposeModel();
  setStatus("LOADING MODEL"); message(model === "her" ? "Loading the HER female model…" : "Building the new male model…");
  try {
    init();
    modelRoot = new THREE.Group(); modelRoot.name = "StudioModel";
    if (model === "original") {
      // Use the anatomically detailed male skin mesh from the same Open Anatomy
      // release as HER. This replaces the visibly primitive ellipsoid body.
      const loader = new GLTFLoader().setMeshoptDecoder(ThreeMeshoptDecoder);
      const gltf = await loader.loadAsync("../assets/anatomy/anatomy-male.glb");
      if (token !== loadToken) return;
      skinRoot = gltf.scene.getObjectByName("skin");
      if (!skinRoot) throw new Error("Original male source is missing its skin layer.");
      // Studio edits the realistic skin surface only. The source package also
      // contains internal anatomy systems; they are intentionally not imported
      // into this body-proportion editor.
      for (const child of [...gltf.scene.children]) if (child !== skinRoot) gltf.scene.remove(child);
      modelRoot.add(gltf.scene);
      scene.add(modelRoot);
      modelRoot.updateMatrixWorld(true);
      for (let node = skinRoot; node; node = node.parent) node.visible = true;
      skinRoot.traverse(object => { object.visible = true; });
      prepareGeometryPositions(skinRoot);
      // Diagnostic baseline: preserve the source topology unchanged. The previous
      // vertex-warp cleanup created visible pinching/striations in the groin.
      // This branch deliberately tests whether those artifacts originate in
      // the cleanup pass or are already present in the supplied source mesh.
      skinRoot.userData.embeddedGenitalVerticesFlattened = 0;
      skinRoot.userData.genitalCleanupMode = "source-unmodified-diagnostic";
      skinRoot.userData.baseModel = "open-anatomy-male-v0.1.0";
      skinRoot.userData.humanBody = {layer:"skin",formatVersion:1,parts:["male-skin"]};
      let maleVertexCount = 0, maleTriangleCount = 0;
      skinRoot.traverse(object => {
        if (!object.isMesh || !object.geometry?.attributes?.position) return;
        const count = object.geometry.attributes.position.count;
        maleVertexCount += count;
        maleTriangleCount += (object.geometry.index?.count || count) / 3;
        object.geometry.setAttribute("_part", new THREE.Float32BufferAttribute(new Float32Array(count),1));
      });
      skinRoot.userData.vertexCount = maleVertexCount;
      skinRoot.userData.triangleCount = maleTriangleCount;
      maleBaseRoot = skinRoot;
      layerRoots.skin = skinRoot;
      applyMaleSkinPresentation(skinRoot);
      const skinBounds = new THREE.Box3().setFromObject(skinRoot);
      const underwear = createMaleUnderwear(skinBounds);
      modelRoot.add(underwear);
      layerRoots.underwear = underwear;
    } else {
      const loader = new GLTFLoader().setMeshoptDecoder(ThreeMeshoptDecoder);
      const gltf = await loader.loadAsync("../assets/anatomy/anatomy-female.glb");
      if (token !== loadToken) return;
      modelRoot.add(gltf.scene); scene.add(modelRoot); modelRoot.updateMatrixWorld(true);
      skinRoot = modelRoot.getObjectByName("skin");
      if (!skinRoot) throw new Error("HER female source is missing its skin layer.");
      // Some source GLBs mark nested nodes hidden. Explicitly reveal the complete
      // skin branch and its ancestors before considering the model loaded.
      for (let node = skinRoot; node; node = node.parent) node.visible = true;
      skinRoot.traverse(object => { object.visible = true; });
      prepareGeometryPositions(modelRoot); applyFemaleSkinPresentation(skinRoot);
    }
    if (token !== loadToken) return;
    modelRoot.updateMatrixWorld(true);
    let skinBounds = new THREE.Box3().setFromObject(skinRoot);
    if (skinBounds.isEmpty()) throw new Error("The " + (model === "her" ? "HER female" : "Original") + " skin layer has no visible geometry.");
    const center = skinBounds.getCenter(new THREE.Vector3()), size = skinBounds.getSize(new THREE.Vector3());
    if (![size.x, size.y, size.z].every(Number.isFinite) || size.length() < 0.01) throw new Error("The loaded skin layer has invalid or zero-sized geometry.");
    modelRoot.position.sub(center); modelRoot.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(skinRoot);
    controls.target.set(0, 0, 0);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const distance = Math.max(0.5, sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.25);
    camera.position.set(0, 0, distance); camera.near = Math.max(0.001, distance / 100); camera.far = distance * 20; camera.updateProjectionMatrix();
    controls.minDistance = Math.max(0.15, sphere.radius * 0.2); controls.maxDistance = Math.max(8, sphere.radius * 12); controls.update();
    captureBaseGeometry(); setLayerVisibility(); setClothingVisible(clothingVisible); setWireframe(wireframe);
    applyDraft(window.OptimumStudioState?.() || {});
    scene.updateMatrixWorld(true); renderer.render(scene, camera);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const visibleMeshes = [];
    skinRoot.traverse(object => { if (object.isMesh && object.visible && object.geometry?.attributes?.position) visibleMeshes.push(object); });
    if (!visibleMeshes.length) throw new Error("The " + (model === "her" ? "HER female" : "Original") + " model loaded, but has no visible skin meshes to render.");
    if (!frustum.intersectsSphere(bounds.getBoundingSphere(new THREE.Sphere()))) throw new Error("The " + (model === "her" ? "HER female" : "Original") + " model is outside the camera view.");
    if (!renderer.info.render.calls) throw new Error("The " + (model === "her" ? "HER female" : "Original") + " model produced no render draw calls.");
    const renderProof = getRenderDiagnostics();
    if (renderProof.renderedPixelCount < 1000) throw new Error("The " + (model === "her" ? "HER female" : "Original") + " model did not produce enough visible pixels in the viewport.");
    setStatus("MODEL CONNECTED", true);
    host.querySelector(".viewport-message")?.remove();
  } catch (error) {
    if (token !== loadToken) return;
    console.error("Optimum Model Studio model load failed", error);
    setStatus("MODEL LOAD FAILED"); message("The model could not be loaded. " + (error?.message || "Check the connection and refresh to retry."));
  }
}
const clamp01 = n => Math.max(0, Math.min(1, n));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const band = (a, b, fade, t) => smooth(a, a + fade, t) * (1 - smooth(b - fade, b, t));
const delta = value => ((Number(value ?? 50) - 50) / 50);
function isVisibleInScene(object) {
  let current = object; while (current) { if (!current.visible) return false; current = current.parent; } return true;
}
function applyDraft(draft, options = {}) {
  latestDraft = draft || {};
  if (!modelRoot || !meshBases.length) return;
  const flat = Object.assign({}, ...Object.values(latestDraft)), height = 1 + delta(flat.height) * 0.12;
  const yMin = bounds.min.y, yMax = bounds.max.y, h = Math.max(0.001, yMax - yMin), v = new THREE.Vector3();
  const herSkinMeshes = new Set();
  if (currentModel === "her" && skinRoot) skinRoot.traverse(object => { if (object.isMesh) herSkinMeshes.add(object); });
  for (const item of meshBases) {
    const { mesh, array, attr } = item; mesh.updateWorldMatrix(true, false);
    const worldMatrix = mesh.matrixWorld, inverseWorldMatrix = worldMatrix.clone().invert();
    for (let i = 0; i < array.length; i += 3) {
      v.set(array[i], array[i + 1], array[i + 2]).applyMatrix4(worldMatrix);
      const t = clamp01((v.y - yMin) / h), ax = Math.abs(v.x);
      const armZone = band(0.51,0.88,0.06,t) * smooth(0.13,0.30,ax);
      const forearmZone = band(0.42,0.64,0.05,t) * smooth(0.13,0.30,ax);
      const thighZone = band(0.27,0.49,0.05,t) * smooth(0.025,0.22,ax);
      const calfZone = band(0.07,0.29,0.05,t) * smooth(0.025,0.20,ax);
      const upperArmLengthZone = band(0.58,0.85,0.05,t) * smooth(0.13,0.30,ax);
      const thighLengthZone = band(0.29,0.50,0.05,t) * smooth(0.025,0.22,ax);
      const lowerLegLengthZone = band(0.08,0.31,0.05,t) * smooth(0.025,0.20,ax);
      const shoulderZone = band(0.72,0.91,0.07,t), chestZone = band(0.63,0.79,0.07,t);
      const waistZone = band(0.48,0.61,0.05,t), pelvisZone = band(0.36,0.51,0.06,t);
      const bodyWidth = 1 + delta(flat.bodyWidth) * 0.12;
      const shoulder = 1 + delta(flat.shoulderWidth) * 0.17 * shoulderZone;
      const chest = 1 + delta(flat.chestWidth) * 0.15 * chestZone;
      const waist = 1 + delta(flat.waistWidth) * 0.17 * waistZone;
      const hips = 1 + delta(flat.hipWidth) * 0.17 * pelvisZone;
      const arms = 1 + delta(flat.upperArmSize) * 0.13 * armZone + delta(flat.forearmSize) * 0.10 * band(0.48,0.69,0.05,t) * smooth(0.13,0.30,ax);
      const legs = 1 + delta(flat.thighSize) * 0.14 * thighZone + delta(flat.calfSize) * 0.12 * calfZone;
      v.x *= bodyWidth * shoulder * chest * waist * hips * arms * legs;
      const chestDepth = 1 + delta(flat.chestDepth) * 0.14 * chestZone;
      const waistDepth = 1 + delta(flat.waistDepth) * 0.14 * waistZone;
      const pelvisDepth = 1 + delta(flat.pelvisDepth) * 0.14 * pelvisZone;
      const glutes = 1 + delta(flat.gluteVolume) * 0.16 * pelvisZone;
      v.z *= chestDepth * waistDepth * pelvisDepth * (v.z < 0 ? glutes : 1);
      if (currentModel === "her" && herSkinMeshes.has(mesh)) {
        // Two independent, localized breast influence fields. All coordinates
        // are measured against the female base-body bounds, not the rib cage.
        const bodyWidth = Math.max(0.001, bounds.max.x - bounds.min.x);
        const bodyDepth = Math.max(0.001, bounds.max.z - bounds.min.z);
        const depthT = (v.z - bounds.min.z) / bodyDepth;
        const frontSurface = smooth(0.58, 0.84, depthT);
        const centerY = yMin + h * 0.705;
        const spacing = delta(flat.breastSpacing) * bodyWidth * 0.035;
        const volume = delta(flat.breastVolume);
        const projection = delta(flat.breastProjection);
        const shapeValue = Number(flat.breastShape ?? 0);
        const shapeIndex = shapeValue > 4 ? Math.round(shapeValue / 25) : Math.round(shapeValue);
        const profile = [
          { upper: 1.00, lower: 1.00, width: 1.00 }, // round
          { upper: 0.78, lower: 1.16, width: 0.96 }, // teardrop
          { upper: 0.88, lower: 1.18, width: 0.92 }, // bell
          { upper: 0.92, lower: 0.92, width: 0.90 }, // athletic
          { upper: 1.00, lower: 1.00, width: 1.08 }  // wide-set
        ][Math.max(0, Math.min(4, shapeIndex))];
        for (const side of [-1, 1]) {
          const breastX = side * (bodyWidth * 0.135 + spacing);
          const dx = (v.x - breastX) / (bodyWidth * 0.105 * profile.width * (1 + volume * 0.12));
          const dy = (v.y - centerY) / (h * 0.050);
          const verticalProfile = dy < 0 ? profile.upper : profile.lower;
          const influence = Math.exp(-2.15 * dx * dx - 2.0 * dy * dy) * frontSurface;
          // Volume changes local fullness; projection changes forward depth.
          v.z += bodyWidth * (0.052 * volume + 0.068 * projection) * influence * verticalProfile;
          // Spacing moves each breast's own footprint, never the sternum/ribs.
          v.x += side * spacing * 0.45 * influence;
        }
      }
      const pelvisPivot = yMin + h * 0.48, shoulderPivot = yMin + h * 0.82, elbowPivot = yMin + h * 0.60, kneePivot = yMin + h * 0.30;
      const ratio = delta(flat.torsoLeg); let y = v.y;
      y = pelvisPivot + (y - pelvisPivot) * (y >= pelvisPivot ? 1 + ratio * 0.06 : 1 - ratio * 0.06);
      y += (y - shoulderPivot) * delta(flat.upperArmLength) * 0.12 * upperArmLengthZone;
      y += (y - elbowPivot) * delta(flat.forearmLength) * 0.12 * forearmZone;
      y += (y - pelvisPivot) * delta(flat.thighLength) * 0.12 * thighLengthZone;
      y += (y - kneePivot) * delta(flat.lowerLegLength) * 0.12 * lowerLegLengthZone;
      v.y = y * height; v.applyMatrix4(inverseWorldMatrix); attr.setXYZ(i / 3, v.x, v.y, v.z);
    }
    attr.needsUpdate = true;
    if (isVisibleInScene(mesh)) mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
  }
  if(currentModel==="her"&&options.applySurface!==false)smoothFemaleSkinSurface(skinRoot);
  updateBriefUniforms();
  applyMaleAppearance(flat);
}
function showSource() {
  if (!modelRoot || !meshBases.length) return false;
  for (const item of meshBases) {
    item.attr.array.set(item.array); item.attr.needsUpdate = true;
    if (item.normalArray) item.mesh.geometry.setAttribute("normal", new THREE.Float32BufferAttribute(item.normalArray.slice(), 3));
    else item.mesh.geometry.deleteAttribute("normal");
    if (!item.normalArray && isVisibleInScene(item.mesh)) item.mesh.geometry.computeVertexNormals();
    item.mesh.geometry.computeBoundingSphere();
  }
  if(currentModel==="her")smoothFemaleSkinSurface(skinRoot);
  updateBriefUniforms(); return true;
}
function showEdited() { if (!modelRoot) return false; applyDraft(latestDraft || window.OptimumStudioState?.() || {}); return true; }
function resetModel(draft={}) {
  if (!modelRoot) return false;
  if (currentModel === "original") maleAppearanceSignature = "";
  setClothingVisible(false);
  setWireframe(false);
  applyDraft(draft);
  setView("front");
  scene.updateMatrixWorld(true);
  renderer?.render(scene,camera);
  return true;
}
function setView(view) {
  if (!modelRoot || !bounds) return;
  const size = bounds.getSize(new THREE.Vector3()), d = Math.max(size.y,size.x,size.z) * 2.2;
  const positions = { front:[0,0,d], side:[d,0,0], back:[0,0,-d], three:[d*0.72,d*0.12,d*0.72] };
  const p = positions[view] || positions.front; camera.position.set(p[0],p[1],p[2]); controls.target.set(0,0,0); controls.update();
}
function setCameraFocus(focus="body") {
  if (!modelRoot || !camera || !controls) return false;
  const box = new THREE.Box3().setFromObject(maleBaseRoot || modelRoot);
  if (box.isEmpty()) return false;
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const targets = {
    head: { y: box.max.y - size.y*0.055, distance: size.y*0.235 },
    pelvis: { y: box.min.y + size.y*0.465, distance: size.y*0.285 },
    body: { y: center.y, distance: Math.max(size.y,size.x,size.z)*2.2 }
  };
  const selected = targets[focus] || targets.body;
  controls.target.set(center.x, selected.y, center.z);
  camera.position.set(center.x, selected.y, center.z + selected.distance);
  controls.minDistance = Math.min(controls.minDistance, selected.distance*0.55);
  camera.near = Math.min(camera.near, selected.distance*0.02);
  camera.updateProjectionMatrix();
  controls.update();
  scene.updateMatrixWorld(true);
  renderer?.render(scene,camera);
  return { focus, target:[center.x,selected.y,center.z], distance:selected.distance, bounds:[box.min.toArray(),box.max.toArray()] };
}
function setWireframe(enabled) {
  wireframe = !!enabled;
  const apply = root => root?.traverse(object => { if (object.isMesh) (Array.isArray(object.material)?object.material:[object.material]).forEach(material=>{material.wireframe=wireframe;material.needsUpdate=true;}); });
  apply(modelRoot); apply(maleAppearanceRoot);
}
function exportBinary(input) { return new Promise((resolve,reject)=>new GLTFExporter().parse(input,resolve,reject,{binary:true,onlyVisible:false})); }
function parseExport(buffer, decoder) { return new Promise((resolve,reject)=>new GLTFLoader().setMeshoptDecoder(decoder).parse(buffer,"",resolve,reject)); }
function inspectExport(gltf, expectedNames, requiredGroups, humanLayer = null) {
  const actualNames = new Set(), root = gltf.scene, metadata = [], meshDiagnostics = [];
  root.traverse(object => { if (object.name) actualNames.add(object.name); if (object.userData?.humanBody) metadata.push(object.userData.humanBody); });
  const missingNames = [...expectedNames].filter(name=>!actualNames.has(name));
  const missingGroups = requiredGroups.filter(name=>!root.getObjectByName(name));
  const layerMeta = humanLayer ? metadata.find(item=>item.layer===humanLayer && item.formatVersion===1) : null;
  let meshCount=0, invalidMeshes=0;
  root.traverse(object=>{
    if(!object.isMesh)return;
    meshCount++;
    const positions=object.geometry?.attributes?.position, normals=object.geometry?.attributes?.normal;
    if(!positions?.count||!normals?.count){invalidMeshes++;meshDiagnostics.push(object.name+": missing position or normal attributes");return;}
    for(let i=0;i<positions.count;i++) {
      if(!Number.isFinite(positions.getX(i))||!Number.isFinite(positions.getY(i))||!Number.isFinite(positions.getZ(i))) {
        invalidMeshes++;meshDiagnostics.push(object.name+": non-finite position at vertex "+i);break;
      }
    }
    if(humanLayer){
      const parts=object.geometry.getAttribute("_part")||object.geometry.getAttribute("_PART");
      if(!parts){invalidMeshes++;meshDiagnostics.push(object.name+": missing _part attribute; found "+Object.keys(object.geometry.attributes).join(","));return;}
      if(parts.count!==positions.count){invalidMeshes++;meshDiagnostics.push(object.name+": _part count "+parts.count+" differs from POSITION count "+positions.count);return;}
      if(!layerMeta?.parts?.length){invalidMeshes++;meshDiagnostics.push(object.name+": metadata part table missing or empty");return;}
      let bad=0,min=Infinity,max=-Infinity;
      for(let i=0;i<parts.count;i++){
        const value=parts.getX(i),part=Math.round(value);min=Math.min(min,part);max=Math.max(max,part);
        if(!Number.isFinite(value)||part<0||part>=layerMeta.parts.length){bad++;if(bad===1)meshDiagnostics.push(object.name+": invalid part index "+value+" at vertex "+i+" (part table length "+layerMeta.parts.length+")");}
      }
      if(bad){invalidMeshes++;meshDiagnostics.push(object.name+": "+bad+" invalid part indices; observed range "+min+".."+max);}
    }
  });
  if(missingNames.length||missingGroups.length||meshCount<1||invalidMeshes||(humanLayer&&!layerMeta)){
    if(humanLayer&&!layerMeta)meshDiagnostics.push("missing humanBody metadata for layer "+humanLayer+"; found layers "+metadata.map(item=>item.layer).join(","));
    throw new Error("Export validation failed ("+(humanLayer||"HER")+"): missing names "+missingNames.length+", groups "+missingGroups.join(",")+", meshes "+meshCount+", invalid "+invalidMeshes+". "+meshDiagnostics.join(" | "));
  }
  return meshCount;
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function makeZip(files) {
  const encoder = new TextEncoder(), localParts = [], centralParts = [];
  let offset = 0, centralSize = 0;
  for (const file of files) {
    const name = encoder.encode(file.name), data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
    const crc = crc32(data), local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true); lv.setUint16(12, 0, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true); local.set(name, 30);
    const central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true); cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
    central.set(name, 46);
    localParts.push(local, data); centralParts.push(central);
    offset += local.length + data.length; centralSize += central.length;
  }
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
  return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function exportModel(){
  if(!modelRoot)throw new Error("The 3D model is not ready.");
  const originalPosition=modelRoot.position.clone(),results=[],removedBumps=[],renamedPartAttributes=[];
  if(currentModel==="her")applyDraft(latestDraft||window.OptimumStudioState?.()||{},{applySurface:false});
  if(currentModel==="her"&&skinRoot)skinRoot.traverse(object=>{if(!object.isMesh)return;const mats=Array.isArray(object.material)?object.material:[object.material];mats.forEach(material=>{if(material.bumpMap){removedBumps.push({material,texture:material.bumpMap});material.bumpMap=null;material.needsUpdate=true;}});});
  if(currentModel==="original")modelRoot.traverse(object=>{
    if(!object.isMesh)return;
    const part=object.geometry.getAttribute("_part");
    if(part){object.geometry.deleteAttribute("_part");object.geometry.setAttribute("part",part);renamedPartAttributes.push({geometry:object.geometry,part});}
  });
  modelRoot.position.set(0,0,0);modelRoot.updateMatrixWorld(true);
  try{
    if(currentModel==="original"){
      for(const name of ["skin"]){
        const group=layerRoots[name],expected=new Set();
        group.traverse(object=>{if(object.name&&object.name!=="Scene")expected.add(object.name);if(object.isMesh)object.geometry.computeVertexNormals();});
        const buffer=await exportBinary(group),gltf=await parseExport(buffer,HumanMeshoptDecoder);
        const count=inspectExport(gltf,expected,[],name);
        results.push({buffer,name:"body-"+name+"-approved.glb",meshCount:count});
      }
      if(maleAppearanceRoot){
        const expected=new Set();
        maleAppearanceRoot.traverse(object=>{if(object.name)expected.add(object.name);});
        const buffer=await exportBinary(maleAppearanceRoot),gltf=await parseExport(buffer,HumanMeshoptDecoder);
        const count=inspectExport(gltf,expected,[]);
        results.push({buffer,name:"male-appearance-approved.glb",meshCount:count});
      }
    }else{
      const expected=new Set();
      modelRoot.traverse(object=>{if(object!==modelRoot&&object.name&&object.name!=="Scene")expected.add(object.name);if(object.isMesh)object.geometry.computeVertexNormals();});
      const buffer=await exportBinary(modelRoot),gltf=await parseExport(buffer,ThreeMeshoptDecoder);
      const count=inspectExport(gltf,expected,["skin","muscles","skeleton"]);
      results.push({buffer,name:"anatomy-female-approved.glb",meshCount:count});
    }
  }finally{
    modelRoot.position.copy(originalPosition);modelRoot.updateMatrixWorld(true);
    renamedPartAttributes.forEach(item=>{item.geometry.deleteAttribute("part");item.geometry.setAttribute("_part",item.part);});
    removedBumps.forEach(item=>{item.material.bumpMap=item.texture;item.material.needsUpdate=true;});
    applyDraft(latestDraft||window.OptimumStudioState?.()||{},{applySurface:true});
  }
  if(currentModel==="original"){
    const manifest={app:"Optimum Model Studio",model:"Original male",layers:["skin"],baseModel:"open-anatomy-male-v0.1.0",appearanceFile:maleAppearanceRoot?"male-appearance-approved.glb":null,files:results.map(result=>result.name),note:"The clean male skin base and all optional appearance features are exported as separate GLB files."};
    const files=results.map(result=>({name:result.name,data:result.buffer}));
    files.push({name:"manifest.json",data:new TextEncoder().encode(JSON.stringify(manifest,null,2))});
    downloadBlob(makeZip(files),"optimum-model-studio-original-approved.zip");
    return {meshCount:results.reduce((sum,result)=>sum+result.meshCount,0),fileName:"optimum-model-studio-original-approved.zip"};
  }
  downloadBlob(new Blob([results[0].buffer],{type:"model/gltf-binary"}),results[0].name);
  return {meshCount:results[0].meshCount,fileName:results[0].name};
}
function getStats(){
  let vertexCount=0,checksum=0;
  for(const item of meshBases){const a=item.attr.array;vertexCount+=a.length/3;const step=Math.max(3,Math.floor(a.length/120));for(let i=0;i<a.length;i+=step)checksum+=a[i]*(i+1);}
  return {meshCount:meshBases.length,vertexCount,checksum};
}
function getRenderDiagnostics(){
  if(!modelRoot||!skinRoot||!renderer||!camera) return {ready:false,visibleMeshCount:0,visibleVertexCount:0,drawCalls:0,inView:false};
  scene.updateMatrixWorld(true); camera.updateMatrixWorld(true); renderer.render(scene,camera);
  let visibleMeshCount=0,visibleVertexCount=0;
  skinRoot.traverse(object=>{if(object.isMesh&&object.visible&&object.geometry?.attributes?.position){visibleMeshCount++;visibleVertexCount+=object.geometry.attributes.position.count;}});
  const box=new THREE.Box3().setFromObject(skinRoot), sphere=box.getBoundingSphere(new THREE.Sphere());
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const gl = renderer.getContext(), pixels = new Uint8Array(renderer.domElement.width * renderer.domElement.height * 4);
  gl.readPixels(0, 0, renderer.domElement.width, renderer.domElement.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let renderedPixelCount = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const difference = Math.abs(pixels[i] - 11) + Math.abs(pixels[i + 1] - 20) + Math.abs(pixels[i + 2] - 32);
    if (difference > 28) renderedPixelCount++;
  }
  return {ready:true,visibleMeshCount,visibleVertexCount,drawCalls:renderer.info.render.calls,renderedPixelCount,inView:!box.isEmpty()&&frustum.intersectsSphere(sphere),boundsSize:box.getSize(new THREE.Vector3()).toArray(),canvasWidth:renderer.domElement.width,canvasHeight:renderer.domElement.height};
}
function getClothingState(){return {visible:clothingVisible,maleMeshVisible:!!layerRoots.underwear?.visible,femaleUniforms:clothingUniforms.map(uniform=>uniform.value)};}
function setMaleGenitalVisible(enabled){if(maleAppearanceRoot?.userData.genital)maleAppearanceRoot.userData.genital.visible=!!enabled;scene.updateMatrixWorld(true);renderer.render(scene,camera);}
function getMaleAppearanceDiagnostics(){
  const genital=maleAppearanceRoot?.userData.genital,pubic=maleAppearanceRoot?.userData.pubic,eyes=maleAppearanceRoot?.userData.attachments?.eyes,hair=maleAppearanceRoot?.userData.attachments?.hair;
  const box=genital?new THREE.Box3().setFromObject(genital):new THREE.Box3(),bodyBox=maleBaseRoot?new THREE.Box3().setFromObject(maleBaseRoot):new THREE.Box3();
  const eyeBox=eyes?new THREE.Box3().setFromObject(eyes):new THREE.Box3(),hairBox=hair?new THREE.Box3().setFromObject(hair):new THREE.Box3();
  const bodySize=bodyBox.getSize(new THREE.Vector3()),genitalCenter=box.isEmpty()?new THREE.Vector3():box.getCenter(new THREE.Vector3()),eyeCenter=eyeBox.isEmpty()?new THREE.Vector3():eyeBox.getCenter(new THREE.Vector3());
  let baseHairMeshCount=0;maleBaseRoot?.traverse(object=>{if(object.isMesh&&/(hair|genital|eye-white|eye-iris|eye-pupil)/i.test(object.name))baseHairMeshCount++;});
  const genitalPartNames=[],genitalObjects=[];genital?.traverse(object=>{if(object.isMesh){genitalPartNames.push(object.name);const objectBox=new THREE.Box3().setFromObject(object),objectSize=objectBox.getSize(new THREE.Vector3()),objectCenter=objectBox.getCenter(new THREE.Vector3()),materials=Array.isArray(object.material)?object.material:[object.material];genitalObjects.push({name:object.name,visible:object.visible,position:object.getWorldPosition(new THREE.Vector3()).toArray(),scale:object.scale.toArray(),bounds:objectBox.isEmpty()?[]:[objectBox.min.toArray(),objectBox.max.toArray()],size:objectSize.toArray(),center:objectCenter.toArray(),materialColors:materials.map(material=>material?.color?.getHexString?.()||null),materialTypes:materials.map(material=>material?.type||null)});}});
  const names=[];maleAppearanceRoot?.traverse(object=>{if(object.name)names.push(object.name);});
  return {
    ready:currentModel==="original"&&!!maleAppearanceRoot,baseModel:maleBaseRoot?.userData.baseModel||null,
    baseGroinVerticesAdjusted:maleBaseRoot?.userData.embeddedGenitalVerticesFlattened??null,genitalCleanupMode:maleBaseRoot?.userData.genitalCleanupMode||"vertex-warp",baseGenitalFlattenDiagnostics:maleBaseRoot?.userData.genitalFlattenDiagnostics||null,baseHairMeshCount,
    baseVertexCount:maleBaseRoot?.userData.vertexCount??null,baseTriangleCount:maleBaseRoot?.userData.triangleCount??null,
    baseBoundaryEdgeCount:maleBaseRoot?.userData.boundaryEdgeCount??null,baseNonManifoldEdgeCount:maleBaseRoot?.userData.nonManifoldEdgeCount??null,
    baseMeshCount:maleSkinMeshes.length,baseBounds:bodyBox.isEmpty()?[]:[bodyBox.min.y,bodyBox.max.y],
    parts:names,genitalPartNames,genitalObjects,genitalContainsEyeMeshes:genitalPartNames.some(name=>/eye/i.test(name)),
    attachmentGroups:Object.fromEntries(["hair","eyes","facialHair","genital","pubic"].map(key=>[key,!!maleAppearanceRoot?.userData.attachments?.[key]&&maleAppearanceRoot.userData.attachments[key].parent===maleAppearanceRoot])),
    attachmentsAlignedToBody:!!maleAppearanceRoot&&maleAppearanceRoot.parent===modelRoot&&maleAppearanceRoot.position.clone().add(modelRoot.position).length()<1e-6,
    genitalVisible:!!genital?.visible,genitalSize:box.isEmpty()?[]:box.getSize(new THREE.Vector3()).toArray(),
    genitalCenterY:genitalCenter.y,genitalWithinPelvis:!box.isEmpty()&&genitalCenter.y>bodyBox.min.y+bodySize.y*.35&&genitalCenter.y<bodyBox.min.y+bodySize.y*.62,
    eyesCenterY:eyeCenter.y,eyesAtHead:!eyeBox.isEmpty()&&eyeCenter.y>bodyBox.max.y-bodySize.y*.16,
    hairBounds:hairBox.isEmpty()?[]:[hairBox.min.y,hairBox.max.y],
    legacySourceLoaded:false,sourceModelLoaded:true,pubicHairVisible:!!pubic?.visible,
    pubicHairIndependent:!!pubic&&pubic.parent===maleAppearanceRoot&&genital?.children.every(child=>!/(pubic|hair)/i.test(child.name)),
    pubicHairMeshCount:pubic?.children.filter(child=>child.isMesh).length||0,
    skinTone:maleSkinMeshes[0]?.material?.color?.getHexString?.()||null
  };
}
window.OptimumStudioViewer={loadModel,applyDraft,resetModel,setView,setCameraFocus,setWireframe,setClothingVisible,setMaleGenitalVisible,getClothingState,getMaleAppearanceDiagnostics,getRenderDiagnostics,showSource,showEdited,exportModel,getStats,isReady:()=>!!modelRoot};
const active=document.querySelector("[data-model].active")?.dataset.model||"original";
loadModel(active);
