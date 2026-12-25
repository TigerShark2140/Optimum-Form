const DEFAULT_MANIFEST_URL = new URL("../assets/skin-textures/skin-textures.json", import.meta.url);

function validateManifest(manifest) {
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.textures)) {
    throw new Error("The local skin texture manifest is invalid.");
  }
  for (const sex of ["male", "female"]) {
    const rows = manifest.textures.filter(item => item.sex === sex);
    if (rows.length !== 20 || rows.some(item => item.license !== "CC0" || item.format !== "webp")) {
      throw new Error("The local " + sex + " skin texture list is incomplete or unverified.");
    }
  }
  return manifest;
}

export function createSkinTextureLibrary({
  loader,
  fetcher = globalThis.fetch,
  manifestUrl = DEFAULT_MANIFEST_URL,
  maxCached = 4
} = {}) {
  if (!loader || typeof loader.loadAsync !== "function") {
    throw new TypeError("A Three.js TextureLoader is required.");
  }
  if (typeof fetcher !== "function") {
    throw new TypeError("A local manifest fetch function is required.");
  }
  const cache = new Map();
  const pending = new Map();
  const active = new Map();
  const requests = new Map();
  let manifestPromise = null;

  async function getManifest() {
    if (!manifestPromise) {
      manifestPromise = Promise.resolve(fetcher(manifestUrl)).then(async response => {
        if (!response?.ok) throw new Error("Could not load the bundled skin texture manifest.");
        return validateManifest(await response.json());
      }).catch(error => {
        manifestPromise = null;
        throw error;
      });
    }
    return manifestPromise;
  }

  async function list(sex) {
    if (sex !== "male" && sex !== "female") return [];
    const manifest = await getManifest();
    return manifest.textures.filter(item => item.sex === sex).map(item => ({
      id: item.id,
      label: item.label,
      path: item.path
    }));
  }

  function touch(id, texture) {
    cache.delete(id);
    cache.set(id, texture);
  }

  function prune() {
    while (cache.size > Math.max(2, maxCached)) {
      const activeIds = new Set(active.values());
      const victim = [...cache.keys()].find(id => !activeIds.has(id));
      if (!victim) break;
      const texture = cache.get(victim);
      texture?.dispose?.();
      cache.delete(victim);
    }
  }

  async function loadTexture(item) {
    if (cache.has(item.id)) {
      const cached = cache.get(item.id);
      touch(item.id, cached);
      return cached;
    }
    if (pending.has(item.id)) return pending.get(item.id);
    const url = new URL("../" + item.path, import.meta.url).href;
    const promise = loader.loadAsync(url).then(texture => {
      if (!texture) throw new Error("The selected skin texture could not be decoded: " + item.id);
      touch(item.id, texture);
      return texture;
    }).finally(() => pending.delete(item.id));
    pending.set(item.id, promise);
    return promise;
  }

  async function apply(body, sex, id = null) {
    if (sex !== "male" && sex !== "female") throw new TypeError("Skin texture sex must be male or female.");
    if (!body || typeof body.setSkinTexture !== "function") return false;
    const request = (requests.get(sex) || 0) + 1;
    requests.set(sex, request);
    if (!id) {
      body.setSkinTexture(null);
      active.delete(sex);
      prune();
      return true;
    }
    const manifest = await getManifest();
    const item = manifest.textures.find(entry => entry.id === id && entry.sex === sex);
    if (!item) throw new Error("The selected skin texture is not available for the " + sex + " model.");
    const texture = await loadTexture(item);
    if (requests.get(sex) !== request) return false;
    body.setSkinTexture(texture);
    active.set(sex, id);
    prune();
    return true;
  }

  return {
    list,
    apply,
    current(sex) { return active.get(sex) || null; },
    dispose() {
      for (const texture of cache.values()) texture?.dispose?.();
      cache.clear();
      pending.clear();
      active.clear();
      requests.clear();
      manifestPromise = null;
    }
  };
}
