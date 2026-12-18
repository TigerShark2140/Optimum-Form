import * as THREE from "three";
import { createProceduralMaleBase } from "./procedural-male.js";
import { GLTFLoader } from "../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "../assets/vendor/three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder as ThreeMeshoptDecoder } from "../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { MeshoptDecoder as HumanMeshoptDecoder } from "../assets/vendor/meshoptimizer/meshopt_decoder.mjs";
import { GLTFExporter } from "../assets/vendor/three/examples/jsm/exporters/GLTFExporter.js";

const host = document.getElementById("threeViewport");
const status = document.querySelector(".viewhead .status");
let renderer, scene, camera, controls, modelRoot, bounds;
let maleBaseRoot = null, maleSurfaceProxy = null, maleSurfaceSampleCache = new Map();
let currentModel = "original", loadToken = 0, wireframe = false;
let skinRoot = null, layerRoots = {}, meshBases = [], latestDraft = null, briefUniforms = [], clothingUniforms = [], femaleMicrotexture = null, maleMicrotexture = null, clothingVisible = false, maleSkinMeshes = [], maleAppearanceRoot = null, maleAppearanceSignature = "", maleAppearanceState = {genitalPreset:"none",pubicHair:false};
// Calibrations persist across interchangeable attachment rebuilds. Each category has one shared standard length.
const maleAttachmentCategoryLengths = Object.create(null);
const maleAttachmentConnectorRecords = new Set();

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
  // Soft camera-facing fill lifts facial and torso detail without adding another shadow map.
  const frontFill = new THREE.DirectionalLight(0xffffff, 0.65); frontFill.position.set(0, 1, 6); scene.add(frontFill);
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
  modelRoot = null; skinRoot = null; layerRoots = {}; meshBases = []; briefUniforms = []; maleSkinMeshes = []; maleAppearanceRoot = null; maleAppearanceSignature = ""; maleAppearanceState = {genitalPreset:"none",pubicHair:false}; maleBaseRoot = null;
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
function applyMaleSkinPresentation(root) {
  maleSkinMeshes = [];
  if (!maleMicrotexture) maleMicrotexture = createSkinMicrotexture();
  root.traverse(object => {
    if (object.isMesh) {
      object.material = new THREE.MeshStandardMaterial({color:"#e0b49a",roughness:0.82,metalness:0,side:THREE.DoubleSide});
      object.castShadow = false; object.receiveShadow = false; maleSkinMeshes.push(object);
    }
  });
}
const maleSkinTones = ["#f6dfc9", "#e9c5a6", "#d7a17e", "#b97855", "#87533b", "#4d3027"];
const maleEyeColors = { blue:"#397eb7", green:"#4c8b5b", brown:"#65402c", hazel:"#9a7540", grey:"#82939d", amber:"#bd8735" };
function maleEllipsoid(parent, name, position, scale, material, segments=20) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.max(12, Math.floor(segments*0.7))), material);
  mesh.name = name; mesh.position.copy(position); mesh.scale.set(scale.x, scale.y, scale.z);
  // Fitted facial details and small attachment pieces must not cast hard,
  // oversized shadow-map triangles across the smooth skin at phone scale.
  mesh.castShadow = false; mesh.receiveShadow = false;
  parent.add(mesh); return mesh;
}
function invalidateMaleSurfaceProxy(){
  if(maleSurfaceProxy){
    maleSurfaceProxy.geometry?.dispose();
    maleSurfaceProxy.material?.dispose();
    maleSurfaceProxy=null;
  }
  maleSurfaceSampleCache.clear();
}
function getEvaluatedMaleSurfaceProxy(){
  const skinnedMesh=maleBaseRoot?.getObjectByName("male-clean-continuous-skin");
  if(!skinnedMesh?.geometry?.attributes?.position||typeof skinnedMesh.applyBoneTransform!=="function")return null;
  if(maleSurfaceProxy)return maleSurfaceProxy;
  modelRoot.updateMatrixWorld(true);
  skinnedMesh.skeleton?.update();
  const source=skinnedMesh.geometry, geometry=source.clone();
  const sourcePosition=source.attributes.position, position=geometry.attributes.position;
  const vertex=new THREE.Vector3();
  for(let i=0;i<sourcePosition.count;i++){
    vertex.fromBufferAttribute(sourcePosition,i);
    skinnedMesh.applyBoneTransform(i,vertex);
    position.setXYZ(i,vertex.x,vertex.y,vertex.z);
  }
  position.needsUpdate=true;
  geometry.computeBoundingSphere();
  maleSurfaceProxy=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  maleSurfaceProxy.name="male-evaluated-surface-proxy";
  maleSurfaceProxy.matrixAutoUpdate=false;
  maleSurfaceProxy.matrix.copy(skinnedMesh.matrixWorld);
  maleSurfaceProxy.updateMatrixWorld(true);
  return maleSurfaceProxy;
}
function maleFrontSurfaceAt(x,y,fallbackZ=0) {
  if(!maleBaseRoot||!bounds)return fallbackZ;
  const key=x.toFixed(5)+","+y.toFixed(5);
  if(maleSurfaceSampleCache.has(key)){
    const cached=maleSurfaceSampleCache.get(key);
    return cached===null?fallbackZ:cached;
  }
  const proxy=getEvaluatedMaleSurfaceProxy();
  if(!proxy)return fallbackZ;
  modelRoot.updateMatrixWorld(true);
  proxy.matrix.copy(maleBaseRoot.getObjectByName("male-clean-continuous-skin").matrixWorld);
  proxy.updateMatrixWorld(true);
  const size=bounds.getSize(new THREE.Vector3());
  const origin=new THREE.Vector3(x,y,bounds.max.z+Math.max(.25,size.z));
  const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,0,-1),0,size.z+Math.max(.5,size.z*2));
  const hits=ray.intersectObject(proxy,false);
  const surfaceZ=hits.length?hits[0].point.z:null;
  maleSurfaceSampleCache.set(key,surfaceZ);
  return surfaceZ===null?fallbackZ:surfaceZ;
}
function createMaleAppearance(skinBounds, appearance={}) {
  const group = new THREE.Group(); group.name = "male-appearance";
  const hairRoot=new THREE.Group();hairRoot.name="male-hair-attachment";group.add(hairRoot);
  const eyesRoot=new THREE.Group();eyesRoot.name="male-eyes-attachment";group.add(eyesRoot);
  const facialHairRoot=new THREE.Group();facialHairRoot.name="male-facial-hair-attachment";group.add(facialHairRoot);
  const size = skinBounds.getSize(new THREE.Vector3()), center = skinBounds.getCenter(new THREE.Vector3());
  const h = size.y, w = size.x, d = size.z;
  const at = (x,y,z) => new THREE.Vector3(center.x+x, skinBounds.min.y+y*h, center.z+z*d);
  // Optional attachments are seated against the actual generated skin surface,
  // not a guessed torso-depth fraction. A small inset avoids visible floating
  // seams while keeping the complete neutral base untouched underneath.
  const skinSeat = (x,y,inset=.0015) => {
    const point=at(x,y,0);
    // At the inner-thigh transition the centreline can fall between sampled
    // surface triangles. Find the nearest valid front-surface point vertically
    // rather than silently treating a ray miss as a zero-depth attachment.
    const offsets=[0,.004,-.004,.008,-.008,.012,-.012,.018,-.018,.024,-.024,.032,-.032,.042,-.042,.052,-.052];
    let best=null;
    for(const offset of offsets){
      const candidateY=point.y+offset;
      const surfaceZ=maleFrontSurfaceAt(point.x,candidateY,Number.NaN);
      if(!Number.isFinite(surfaceZ))continue;
      if(!best||Math.abs(offset)<best.distance)best={y:candidateY,z:surfaceZ,distance:Math.abs(offset)};
      if(offset===0)break;
    }
    if(best){point.y=best.y;point.z=best.z+inset;}
    else point.z+=inset;
    return point;
  };
  const hair = new THREE.MeshStandardMaterial({color:0x382820,roughness:0.88});
  const hairLight = new THREE.MeshStandardMaterial({color:0x50372b,roughness:0.9});
  const beard = new THREE.MeshStandardMaterial({color:0x382820,roughness:0.95});
  const white = new THREE.MeshStandardMaterial({color:0xf2eee6,roughness:0.35});
  const iris = new THREE.MeshStandardMaterial({color:maleEyeColors[appearance.eyeColor]||maleEyeColors.blue,roughness:0.32});
  const pupil = new THREE.MeshStandardMaterial({color:0x101820,roughness:0.25});
  const skin = new THREE.MeshStandardMaterial({color:maleSkinTones[Math.max(0,Math.min(5,Number(appearance.skinTone)||0))],roughness:0.78,side:THREE.DoubleSide});
  // Keep temple mounting points in the same measured model coordinate
  // system as the cranium. The former fixed 0.875 height was a body-relative
  // guess and made extension lengths inconsistent with the head geometry.
  // skinBounds are measured after the full figure has been centred in modelRoot.
  // Convert anatomical landmarks into that centred frame before normalizing.
  // The source figure is authored from floor Y=0, then centred by subtracting
  // half its measured height. Convert those source-space landmarks into the
  // centred rig frame; using the centred bounds' midpoint (zero) here would
  // incorrectly place every hair attachment roughly one head-height too high.
  const sourceCenterY=h*0.5;
  // The procedural cranium is 0.224 wide by 0.198 deep in source space.
  // Derive attachment radii from those actual proportions, not the much
  // larger whole-body bounds (which previously doubled the hair width).
  const headY = (1.665-sourceCenterY-skinBounds.min.y)/h, headZ = 0.02, headW = 0.112, headD = 0.099;
  // Six distinct, lightweight hairstyle silhouettes anchored to the head.
  const style = appearance.hairStyle || "bald";
  // A scalp shell follows the same ellipsoid as the generated cranium.
  // This replaces the detached crown disc: the shell starts at the crown
  // and wraps down to the upper forehead/temple line without a flat edge
  // floating above the head. A small scale offset prevents z-fighting.
  // The first mobile close-ups showed a visible strip of bare cranium above
  // the cap. Raise the shell slightly and increase its vertical fit so the
  // crown reaches the actual skull apex instead of sitting low on the forehead.
  const capRadiusY=0.139*1.015;
  const capCenterOffset=0.004/h;
  // Hair style offsets below use the body's normalized height coordinate.
  const capCenterY=headY+capCenterOffset+(capRadiusY/h);
  if (style !== "bald") {
    // Build an asymmetric scalp shell: the frontal hairline stays above the
    // brows, while the sides and rear wrap substantially farther down the
    // cranium. A uniform hemisphere left the occiput visibly bald in profile.
    const scalpGeometry=new THREE.BufferGeometry();
    const azimuthSegments=96, polarSegments=40;
    const vertices=[],indices=[];
    for(let ring=0;ring<=polarSegments;ring++){
      const t=ring/polarSegments;
      for(let side=0;side<=azimuthSegments;side++){
        const phi=side/azimuthSegments*Math.PI*2;
        // The model faces +Z (the front-surface ray travels from +Z toward -Z).
        // Weight the shallow hairline on +Z; the opposite sign lowered it over the occiput.
        const front=Math.max(0,Math.sin(phi));
        // Keep the frontal hairline above the brows, but preserve the deeper
        // temporal and occipital wrap. A tighter frontal weighting keeps the forehead edge above the brows
        // while allowing the temples and occiput to descend farther.
        // Keep the transition smooth so both temple panels remain covered in profile.
        const frontWeight=front;
        const thetaMax=2.16-1.56*frontWeight;
        const theta=t*thetaMax;
        vertices.push(
          Math.sin(theta)*Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta)*Math.sin(phi)
        );
      }
    }
    for(let ring=0;ring<polarSegments;ring++){
      for(let side=0;side<azimuthSegments;side++){
        const a=ring*(azimuthSegments+1)+side;
        const b=a+azimuthSegments+1;
        // Reverse the parametric winding so the outward-facing scalp surface is visible from outside.
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
    scalpGeometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    scalpGeometry.setIndex(indices);
    scalpGeometry.computeVertexNormals();
    const scalpMaterial=hair.clone();
    // The fitted shell is an open surface; double-sided rendering prevents
    // the rear/temporal panels disappearing where parametric winding flips.
    scalpMaterial.side=THREE.DoubleSide;
    const scalp=new THREE.Mesh(scalpGeometry,scalpMaterial);
    scalp.name="male-hair-cap";
    scalp.position.copy(at(0,headY+capCenterOffset,headZ));
    scalp.scale.set(headW*1.035,capRadiusY*0.99,headD*1.035);
    // Keep the fitted shell softly lit without facial shadow artifacts.
    scalp.castShadow=false;
    scalp.receiveShadow=false;
    hairRoot.add(scalp);
  }
  if (style === "buzz") {
    // The close scalp shell is the buzz cut. Avoid separate bead-like
    // ellipsoids: they read as raised bumps at phone scale instead of hair.
    // The fitted shell remains independent from the skin and follows the
    // cranium closely enough to preserve the short-cut silhouette.
  }
  if (style === "crew") maleEllipsoid(hairRoot,"crew-top",at(0,capCenterY-0.009,headZ-0.004),new THREE.Vector3(headW*0.78,h*0.006,headD*0.68),hairLight,20);
  if (style === "side-part") {
    // A side-part needs a visible directional fringe, not a pair of flat
    // ellipsoids sitting above the scalp. Fine swept locks follow the crown
    // and turn down toward one temple to establish a natural part line.
    for(let i=0;i<4;i++){
      const t=i/3;
      const curve=new THREE.CatmullRomCurve3([
        at(headW*(.62-t*.12),headY+.086/h,headZ+headD*.56),
        at(headW*(.42-t*.18),headY+.125/h,headZ+headD*.32),
        at(headW*(.08-t*.22),headY+.133/h,headZ-headD*.02),
        at(-headW*(.35+t*.18),headY+.090/h,headZ+headD*.48)
      ]);
      hairRoot.add(new THREE.Mesh(new THREE.TubeGeometry(curve,24,.0032,7,false),i===0?hairLight:hair));
    }
    // The part itself is a narrow exposed scalp channel between the locks.
  }
  if (style === "swept-back") {
    // Directional ridges run from the forehead over the crown and taper
    // toward the rear. They are individually mounted hair geometry, not a
    // flat plate, and remain attached to the skull with the scalp shell.
    // Place each swept ridge just outside the measured scalp ellipsoid.
    // The previous fixed-height paths sat inside the cap at the forehead and
    // rear, so the scalp occluded most of the strands in side-profile views.
    const sweptPoint=(x,zWorld,lift=.0035)=>{
      const nx=x/(headW*1.075), nz=zWorld/(headD*1.075);
      const surfaceY=capRadiusY*Math.sqrt(Math.max(.02,1-nx*nx-nz*nz));
      return at(x,headY+(surfaceY+lift)/h,headZ+zWorld/d);
    };
    // Five narrow ridges sit close to the continuous scalp shell. Wider,
    // isolated tubes read as raised pipes at phone scale; these finer strands
    // should read as directional texture rather than separate spikes.
    for(let i=-2;i<=2;i++){
      const x=i*headW*.27;
      const curve=new THREE.CatmullRomCurve3([
        sweptPoint(x*.72,headD*.62,.0032),
        sweptPoint(x*.90,headD*.34,.0036),
        sweptPoint(x,-headD*.02,.0038),
        sweptPoint(x*.82,-headD*.46,.0035),
        sweptPoint(x*.58,-headD*.78,.0030)
      ]);
      hairRoot.add(new THREE.Mesh(new THREE.TubeGeometry(curve,48,.0042,8,false),i%2?hairLight:hair));
    }
  }
  if (style === "curly") {
    // Distribute curls over the crown and upper sides in staggered scalp
    // rows. A single narrow latitude reads as a dark horizontal forehead band.
    const curlRings=[{radius:0.18},{radius:0.40},{radius:0.62},{radius:0.82}];
    let curlIndex=0;
    for(const ring of curlRings){
      for(let n=0;n<12;n++){
        const angle=(n+(ring.radius===0.40||ring.radius===0.82?0.5:0))*Math.PI*2/12;
        const x=Math.cos(angle)*headW*0.88*ring.radius;
        const zOffsetWorld=Math.sin(angle)*headD*0.82*ring.radius;
        const zOffset=zOffsetWorld/d;
        const nx=x/(headW*1.14), nz=zOffsetWorld/(headD*1.06);
        const surfaceLift=capRadiusY*Math.sqrt(Math.max(0.08,1-nx*nx-nz*nz));
        const y=headY+surfaceLift/h+0.002;
        // Small, tightly packed curls create a textured silhouette instead
        // of the oversized round beads in the previous phone screenshots.
        maleEllipsoid(hairRoot,"curl-"+curlIndex,at(x,y,headZ-0.006+zOffset),new THREE.Vector3(headW*0.085,h*0.0035,headD*0.085),curlIndex%4?hair:hairLight,12);
        curlIndex++;
      }
    }
  }
  if (style === "long") {
    // Long hair follows the skull behind the ears and tapers down the nape.
    // Curved locks replace the old broad ellipsoid panels, which read as
    // detached slabs hanging beside the cheeks in frontal/profile views.
    for(const side of [-1,1]){
      const curve=new THREE.CatmullRomCurve3([
        at(side*headW*.78,headY+.045/h,headZ-headD*.02),
        at(side*headW*1.00,headY+.012/h,headZ-headD*.24),
        at(side*headW*1.06,headY-.055/h,headZ-headD*.38),
        at(side*headW*1.00,headY-.125/h,headZ-headD*.34),
        at(side*headW*.82,headY-.205/h,headZ-headD*.22),
        at(side*headW*.66,headY-.235/h,headZ-headD*.10)
      ]);
      const lock=new THREE.Mesh(new THREE.TubeGeometry(curve,48,.011,10,false),hair);
      lock.name="long-side-lock-"+side;
      hairRoot.add(lock);
    }
    for(let i=-2;i<=2;i++){
      const x=i*headW*.27;
      const curve=new THREE.CatmullRomCurve3([
        at(x*.45,headY+.018/h,headZ-headD*.70),
        at(x*.72,headY-.040/h,headZ-headD*.90),
        at(x*.82,headY-.125/h,headZ-headD*.84),
        at(x*.62,headY-.205/h,headZ-headD*.68)
      ]);
      const lock=new THREE.Mesh(new THREE.TubeGeometry(curve,40,.009,9,false),i%2?hairLight:hair);
      lock.name="long-nape-lock-"+i;
      hairRoot.add(lock);
    }
  }
  // Build readable, anatomically proportioned facial features as fitted overlays.
  // Their depth is deliberately shallow enough to avoid a protruding cartoon look,
  // while remaining visible at the 375px phone inspection width.
  const faceSkin=new THREE.MeshStandardMaterial({color:maleSkinTones[Math.max(0,Math.min(5,Number(appearance.skinTone)||0))],roughness:0.84});
  const lipSkin=new THREE.MeshStandardMaterial({color:0x9b6258,roughness:0.9});
  const browHair=new THREE.MeshStandardMaterial({color:0x382820,roughness:0.92});
  if (appearance.eyesVisible === true) for(const side of [-1,1]){
    const eyeX=center.x+side*headW*0.34, eyeY=at(0,headY+0.005/h,0).y;
    const surfaceZ=maleFrontSurfaceAt(eyeX,eyeY,skinBounds.min.z+d*0.12);
    // Seat the eyeball into the cranium: most of its depth is embedded, with
    // only the visible anterior cap outside the sampled skin plane.
    const eyeSeatZ=surfaceZ-d*0.0015;
    // Embed the eyeball into the cranium; only the anterior cap remains visible.
    // Seat the eyes just proud of the sampled facial plane. The former
    // negative-Z inset buried almost the entire eyeball behind the skin mesh,
    // leaving only two pale slivers at phone scale.
    maleEllipsoid(eyesRoot,"eye-white",new THREE.Vector3(eyeX,eyeY,surfaceZ+d*0.0028),new THREE.Vector3(headW*0.112,h*0.014,d*0.0085),white,40);
    maleEllipsoid(eyesRoot,"eye-iris",new THREE.Vector3(eyeX,eyeY,surfaceZ+d*0.0085),new THREE.Vector3(headW*0.047,h*0.0085,d*0.0030),iris,32);
    maleEllipsoid(eyesRoot,"eye-pupil",new THREE.Vector3(eyeX,eyeY,surfaceZ+d*0.0105),new THREE.Vector3(headW*0.023,h*0.0060,d*0.0019),pupil,28);
    const browY=eyeY+h*0.016;
    const browZ=maleFrontSurfaceAt(eyeX,browY,surfaceZ)+d*0.004;
    const browCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(eyeX-side*headW*0.15,browY-h*0.003,browZ),
      new THREE.Vector3(eyeX,browY+h*0.0015,browZ+d*0.001),
      new THREE.Vector3(eyeX+side*headW*0.15,browY-h*0.003,browZ)
    ]);
    // Fine, low-profile brows avoid the heavy cartoon-arch look at phone scale.
    const brow=new THREE.Mesh(new THREE.TubeGeometry(browCurve,16,h*0.00135,7,false),browHair);
    brow.name="male-eyebrow-"+side;eyesRoot.add(brow);
  }
  // Keep the nose close to the facial plane: a short bridge and compact tip
  // should read in profile without becoming a projecting vertical feature.
  const bridgeSeat=skinSeat(0,headY-0.060/h,0.0012);
  maleEllipsoid(group,"male-nose-bridge",new THREE.Vector3(bridgeSeat.x,bridgeSeat.y,bridgeSeat.z+d*0.0005),new THREE.Vector3(headW*0.052,h*0.008,d*0.0045),faceSkin,28);
  const tipSeat=skinSeat(0,headY-0.080/h,0.0018);
  maleEllipsoid(group,"male-nose-tip",new THREE.Vector3(tipSeat.x,tipSeat.y,tipSeat.z+d*0.0008),new THREE.Vector3(headW*0.072,h*0.007,d*0.006),faceSkin,28);
  for(const side of [-1,1]){
    const wingSeat=skinSeat(side*headW*0.060,headY-0.082/h,0.0028);
    maleEllipsoid(group,"male-nose-wing-"+side,new THREE.Vector3(wingSeat.x,wingSeat.y,wingSeat.z+d*0.001),new THREE.Vector3(headW*0.038,h*0.0055,d*0.0055),faceSkin,20);
  }
  // One continuous upper and lower lip pair avoids the detached, bead-like
  // appearance of two separate lobes on each side of the philtrum.
  const upperLipSeat=skinSeat(0,headY-0.112/h,0.0024);
  maleEllipsoid(group,"male-upper-lip",new THREE.Vector3(upperLipSeat.x,upperLipSeat.y,upperLipSeat.z+d*0.0015),new THREE.Vector3(headW*0.145,h*0.0038,d*0.0035),lipSkin,24);
  const lowerLipSeat=skinSeat(0,headY-0.120/h,0.0024);
  maleEllipsoid(group,"male-lower-lip",new THREE.Vector3(lowerLipSeat.x,lowerLipSeat.y,lowerLipSeat.z+d*0.0015),new THREE.Vector3(headW*0.132,h*0.0038,d*0.0035),lipSkin,24);
  // Facial-hair presets: clean, stubble, moustache, goatee, short beard, full beard.
  const facial = appearance.facialHair || "clean";
  if (facial === "stubble") {
    // Seat each tiny follicle on the evaluated face rather than on a fixed
    // guessed Z plane; this keeps stubble flush on the nose, cheeks and chin.
    for(let i=0;i<42;i++){
      const x=((i*17)%41-20)/20, y=((i*13)%17-8)/8;
      const px=x*headW*0.66, py=headY-0.070/h+y*0.009;
      maleEllipsoid(facialHairRoot,"stubble-"+i,skinSeat(px,py,.0008),new THREE.Vector3(w*0.0015,h*0.00135,d*0.0010),beard,8);
    }
  }
  if (["moustache","goatee","short-beard","full-beard"].includes(facial)) {
    // Two small tapered lobes follow the upper lip and meet at the philtrum.
    maleEllipsoid(facialHairRoot,"moustache-left",skinSeat(-headW*0.17,headY-0.085/h,.001),new THREE.Vector3(headW*0.17,h*0.0032,d*0.0045),beard,16);
    maleEllipsoid(facialHairRoot,"moustache-right",skinSeat(headW*0.17,headY-0.085/h,.001),new THREE.Vector3(headW*0.17,h*0.0032,d*0.0045),beard,16);
  }
  if (["goatee","short-beard","full-beard"].includes(facial)) {
    // A compact chin patch, seated to the front curve of the jaw.
    maleEllipsoid(facialHairRoot,"goatee",skinSeat(0,headY-0.100/h,.001),new THREE.Vector3(headW*0.19,h*0.008,d*0.0045),beard,18);
  }
  if (["short-beard","full-beard"].includes(facial)) {
    // Cheek/jaw panels are independent shallow pieces, not a single slab
    // spanning the mouth and chin.
    for(const side of [-1,1]){
      const cheek=maleEllipsoid(facialHairRoot,"beard-jaw-"+side,skinSeat(side*headW*0.39,headY-0.070/h,.001),new THREE.Vector3(headW*(facial==="full-beard"?0.17:0.12),h*(facial==="full-beard"?0.018:0.012),d*0.0045),beard,18);
      cheek.rotation.z=side*-0.12;
    }
  }
  // Six selectable external-anatomy proportion presets. Hidden beneath boxers.
  // Keep optional anatomy at the groin landmark, below the pelvic bone centre.
  // Each part is projected onto the measured front skin surface by skinSeat().
  const genital = new THREE.Group(); genital.name = "male-genital-anatomy";
  const variants = [
    {width:.82,length:.88,depth:.90,shape:.88,erect:false,angle:-.08},
    {width:1.00,length:1.02,depth:.96,shape:.96,erect:false,angle:-.04},
    {width:1.18,length:1.18,depth:1.02,shape:1.04,erect:false,angle:0},
    {width:1.42,length:1.34,depth:1.08,shape:1.16,erect:false,angle:.04},
    {width:1.00,length:1.38,depth:1.02,shape:1.00,erect:true,angle:-.16},
    {width:1.24,length:1.62,depth:1.10,shape:1.12,erect:true,angle:-.22},
    {width:1.48,length:1.86,depth:1.18,shape:1.24,erect:true,angle:-.28}
  ];
  const presetValue=appearance.genitalPreset??"none";
  const preset=presetValue==="none"?-1:Math.max(0,Math.min(6,Number(presetValue)));
  const variant=variants[Math.max(0,preset)], anatomyMaterial=skin.clone();
  // The default neutral body remains intact; optional anatomy is only built
  // when a concrete preset is selected, so removal cannot leave a hole.
  if(preset>=0){
    // Broaden the pelvic attachment and give the shaft a longer, fuller
    // profile. The posterior half of each scrotal lobe is deliberately buried
    // into the base surface so no rear crescent can show through the body.
    maleEllipsoid(genital,"external-anatomy-scrotum-left",skinSeat(-w*.011,0.382,d*.0012),new THREE.Vector3(w*.022*variant.width,h*.024,d*.0055),anatomyMaterial,40);
    maleEllipsoid(genital,"external-anatomy-scrotum-right",skinSeat(w*.011,0.382,d*.0012),new THREE.Vector3(w*.022*variant.width,h*.024,d*.0055),anatomyMaterial,40);
    maleEllipsoid(genital,"external-anatomy-root",skinSeat(0,0.402,d*.0015),new THREE.Vector3(w*.032*variant.width,h*.020*variant.shape,d*.007),anatomyMaterial,40);
    // A fuller, longer front profile is seated into the measured skin surface.
    const shaft=maleEllipsoid(genital,"external-anatomy-shaft",skinSeat(0,0.407,d*.0015),new THREE.Vector3(w*.026*variant.width,h*.046*variant.length,d*.007*variant.depth),anatomyMaterial,40);
    const glans=maleEllipsoid(genital,"external-anatomy-glans",skinSeat(0,0.407,d*.0018),new THREE.Vector3(w*.027*variant.width,h*.015*variant.length,d*.0075*variant.depth),anatomyMaterial,40);
    shaft.rotation.x=variant.angle;glans.rotation.x=variant.angle;
  }
  genital.visible=preset>=0&&!clothingVisible; group.add(genital);
  const pubic = new THREE.Group(); pubic.name="male-pubic-hair";
  const pubicMaterial=hair.clone();
  // Always build the independent pubic-hair attachment; the preference controls
  // visibility only, so toggling it on does not require rebuilding the model.
  for(let i=0;i<17;i++){
    const x=(i-8)/8*w*.045, y=.382+((i%3)-1)*.002;
    const curve=new THREE.CatmullRomCurve3([skinSeat(x,y,.001),skinSeat(x*0.88,y+.007,.002),skinSeat(x*0.72,y+.012,.0015)]);
    pubic.add(new THREE.Mesh(new THREE.TubeGeometry(curve,5,Math.max(.0007,w*.0014),4,false),pubicMaterial));
  }
  pubic.visible=!clothingVisible && appearance.pubicHair!==false; group.add(pubic);
  group.userData.genital=genital; group.userData.pubic=pubic; group.userData.attachments={hair:hairRoot,eyes:eyesRoot,facialHair:facialHairRoot,genital,pubic};
  return group;
}
function createInternalConnectionSystem(bone, systemName, nodeOffset=[0,0,0], scaffoldOffsets=[]) {
  if(!bone)return null;
  const existing=bone.getObjectByName(systemName+"-internal-mount");
  if(existing){existing.parent?.remove(existing);disposeObjectResources(existing);}
  const mount=new THREE.Group();
  mount.name=systemName+"-internal-mount";
  // Mount coordinates stay bone-local; the node itself is positioned inside
  // the skull/pelvis so scaffold and connector coordinates share one frame.
  bone.add(mount);

  const scaffoldMaterial=new THREE.MeshStandardMaterial({color:0x8b9aa5,metalness:.72,roughness:.38});
  const nodeMaterial=new THREE.MeshStandardMaterial({color:0xb8c7d1,metalness:.78,roughness:.28});
  const connectorMaterial=new THREE.MeshStandardMaterial({color:0x9eabb4,metalness:.68,roughness:.4});
  const node=new THREE.Mesh(new THREE.SphereGeometry(.006,16,12),nodeMaterial);
  node.name=systemName+"-connection-node";
  node.position.set(nodeOffset[0],nodeOffset[1],nodeOffset[2]);
  mount.add(node);

  const addStrut=(parent,a,b,radius,material,name)=>{
    const delta=b.clone().sub(a), length=delta.length();
    if(length<1e-5)return null;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,1,8),material);
    mesh.name=name; mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.userData.anchorStart=a.toArray(); mesh.userData.anchorEnd=b.toArray();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());
    mesh.scale.y=length; mesh.castShadow=false; mesh.receiveShadow=false;
    parent.add(mesh); return mesh;
  };
  const origin=new THREE.Vector3(...nodeOffset);
  // Three internal struts form a compact triangular truss around the node.
  // They are bone-local, so the complete support follows the skull or pelvis.
  const scaffoldAnchors=scaffoldOffsets.length===3
    ? scaffoldOffsets.map(offset=>new THREE.Vector3(...offset))
    : [
        origin.clone().add(new THREE.Vector3(-.014,0,-.010)),
        origin.clone().add(new THREE.Vector3(.014,0,-.010)),
        origin.clone().add(new THREE.Vector3(0,-.014,.012))
      ];
  scaffoldAnchors.forEach((anchor,index)=>{
    addStrut(mount,anchor,origin,.0015,scaffoldMaterial,systemName+"-internal-scaffold-"+index);
  });

  mount.userData.connectionNode=node;
  mount.userData.connectors={};
  mount.userData.addAttachment=(attachment, attachmentName, categoryKey=attachmentName)=>{
    if(!attachment)return null;
    bone.updateWorldMatrix(true,false);
    attachment.updateWorldMatrix(true,true);
    const bounds=new THREE.Box3().setFromObject(attachment);
    if(bounds.isEmpty())return null;
    const targetLocal=bone.worldToLocal(bounds.getCenter(new THREE.Vector3()));
    const startLocal=new THREE.Vector3(...nodeOffset);
    const delta=targetLocal.clone().sub(startLocal);
    const initialLength=delta.length();
    if(initialLength<.001)return null;
    const unit=delta.clone().normalize();
    const connector=addStrut(mount,startLocal,targetLocal,.0022,connectorMaterial,systemName+"-"+attachmentName+"-adjustable-connector");
    if(!connector)return null;
    const initialAttachmentPosition=attachment.position.clone();
    const record={
      attachment, connector, categoryKey, initialLength, currentLength:initialLength,
      initialAttachmentPosition,
      applyLength(nextLength){
        const length=Math.max(.001,Number(nextLength)||this.initialLength);
        // Calibrate from each attachment's own original seated position.
        // This keeps interchangeable variants aligned while ensuring the
        // connector endpoint continues to meet the removable attachment.
        const adjustment=length-this.initialLength;
        attachment.position.copy(this.initialAttachmentPosition).addScaledVector(unit,adjustment);
        connector.scale.y=length;
        connector.position.copy(startLocal).addScaledVector(unit,length*.5);
        this.currentLength=length;
        return length;
      },
      setLength(nextLength){
        const length=Math.max(.001,Number(nextLength)||this.initialLength);
        maleAttachmentCategoryLengths[categoryKey]=length;
        for(const sibling of maleAttachmentConnectorRecords){
          if(sibling.categoryKey===categoryKey)sibling.applyLength(length);
        }
        return this.currentLength;
      }
    };
    mount.userData.connectors[attachmentName]=record;
    maleAttachmentConnectorRecords.add(record);
    const sharedLength=maleAttachmentCategoryLengths[categoryKey];
    if(Number.isFinite(sharedLength)&&sharedLength>.001)record.applyLength(sharedLength);
    else maleAttachmentCategoryLengths[categoryKey]=initialLength;
    return record;
  };
  mount.userData.isInternalConnectionMount=true;
  return mount;
}
function applyMaleAppearance(flat={}) {
  if(currentModel!=="original"||!skinRoot||!bounds)return;
  const appearance={
    hairStyle:flat.hairStyle||"bald", facialHair:flat.facialHair||"clean",
    eyeColor:flat.eyeColor||"blue", eyesVisible:flat.eyesVisible===true, skinTone:Number(flat.skinTone??0),
    pubicHair:flat.pubicHair===true, genitalPreset:flat.genitalPreset??"none"
  };
  const tone=maleSkinTones[Math.max(0,Math.min(5,appearance.skinTone))];
  maleSkinMeshes.forEach(mesh=>{
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    materials.forEach(material=>material.color?.set(tone));
  });
  maleAppearanceState={genitalPreset:appearance.genitalPreset,pubicHair:appearance.pubicHair};
  const signature=JSON.stringify(appearance);
  if(signature===maleAppearanceSignature)return;
  if(maleAppearanceRoot){
    maleAttachmentConnectorRecords.clear();
    for(const attachment of Object.values(maleAppearanceRoot.userData.attachments||{})){
      attachment.parent?.remove(attachment);
      disposeObjectResources(attachment);
    }
    maleAppearanceRoot.parent?.remove(maleAppearanceRoot);
    disposeObjectResources(maleAppearanceRoot);
  }
  maleAppearanceRoot=createMaleAppearance(bounds,appearance); maleAppearanceRoot.position.copy(modelRoot.position).negate(); modelRoot.add(maleAppearanceRoot);
  modelRoot.updateMatrixWorld(true);
  const rigBones=maleBaseRoot?.userData.skeleton?.bones||[];
  const headBone=rigBones.find(bone=>bone.name==="head");
  const pelvisBone=rigBones.find(bone=>bone.name==="pelvis");
  if(headBone&&pelvisBone){
    headBone.attach(maleAppearanceRoot.userData.attachments.hair);
    headBone.attach(maleAppearanceRoot.userData.attachments.eyes);
    headBone.attach(maleAppearanceRoot.userData.attachments.facialHair);
    pelvisBone.attach(maleAppearanceRoot.userData.attachments.genital);
    pelvisBone.attach(maleAppearanceRoot.userData.attachments.pubic);

    // One structural node is fixed inside each moving body section. All
    // interchangeable parts on that section receive their own length-adjustable
    // connector from the shared node; the node/scaffold never leave the bone.
    const skullMount=createInternalConnectionSystem(headBone,"skull",[0,.125,0],[[-.082,.11,-.04],[.082,.11,-.04],[0,.085,.09]]);
    const pelvisMount=createInternalConnectionSystem(pelvisBone,"pelvis",[0,.006,0],[[-.095,.015,-.035],[.095,.015,-.035],[0,-.055,.075]]);
    skullMount?.userData.addAttachment(maleAppearanceRoot.userData.attachments.hair,"hair","hair");
    skullMount?.userData.addAttachment(maleAppearanceRoot.userData.attachments.eyes,"eyes","eyes");
    skullMount?.userData.addAttachment(maleAppearanceRoot.userData.attachments.facialHair,"facial-hair","facialHair");
    pelvisMount?.userData.addAttachment(maleAppearanceRoot.userData.attachments.genital,"external-anatomy","externalAnatomy");
    pelvisMount?.userData.addAttachment(maleAppearanceRoot.userData.attachments.pubic,"pubic-hair","pubicHair");
    maleAppearanceRoot.userData.mountSystems={skull:skullMount,pelvis:pelvisMount};
    // Reconcile the genital mount after parenting it to the animated pelvis.
    // Object3D.attach preserves the group transform, but the skinned body's
    // evaluated surface can differ slightly from the pre-parenting raycast.
    modelRoot.updateMatrixWorld(true);
    const genitalGroup=maleAppearanceRoot.userData.attachments.genital;
    const rootMesh=genitalGroup.getObjectByName("external-anatomy-root");
    if(rootMesh){
      // Calibrate the anchor against the evaluated skinned surface after the
      // pelvis attachment is mounted. Re-measure after every transform update
      // so any parent-space or rig-space conversion error is corrected rather
      // than assumed away.
      for(let pass=0;pass<4;pass++){
        modelRoot.updateMatrixWorld(true);
        genitalGroup.updateWorldMatrix(true,false);
        const rootWorld=rootMesh.getWorldPosition(new THREE.Vector3());
        const surfaceZ=maleFrontSurfaceAt(rootWorld.x,rootWorld.y,Number.NaN);
        if(!Number.isFinite(surfaceZ))break;
        const error=.0015-(rootWorld.z-surfaceZ);
        if(Math.abs(error)<.00005)break;
        // Move the complete attachment group, not only its root mesh.
        // Correcting one child leaves the shaft/scrotum at their old offsets,
        // which can recreate the detached/floating appearance.
        const groupWorld=genitalGroup.getWorldPosition(new THREE.Vector3());
        const targetGroupWorld=groupWorld.add(new THREE.Vector3(0,0,error));
        genitalGroup.position.copy(genitalGroup.parent.worldToLocal(targetGroupWorld));
      }
      modelRoot.updateMatrixWorld(true);
    }
  }
  maleAppearanceSignature=signature;
  const genital=maleAppearanceRoot.userData.genital, pubic=maleAppearanceRoot.userData.pubic;
  if(genital)genital.visible=!clothingVisible && appearance.genitalPreset!=="none";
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
    const fine = ((seed >>> 24) / 255 - 0.5) * 4;
    // Avoid the exaggerated repeating sinusoidal bands that read as grooves
    // on the face and torso at mobile zoom; retain only faint skin variation.
    const wave = Math.sin(x * 0.19 + Math.sin(y * 0.07)) * 0.22 + Math.sin(y * 0.13 + Math.cos(x * 0.05)) * 0.18;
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
  if (currentModel === "original") { if (maleAppearanceRoot?.userData.genital) maleAppearanceRoot.userData.genital.visible = !clothingVisible && maleAppearanceState.genitalPreset !== "none"; if (maleAppearanceRoot?.userData.pubic) maleAppearanceRoot.userData.pubic.visible = !clothingVisible && maleAppearanceState.pubicHair !== false; }
  clothingUniforms.forEach(uniform => { uniform.value = clothingVisible ? 1 : 0; });
}
function setLayerVisibility() {
  if (!modelRoot) return;
  if (currentModel === "original") Object.entries(layerRoots).forEach(([name, group]) => { group.visible = name === "skin" || (name === "underwear" && clothingVisible); });
  else ["skin", "muscles", "skeleton", "organs", "vessels", "nerves"].forEach(name => { const group = modelRoot.getObjectByName(name); if (group) group.visible = name === "skin"; });
}
async function loadModel(model) {
  if(model!=="original")throw new Error("This editor currently contains the Original male model only.");
  const token = ++loadToken; currentModel = model; latestDraft = null; briefUniforms = []; clothingUniforms = []; invalidateMaleSurfaceProxy(); disposeModel();
  setStatus("LOADING MODEL"); message("Building the new male model…");
  try {
    init();
    modelRoot = new THREE.Group(); modelRoot.name = "StudioModel";
    if (model === "original") {
      // Legacy male GLBs are no longer loaded. This clean implicit surface is
      // generated from scratch; all optional features are separate overlays.
      skinRoot = new THREE.Group(); skinRoot.name = "skin";
      const baseMaterial = new THREE.MeshStandardMaterial({color:"#e0b49a",roughness:0.84,metalness:0,side:THREE.DoubleSide});
      maleBaseRoot = createProceduralMaleBase(baseMaterial);
      skinRoot.add(maleBaseRoot); modelRoot.add(skinRoot); layerRoots.skin = skinRoot;
      scene.add(modelRoot); modelRoot.updateMatrixWorld(true);
      applyMaleSkinPresentation(skinRoot);
      const skinBounds = new THREE.Box3().setFromObject(skinRoot);
      const underwear = createMaleUnderwear(skinBounds); modelRoot.add(underwear); layerRoots.underwear = underwear;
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
    // Frame the full figure more prominently on the narrow phone viewport while retaining a small safety margin.
    const distance = Math.max(0.5, sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.05);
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
  invalidateMaleSurfaceProxy();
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
function setInspectionView(view) {
  if (!modelRoot || !bounds || !camera || !controls) return false;
  const size = bounds.getSize(new THREE.Vector3());
  const target = new THREE.Vector3(0, bounds.max.y - size.y * 0.13, 0);
  // Frame the head itself on a narrow mobile viewport. A full-body-scale
  // distance left the face too small to judge eye placement and hairline.
  const distance = Math.max(0.82, size.y * 0.48);
  const directions = { front:[0,0,1], side:[1,0,0] };
  const direction = directions[view] || directions.front;
  controls.target.copy(target);
  controls.minDistance = 0.12;
  camera.position.copy(target).add(new THREE.Vector3(direction[0],direction[1],direction[2]).multiplyScalar(distance));
  camera.near = Math.max(0.001, distance / 100);
  camera.far = Math.max(20, distance * 30);
  camera.updateProjectionMatrix();
  controls.update();
  scene.updateMatrixWorld(true);
  renderer.render(scene,camera);
  return true;
}
function setPelvisInspectionView(view) {
  if (!modelRoot || !bounds || !camera || !controls) return false;
  const size = bounds.getSize(new THREE.Vector3());
  // The attachment review must frame the actual pelvis, not reuse the
  // head-closeup camera used for hairstyle inspection.
  const target = new THREE.Vector3(0, bounds.min.y + size.y * 0.43, 0);
  // Frame the complete pelvis and adjacent abdomen/thighs, not a cropped groin close-up.
  const distance = Math.max(1.25, size.y * 0.78);
  const directions = { front:[0,0,1], side:[1,0,0] };
  const direction = directions[view] || directions.front;
  controls.target.copy(target);
  controls.minDistance = 0.12;
  camera.position.copy(target).add(new THREE.Vector3(direction[0],direction[1],direction[2]).multiplyScalar(distance));
  camera.near = Math.max(0.001, distance / 100);
  camera.far = Math.max(20, distance * 30);
  camera.updateProjectionMatrix();
  controls.update();
  scene.updateMatrixWorld(true);
  renderer.render(scene,camera);
  return true;
}
let connectionInspectionVisible=false;
function setConnectionInspection(enabled){
  connectionInspectionVisible=!!enabled;
  const mounts=maleAppearanceRoot?.userData.mountSystems||{};
  Object.values(mounts).forEach(mount=>{if(mount)mount.visible=connectionInspectionVisible;});
  maleSkinMeshes.forEach(mesh=>{
    const material=mesh.material;
    if(!material)return;
    material.transparent=connectionInspectionVisible;
    material.opacity=connectionInspectionVisible?0.18:1;
    material.depthWrite=!connectionInspectionVisible;
    material.needsUpdate=true;
  });
  renderer?.render(scene,camera);
  return connectionInspectionVisible;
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
  let meshCount=0, invalidMeshes=0, partMeshes=0;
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
      const parts=object.geometry.getAttribute("uv1")||object.geometry.getAttribute("_part")||object.geometry.getAttribute("_PART")||object.geometry.getAttribute("part")||object.geometry.getAttribute("PART");
      if(!parts)return; // Independent appearance overlays are validated for finite geometry above; only tagged body meshes carry part indices.
      partMeshes++;
      if(parts.count!==positions.count){invalidMeshes++;meshDiagnostics.push(object.name+": part count "+parts.count+" differs from POSITION count "+positions.count);return;}
      if(!layerMeta?.parts?.length){invalidMeshes++;meshDiagnostics.push(object.name+": metadata part table missing or empty");return;}
      let bad=0,min=Infinity,max=-Infinity;
      for(let i=0;i<parts.count;i++){
        const value=parts.itemSize>1?parts.getY(i):parts.getX(i),part=Math.round(value);min=Math.min(min,part);max=Math.max(max,part);
        if(!Number.isFinite(value)||part<0||part>=layerMeta.parts.length){bad++;if(bad===1)meshDiagnostics.push(object.name+": invalid part index "+value+" at vertex "+i+" (part table length "+layerMeta.parts.length+")");}
      }
      if(bad){invalidMeshes++;meshDiagnostics.push(object.name+": "+bad+" invalid part indices; observed range "+min+".."+max);}
    }
  });
  if(missingNames.length||missingGroups.length||meshCount<1||invalidMeshes||(humanLayer&&(!layerMeta||partMeshes<1))){
    if(humanLayer&&!layerMeta)meshDiagnostics.push("missing humanBody metadata for layer "+humanLayer+"; found layers "+metadata.map(item=>item.layer).join(","));
    if(humanLayer&&partMeshes<1)meshDiagnostics.push("no body meshes with exported part indices were found");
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
    if(part){object.geometry.deleteAttribute("_part");object.geometry.setAttribute("_PART",part);renamedPartAttributes.push({geometry:object.geometry,part});}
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
        const expected=new Set(); let appearanceMeshCount=0;
        maleAppearanceRoot.traverse(object=>{if(object.name)expected.add(object.name);if(object.isMesh)appearanceMeshCount++;});
        // The default model intentionally has no optional appearance attachments.
        // Do not export an empty GLB; the neutral base remains complete underneath.
        if(appearanceMeshCount>0){
          const buffer=await exportBinary(maleAppearanceRoot),gltf=await parseExport(buffer,HumanMeshoptDecoder);
          // Appearance overlays are independent accessories, not a human-body layer:
          // validate their geometry, but do not require body part-index metadata.
          const count=inspectExport(gltf,expected,[],null);
          results.push({buffer,name:"male-appearance-approved.glb",meshCount:count});
        }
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
    renamedPartAttributes.forEach(item=>{item.geometry.deleteAttribute("_PART");item.geometry.setAttribute("_part",item.part);});
    removedBumps.forEach(item=>{item.material.bumpMap=item.texture;item.material.needsUpdate=true;});
    applyDraft(latestDraft||window.OptimumStudioState?.()||{},{applySurface:true});
  }
  if(currentModel==="original"){
    const manifest={app:"Optimum Model Studio",model:"Original male",layers:["skin"],baseModel:"procedural-male-v1",appearanceFile:maleAppearanceRoot?"male-appearance-approved.glb":null,files:results.map(result=>result.name),note:"The clean male skin base and all optional appearance features are exported as separate GLB files."};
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
function setPose(pose="neutral"){
  const skeleton=maleBaseRoot?.userData.skeleton;
  if(!skeleton)return false;
  const byName=new Map(skeleton.bones.map(bone=>[bone.name,bone]));
  skeleton.bones.forEach(bone=>bone.rotation.set(0,0,0));
  const rotate=(name,x=0,y=0,z=0)=>{const bone=byName.get(name);if(bone)bone.rotation.set(x,y,z);};
  if(pose==="a-pose"){
    // Lift both straight, aligned arm chains diagonally from the shoulders.
    rotate("left-shoulder",0,0,-0.68);rotate("right-shoulder",0,0,0.68);
  }else if(pose==="arms-raised"){
    // Continue the same shoulder arc overhead; +/-90 degrees only creates
    // a horizontal T-pose, so the overhead target is close to 125 degrees.
    rotate("left-shoulder",0,0,-2.18);rotate("right-shoulder",0,0,2.18);
  }else if(pose==="seated"){
    rotate("left-thigh",-1.05,0,0);rotate("right-thigh",-1.05,0,0);
    rotate("left-shin",1.15,0,0);rotate("right-shin",1.15,0,0);
  }else if(pose==="kneeling"){
    // Kneeling keeps the thighs close to vertical and folds the shins back
    // behind the knees. The previous paired angles made a crouch instead.
    rotate("left-thigh",-0.05,0,0);rotate("right-thigh",-0.05,0,0);
    rotate("left-shin",1.50,0,0);rotate("right-shin",1.50,0,0);
  }else if(pose!=="neutral")return false;
  skeleton.bones.forEach(bone=>bone.updateMatrixWorld(true));
  skeleton.update();
  invalidateMaleSurfaceProxy();
  if(renderer&&scene&&camera)renderer.render(scene,camera);
  maleBaseRoot.userData.currentPose=pose;
  return true;
}
function getMaleAppearanceDiagnostics(){
  const genital=maleAppearanceRoot?.userData.genital,pubic=maleAppearanceRoot?.userData.pubic,eyes=maleAppearanceRoot?.userData.attachments?.eyes,hair=maleAppearanceRoot?.userData.attachments?.hair;
  const mountSystems=maleAppearanceRoot?.userData.mountSystems||{};
  const connectionSystemDiagnostics=Object.fromEntries(["skull","pelvis"].map(key=>{
    const mount=mountSystems[key],connectors=mount?.userData.connectors||{};
    return [key,{
      present:!!mount,
      followsBone:!!mount&&mount.parent?.name===(key==="skull"?"head":"pelvis"),
      hasConnectionNode:!!mount?.userData.connectionNode,
      nodeLocalPosition:mount?.userData.connectionNode?.position.toArray()||[],
      scaffoldCount:mount?.children.filter(child=>child.name.includes("internal-scaffold")).length||0,
      scaffoldAnchors:mount?.children.filter(child=>child.name.includes("internal-scaffold")).map(child=>child.userData.anchorStart)||[],
      connectors:Object.fromEntries(Object.entries(connectors).map(([name,record])=>[name,{
        present:!!record.connector,
        adjustable:typeof record.setLength==="function",
        length:record.currentLength,
        categoryKey:record.categoryKey,
        categoryStandardLength:maleAttachmentCategoryLengths[record.categoryKey]
      }]))
    }];
  }));
  const box=genital?new THREE.Box3().setFromObject(genital):new THREE.Box3();
  // Rig helper bones must not inflate anatomical skin bounds.
  const bodyBox=new THREE.Box3();
  maleSkinMeshes.forEach(mesh=>bodyBox.expandByObject(mesh));
  // Measure only the visible eye surfaces. The eye attachment group also contains its connector arm to the skull node, which must not inflate the anatomical eye-line diagnostic.
  const eyeBox=new THREE.Box3();
  eyes?.traverse(object=>{if(object.isMesh&&/^(eye-white|eye-iris|eye-pupil)$/.test(object.name))eyeBox.expandByObject(object);});
  const hairBox=hair?new THREE.Box3().setFromObject(hair):new THREE.Box3();
  const bodySize=bodyBox.getSize(new THREE.Vector3()),genitalCenter=box.isEmpty()?new THREE.Vector3():box.getCenter(new THREE.Vector3()),eyeCenter=eyeBox.isEmpty()?new THREE.Vector3():eyeBox.getCenter(new THREE.Vector3());
  let baseHairMeshCount=0;maleBaseRoot?.children.filter(object=>object.isMesh&&object.userData.baseMesh).forEach(object=>{if(/(hair|genital|eye-white|eye-iris|eye-pupil)/i.test(object.name))baseHairMeshCount++;});
  const genitalPartNames=[];genital?.traverse(object=>{if(object.isMesh)genitalPartNames.push(object.name);});
  const genitalRootMesh=genital?.getObjectByName("external-anatomy-root");
  let genitalRootSurfaceInset=null;
  if(genitalRootMesh){
    const rootWorld=new THREE.Vector3();genitalRootMesh.getWorldPosition(rootWorld);
    genitalRootSurfaceInset=rootWorld.z-maleFrontSurfaceAt(rootWorld.x,rootWorld.y,rootWorld.z);
  }
  const names=[];for(const attachment of Object.values(maleAppearanceRoot?.userData.attachments||{}))attachment.traverse(object=>{if(object.name)names.push(object.name);});
  const poseRotationMagnitude=maleBaseRoot?.userData.skeleton?.bones.reduce((sum,bone)=>sum+Math.abs(bone.rotation.x)+Math.abs(bone.rotation.y)+Math.abs(bone.rotation.z),0)||0;
  return {
    ready:currentModel==="original"&&!!maleAppearanceRoot,baseModel:maleBaseRoot?.userData.baseModel||null,
    connectionSystems:connectionSystemDiagnostics,
    poseRotationMagnitude,
    baseEmbeddedAnatomyCount:maleBaseRoot?.userData.embeddedAnatomyCount??null,baseHairMeshCount,rigged:maleBaseRoot?.userData.rigged===true,boneCount:maleBaseRoot?.userData.boneNames?.length||0,currentPose:maleBaseRoot?.userData.currentPose||"neutral",
    baseVertexCount:maleBaseRoot?.userData.vertexCount??null,baseTriangleCount:maleBaseRoot?.userData.triangleCount??null,
    pelvisInfluencedVertexCount:maleBaseRoot?.userData.pelvisInfluencedVertexCount??null,
    baseBoundaryEdgeCount:maleBaseRoot?.userData.boundaryEdgeCount??null,baseNonManifoldEdgeCount:maleBaseRoot?.userData.nonManifoldEdgeCount??null,
    baseMeshCount:maleSkinMeshes.length,baseBounds:bodyBox.isEmpty()?[]:[bodyBox.min.y,bodyBox.max.y],
    parts:names,genitalPartNames,genitalContainsEyeMeshes:genitalPartNames.some(name=>/eye/i.test(name)),
    attachmentGroups:Object.fromEntries(["hair","eyes","facialHair","genital","pubic"].map(key=>{const attachment=maleAppearanceRoot?.userData.attachments?.[key],expectedBone=["hair","eyes","facialHair"].includes(key)?"head":"pelvis";return [key,!!attachment&&attachment.parent?.name===expectedBone];})),
    attachmentsAlignedToBody:!!maleAppearanceRoot&&maleAppearanceRoot.parent===modelRoot&&maleAppearanceRoot.position.clone().add(modelRoot.position).length()<1e-6,
    genitalVisible:!!genital?.visible,genitalSize:box.isEmpty()?[]:box.getSize(new THREE.Vector3()).toArray(),
    genitalCenterY:genitalCenter.y,genitalCenterZ:genitalCenter.z,genitalRootSurfaceInset,genitalPelvicHeightRatio:box.isEmpty()||!bodySize.y?null:(genitalCenter.y-bodyBox.min.y)/bodySize.y,genitalFrontDepthRatio:box.isEmpty()||!bodySize.z?null:(genitalCenter.z-bodyBox.min.z)/bodySize.z,genitalWidthRatio:box.isEmpty()||!bodySize.x?null:box.getSize(new THREE.Vector3()).x/bodySize.x,genitalDepthRatio:box.isEmpty()||!bodySize.z?null:box.getSize(new THREE.Vector3()).z/bodySize.z,genitalWithinPelvis:!box.isEmpty()&&genitalCenter.y>bodyBox.min.y+bodySize.y*.35&&genitalCenter.y<bodyBox.min.y+bodySize.y*.46,
    eyesCenterY:eyeCenter.y,eyesHeightRatio:eyeBox.isEmpty()||!bodySize.y?null:(eyeCenter.y-bodyBox.min.y)/bodySize.y,eyesVisible:!eyeBox.isEmpty(),eyesAtHead:eyeBox.isEmpty()||eyeCenter.y>bodyBox.max.y-bodySize.y*.16,
    hairBounds:hairBox.isEmpty()?[]:[hairBox.min.y,hairBox.max.y],hairMeshCount:hair?.children.filter(child=>child.isMesh).length||0,// The whole-body maximum includes a small cranial/forehead transition above the actual scalp apex. Compare the hair to the cranial cap zone, not the body's highest vertex.
    hairAboveScalp:!hairBox.isEmpty()&&hairBox.max.y>bodyBox.max.y-0.008,
    legacySourceLoaded:false,pubicHairVisible:!!pubic?.visible,
    pubicHairIndependent:!!pubic&&pubic.parent?.name==="pelvis"&&genital?.parent?.name==="pelvis"&&genital.children.every(child=>!/(pubic|hair)/i.test(child.name)),
    pubicHairMeshCount:pubic?.children.filter(child=>child.isMesh).length||0,
    skinTone:maleSkinMeshes[0]?.material?.color?.getHexString?.()||null
  };
}
function setAttachmentConnectorLength(section,part,length){
  const record=maleAppearanceRoot?.userData.mountSystems?.[section]?.userData.connectors?.[part];
  return record?record.setLength(length):false;
}
const connectionButton=document.querySelector("#connections");
if(connectionButton){
  connectionButton.addEventListener("click",()=>{
    const visible=setConnectionInspection(!connectionInspectionVisible);
    connectionButton.classList.toggle("active",visible);
    connectionButton.setAttribute("aria-pressed",String(visible));
  });
}
window.OptimumStudioViewer={loadModel,applyDraft,resetModel,setView,setInspectionView,setPelvisInspectionView,setWireframe,setConnectionInspection,setClothingVisible,setPose,setAttachmentConnectorLength,getClothingState,getMaleAppearanceDiagnostics,getRenderDiagnostics,showSource,showEdited,exportModel,getStats,isReady:()=>!!modelRoot};
const active=document.querySelector("[data-model].active")?.dataset.model||"original";
loadModel(active);
