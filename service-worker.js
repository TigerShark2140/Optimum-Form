const CACHE_NAME = "optimum-form-shell-v254";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/exercises/manifest.json",
  "./assets/exercises/push-up.gif",
  "./styles/app.css?v=112",
  "./src/app.js",
  "./src/modules/workout.js",
  "./src/modules/official-exercise-media.js",
  "./src/modules/layout.js",
  "./src/modules/self-defence.js",
  "./src/modules/recovery-readiness.js",
  "./src/modules/muscle-recovery.js",
  "./src/modules/anatomy-centre.js",
  "./src/modules/rehabilitation-centre.js",
  "./src/modules/anatomy-model.js",
  "./src/modules/muscle-training-finder.js",
  "./src/modules/anatomy-recommendations.js",
  "./src/modules/shared-anatomy-viewer.js",
  "./styles/rehabilitation.css?v=2",
  "./styles/anatomy-atlas.css?v=5",
  "./anatomy-lab/index.html",
  "./anatomy-lab-v2/index.html",
  "./anatomy-lab-v2/src/main.js",
  "./anatomy-lab-v2/src/styles.css",
  "./assets/anatomy/catalog.json",
  "./assets/anatomy-atlas/data/manifest.json",
  "./assets/anatomy-atlas/data/02_ligaments.bin",
  "./assets/anatomy-atlas/z-anatomy/connective-catalog.json",
  "./assets/anatomy-atlas/z-anatomy/joints_of_lower_limb.glb",
  "./assets/anatomy-atlas/z-anatomy/bones_of_lower_limb.glb",
  "./anatomy-lab/src/main.js",
  "./anatomy-lab/src/engine/atlas.js",
  "./anatomy-lab/src/engine/camera.js",
  "./anatomy-lab/src/engine/shaders.js",
  "./anatomy-lab/src/ui.js",
  "./anatomy-lab/src/regions-def.js",
  "./anatomy-lab/src/regions-ui.js",
  "./anatomy-lab/src/content/regions.js",
  "./anatomy-lab/src/content/structures.js",
  "./anatomy-lab/src/styles.css",
  "./assets/vendor/three/three.module.js",
  "./assets/vendor/three/three.core.js",
  "./assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
  "./assets/vendor/three/examples/jsm/controls/OrbitControls.js",
  "./assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
  "./assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js",
  "./assets/vendor/three/examples/jsm/exporters/GLTFExporter.js",
  "./assets/vendor/meshoptimizer/meshopt_decoder.mjs",
  "./optimum-3d-editor/",
  "./optimum-3d-editor/index.html",
  "./optimum-3d-editor/src/skin-texture-library.js?v=1",
  "./optimum-3d-editor/src/main.js?v=519",
  "./optimum-3d-editor/src/appearance-renderer.js?v=29",
  "./optimum-3d-editor/src/female-skin-weight-transfer.js?v=4",
  "./optimum-3d-editor/src/control-centre-colours.js?v=2",
  "./optimum-3d-editor/src/posing-body-loader.js?v=23",
  "./optimum-3d-editor/assets/skin-textures/skin-textures.json",
  "./assets/anatomy/body-skin.glb",
  "./assets/anatomy/body-muscles.glb",
  "./assets/anatomy/body-skeleton.glb",
  "./assets/anatomy/anatomy-female.glb",
  "./assets/vendor/three/three.core.js",
  "./assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
  "./assets/vendor/three/examples/jsm/controls/OrbitControls.js",
  "./assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
  "./assets/vendor/meshoptimizer/meshopt_decoder.mjs",
  "./assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js",
  "./src/modules/intelligent-workout-adjustments.js",
  "./src/modules/ai-coach.js",
  "./src/modules/coach-plan-import.js",
  "./src/modules/ai-privacy.js",
  "./src/modules/weekly-planner.js",
  "./src/modules/recommendations.js",
  "./src/modules/goals.js",
  "./src/modules/schedule.js",
  "./src/modules/reminders.js",
  "./src/modules/nutrition.js",
  "./src/modules/recipe-centre.js",
  "./src/modules/nutrition-date.js",
  "./src/data/foods.js",
  "./src/modules/kegel.js",
  "./src/modules/edging.js",
  "./src/modules/edging-challenge.js",
  "./src/modules/edging-privacy.js",
  "./src/modules/edging-backup.js",
  "./src/modules/progress.js",
  "./src/modules/backup.js",
  "./src/modules/training-cues.js",
  "./src/modules/screen-wake.js",
  "./src/core/database.js",
  "./assets/app-icon.svg",
  "./assets/apple-touch-icon.png"
];

const SKIN_TEXTURE_MANIFEST = "./optimum-3d-editor/assets/skin-textures/skin-textures.json";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    const manifestResponse = await cache.match(SKIN_TEXTURE_MANIFEST);
    if (manifestResponse) {
      const manifest = await manifestResponse.json();
      const skinTextureUrls = (manifest.textures || []).map(item => "./optimum-3d-editor/" + item.path);
      await cache.addAll(skinTextureUrls);
    }
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("optimum-form-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)))
    ),
    self.clients.claim()
  ]));
});


self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  // Prefer the current deployed 3D Editor whenever online, while retaining successful responses for offline use.
  if (requestUrl.pathname.includes("/optimum-3d-editor/")) {
    const networkFetch = fetch(event.request).then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        return caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).then(() => response);
      }
      return caches.match(event.request).then((cached) => cached || response);
    });
    event.waitUntil(networkFetch.then(() => undefined).catch(() => undefined));
    event.respondWith(networkFetch.catch(() => caches.match(event.request).then((cached) => cached || Response.error())));
    return;
  }

  const networkFetch = fetch(event.request).then((response) => {
    if (response && response.ok) {
      const copy = response.clone();
      return caches.open(CACHE_NAME)
        .then((cache) => cache.put(event.request, copy))
        .catch(() => {})
        .then(() => response);
    }
    return response;
  });

  // Keep the refresh alive after a cache-first response has been returned.
  event.waitUntil(networkFetch.then(() => undefined).catch(() => undefined));

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return networkFetch;
    }).catch(() => networkFetch)
  );
});
