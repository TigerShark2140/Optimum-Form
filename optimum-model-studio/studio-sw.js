const CACHE_NAME = "optimum-model-studio-v7";
const APP_SHELL = [
  "./",
  "./index.html",
  "./viewer.js",
  "./manifest.webmanifest",
  "./studio-icon.svg",
  "../assets/vendor/three/three.module.js",
  "../assets/vendor/three/three.core.js",
  "../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
  "../assets/vendor/three/examples/jsm/controls/OrbitControls.js",
  "../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
  "../assets/vendor/three/examples/jsm/exporters/GLTFExporter.js",
  "../assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js",
  "../assets/vendor/meshoptimizer/meshopt_decoder.mjs",
  "../assets/anatomy/body-skin.glb",
  "../assets/anatomy/body-muscles.glb",
  "../assets/anatomy/body-skeleton.glb",
  "../assets/anatomy/anatomy-female.glb"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(APP_SHELL.map(path => cache.add(path)));
    const failures = results.map((result, index) => result.status === "rejected" ? { path: APP_SHELL[index], error: String(result.reason) } : null).filter(Boolean);
    if (failures.length) {
      await caches.delete(CACHE_NAME);
      throw new Error("Studio offline cache failed: " + JSON.stringify(failures));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("optimum-model-studio-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)));
    }
    return response;
  })());
});
