import * as THREE from "three";
import { GLTFLoader } from "../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "../assets/vendor/three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFExporter } from "../assets/vendor/three/examples/jsm/exporters/GLTFExporter.js";

const host = document.getElementById("threeViewport");
const status = document.querySelector(".viewhead .status");
let renderer, scene, camera, controls, modelRoot, bounds, raf, wireframe = false;
let currentModel = "original";
let compareMode = false;
let meshBases = [];
let latestDraft = null;

function message(text) {
  if (!host) return;
  let overlay = host.querySelector(".viewport-message");
  if (!overlay) { overlay = document.createElement("div"); overlay.className = "viewport-message"; host.appendChild(overlay); }
  overlay.textContent = text;
}
function init() {
  if (!host || renderer) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1420);
  camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
  camera.position.set(0, 0.9, 3.8);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute("aria-label", "Interactive 3D anatomy model. Drag to rotate and pinch to zoom.");
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x273449, 2.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(3, 4, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x8abfff, 1.1);
  fill.position.set(-4, 1, -3);
  scene.add(fill);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = true;
  controls.minDistance = 1.0;
  controls.maxDistance = 8;
  controls.target.set(0, 0.85, 0);
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  new ResizeObserver(resize).observe(host);
  resize();
  const tick = () => {
    raf = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  };
  tick();
}
function setStatus(text, ok = false) {
  if (!status) return;
  status.textContent = text;
  status.classList.toggle("connected", ok);
}
function setLayerVisibility() {
  if (!modelRoot) return;
  modelRoot.children.forEach(group => { group.visible = group.name === "skin"; });
}
function captureBaseGeometry() {
  meshBases = [];
  modelRoot.traverse(object => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return;
    const source = object.geometry.attributes.position;
    const base = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) {
      base[i * 3] = source.getX(i);
      base[i * 3 + 1] = source.getY(i);
      base[i * 3 + 2] = source.getZ(i);
    }
    const sourceNormal = object.geometry.attributes.normal;
    let normalBase = null;
    if (sourceNormal) {
      normalBase = new Float32Array(sourceNormal.count * 3);
      for (let i = 0; i < sourceNormal.count; i++) {
        normalBase[i * 3] = sourceNormal.getX(i);
        normalBase[i * 3 + 1] = sourceNormal.getY(i);
        normalBase[i * 3 + 2] = sourceNormal.getZ(i);
      }
    }
    const attr = new THREE.Float32BufferAttribute(base.slice(), 3);
    object.geometry.setAttribute("position", attr);
    object.geometry.deleteAttribute("normal");
    meshBases.push({ mesh: object, array: base, normalArray: normalBase, attr });
  });
}
function loadModel(model) {
  currentModel = model;
  latestDraft = null;
  init();
  if (modelRoot) {
    scene.remove(modelRoot);
    modelRoot.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    modelRoot = null;
  }
  meshBases = [];
  setStatus("LOADING MODEL");
  message("Loading the " + (model === "her" ? "HER female" : "Original male") + " anatomy model…");
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const url = "../assets/anatomy/anatomy-" + (model === "her" ? "female" : "male") + ".glb";
  loader.load(url, gltf => {
    modelRoot = gltf.scene;
    modelRoot.name = "StudioModel";
    scene.add(modelRoot);
    bounds = new THREE.Box3().setFromObject(modelRoot);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    modelRoot.position.sub(center);
    modelRoot.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(modelRoot);
    controls.target.set(0, 0, 0);
    const distance = Math.max(size.y, size.x, size.z) * 2.55;
    camera.position.set(0, size.y * 0.04, distance);
    camera.near = Math.max(0.001, distance / 100);
    camera.far = distance * 20;
    camera.updateProjectionMatrix();
    controls.minDistance = Math.max(0.35, size.y * 0.75);
    controls.maxDistance = size.y * 6;
    controls.update();
    captureBaseGeometry();
    setLayerVisibility();
    setStatus("MODEL CONNECTED", true);
    host.querySelector(".viewport-message")?.remove();
    if (latestDraft) applyDraft(latestDraft);
    else applyDraft(window.OptimumStudioState?.() || {});
  }, xhr => {
    if (xhr.total) setStatus("LOADING " + Math.round(xhr.loaded / xhr.total * 100) + "%");
  }, error => {
    console.error("Optimum Model Studio model load failed", error);
    setStatus("MODEL LOAD FAILED");
    message("The model could not be loaded. Check the connection and refresh to retry.");
  });
}
const clamp01 = n => Math.max(0, Math.min(1, n));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const band = (a, b, fade, t) => smooth(a, a + fade, t) * (1 - smooth(b - fade, b, t));
const delta = value => ((Number(value ?? 50) - 50) / 50);
function applyDraft(draft) {
  latestDraft = draft || {};
  compareMode = false;
  if (!modelRoot || !meshBases.length) return;
  const flat = Object.assign({}, ...Object.values(latestDraft));
  const height = 1 + delta(flat.height) * 0.12;
  const yMin = bounds.min.y, yMax = bounds.max.y, h = Math.max(0.001, yMax - yMin);
  const v = new THREE.Vector3();
  for (const item of meshBases) {
    const { mesh, array, attr } = item;
    mesh.updateWorldMatrix(true, false);
    const worldMatrix = mesh.matrixWorld;
    const inverseWorldMatrix = worldMatrix.clone().invert();
    for (let i = 0; i < array.length; i += 3) {
      v.set(array[i], array[i + 1], array[i + 2]).applyMatrix4(worldMatrix);
      const t = clamp01((v.y - yMin) / h);
      const ax = Math.abs(v.x);
      const armZone = band(0.51, 0.88, 0.06, t) * smooth(0.13, 0.30, ax);
      const forearmZone = band(0.42, 0.64, 0.05, t) * smooth(0.13, 0.30, ax);
      const legZone = band(0.07, 0.49, 0.04, t) * smooth(0.025, 0.22, ax);
      const thighZone = band(0.27, 0.49, 0.05, t) * smooth(0.025, 0.22, ax);
      const calfZone = band(0.07, 0.29, 0.05, t) * smooth(0.025, 0.20, ax);
      const upperArmLengthZone = band(0.58, 0.85, 0.05, t) * smooth(0.13, 0.30, ax);
      const thighLengthZone = band(0.29, 0.50, 0.05, t) * smooth(0.025, 0.22, ax);
      const lowerLegLengthZone = band(0.08, 0.31, 0.05, t) * smooth(0.025, 0.20, ax);
      const shoulderZone = band(0.72, 0.91, 0.07, t);
      const chestZone = band(0.63, 0.79, 0.07, t);
      const waistZone = band(0.48, 0.61, 0.05, t);
      const pelvisZone = band(0.36, 0.51, 0.06, t);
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
      if (currentModel === "her") {
        const front = smooth(0.005, 0.075, v.z);
        const breastZone = chestZone * front * (1 - smooth(0.30, 0.48, ax));
        v.z *= 1 + delta(flat.breastVolume) * 0.16 * breastZone + delta(flat.breastProjection) * 0.18 * breastZone;
        v.x *= 1 + delta(flat.breastSpacing) * 0.09 * breastZone;
        v.z *= 1 + delta(flat.breastShape) * 0.07 * breastZone * smooth(0.68,0.78,t);
      }
      const pelvisPivot = yMin + h * 0.48;
      const shoulderPivot = yMin + h * 0.82;
      const elbowPivot = yMin + h * 0.60;
      const kneePivot = yMin + h * 0.30;
      const ratio = delta(flat.torsoLeg);
      let y = v.y;
      y = pelvisPivot + (y - pelvisPivot) * (y >= pelvisPivot ? 1 + ratio * 0.06 : 1 - ratio * 0.06);
      y += (y - shoulderPivot) * delta(flat.upperArmLength) * 0.12 * upperArmLengthZone;
      y += (y - elbowPivot) * delta(flat.forearmLength) * 0.12 * forearmZone;
      y += (y - pelvisPivot) * delta(flat.thighLength) * 0.12 * thighLengthZone;
      y += (y - kneePivot) * delta(flat.lowerLegLength) * 0.12 * lowerLegLengthZone;
      v.y = y * height;
      v.applyMatrix4(inverseWorldMatrix);
      attr.setXYZ(i / 3, v.x, v.y, v.z);
    }
    attr.needsUpdate = true;
    item.mesh.geometry.computeVertexNormals();
    item.mesh.geometry.computeBoundingSphere();
  }
}

function showSource() {
  if (!modelRoot || !meshBases.length) return false;
  compareMode = true;
  for (const item of meshBases) {
    item.attr.array.set(item.array);
    item.attr.needsUpdate = true;
    const geometry = item.mesh.geometry;
    if (item.normalArray) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(item.normalArray.slice(), 3));
    else geometry.deleteAttribute("normal");
    if (!item.normalArray) geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return true;
}
function showEdited() {
  if (!modelRoot) return false;
  compareMode = false;
  applyDraft(latestDraft || window.OptimumStudioState?.() || {});
  return true;
}

function setView(view) {
  if (!modelRoot || !bounds) return;
  const size = bounds.getSize(new THREE.Vector3());
  const d = Math.max(size.y, size.x, size.z) * 2.55;
  const positions = { front:[0,0,d], side:[d,0,0], back:[0,0,-d], three:[d*0.72,d*0.12,d*0.72] };
  const p = positions[view] || positions.front;
  camera.position.set(p[0], p[1], p[2]);
  controls.target.set(0,0,0);
  controls.update();
}
function setWireframe(enabled) {
  wireframe = !!enabled;
  if (!modelRoot) return;
  modelRoot.traverse(object => {
    if (!object.isMesh) return;
    const mats = Array.isArray(object.material) ? object.material : [object.material];
    mats.forEach(material => { material.wireframe = wireframe; material.needsUpdate = true; });
  });
}

function exportModel() {
  if (!modelRoot) return Promise.reject(new Error("The 3D model is not ready."));
  return new Promise((resolve, reject) => {
    const originalPosition = modelRoot.position.clone();
    const expectedNames = new Set();
    modelRoot.traverse(object => { if (object !== modelRoot && object.name) expectedNames.add(object.name); });
    const restore = () => { modelRoot.position.copy(originalPosition); modelRoot.updateMatrixWorld(true); };
    modelRoot.position.set(0, 0, 0);
    modelRoot.updateMatrixWorld(true);
    const exporter = new GLTFExporter();
    exporter.parse(modelRoot, result => {
      restore();
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.parse(result, "", gltf => {
        const rootNames = new Set(gltf.scene.children.map(child => child.name));
        const required = ["skin", "skeleton", "muscles", "organs", "vessels", "nerves"];
        const missing = required.filter(name => !rootNames.has(name));
        const actualNames = new Set();
        gltf.scene.traverse(object => { if (object.name) actualNames.add(object.name); });
        const missingIdentifiers = [...expectedNames].filter(name => !actualNames.has(name));
        let meshCount = 0, invalidMeshes = 0;
        gltf.scene.traverse(object => {
          if (!object.isMesh) return;
          meshCount++;
          const positions = object.geometry?.attributes?.position;
          const normals = object.geometry?.attributes?.normal;
          if (!positions?.count || !normals?.count) { invalidMeshes++; return; }
          for (let i = 0; i < positions.count; i++) {
            if (!Number.isFinite(positions.getX(i)) || !Number.isFinite(positions.getY(i)) || !Number.isFinite(positions.getZ(i))) { invalidMeshes++; break; }
          }
        });
        if (missing.length || missingIdentifiers.length || meshCount < 100 || invalidMeshes) {
          reject(new Error("Export validation failed. Missing groups: " + (missing.join(", ") || "none") + "; missing structure identifiers: " + missingIdentifiers.length + "; meshes: " + meshCount + "; invalid meshes: " + invalidMeshes + "."));
          return;
        }
        const blob = new Blob([result], { type: "model/gltf-binary" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "optimum-model-studio-" + currentModel + "-approved.glb";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        resolve({ meshCount, fileName: link.download });
      }, error => reject(error));
    }, error => { restore(); reject(error); }, { binary: true, onlyVisible: false });
  });
}

function getStats() {
  let vertexCount = 0, checksum = 0;
  for (const item of meshBases) {
    const a = item.attr.array;
    vertexCount += a.length / 3;
    const step = Math.max(3, Math.floor(a.length / 120));
    for (let i = 0; i < a.length; i += step) checksum += a[i] * (i + 1);
  }
  return { meshCount: meshBases.length, vertexCount, checksum };
}
window.OptimumStudioViewer = { loadModel, applyDraft, setView, setWireframe, showSource, showEdited, exportModel, getStats, isReady: () => !!modelRoot };
const active = document.querySelector("[data-model].active")?.dataset.model || "original";
loadModel(active);
