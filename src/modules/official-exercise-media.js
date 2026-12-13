const APP_RULES = {
  original: { demonstrator: "male" },
  her: { demonstrator: "female" }
};

export function createOfficialExerciseMediaLoader({
  target,
  manifestUrl = new URL("../../assets/exercises/manifest.json", import.meta.url),
  appRootUrl = new URL("../../", import.meta.url),
  fetchImpl = globalThis.fetch
} = {}) {
  const rules = APP_RULES[target];
  if (!rules) throw new Error("A valid app target is required.");
  if (typeof fetchImpl !== "function") throw new Error("Fetch is not available in this browser.");

  let manifestPromise;
  async function loadManifest() {
    if (!manifestPromise) {
      manifestPromise = Promise.resolve(fetchImpl(manifestUrl))
        .then(response => {
          if (!response?.ok) throw new Error("Exercise media manifest is not available.");
          return response.json();
        })
        .then(manifest => {
          if (manifest?.schemaVersion !== 1 ||
              manifest.target !== target ||
              manifest.demonstrator !== rules.demonstrator ||
              !Array.isArray(manifest.assets)) {
            throw new Error("Exercise media manifest does not match this app.");
          }
          const assets = new Map();
          for (const asset of manifest.assets) {
            if (typeof asset?.exerciseId !== "string" ||
                !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset.exerciseId) ||
                asset.file !== "assets/exercises/" + asset.exerciseId + ".gif") {
              continue;
            }
            const fileUrl = new URL(asset.file, appRootUrl);
            if (fileUrl.origin !== new URL(manifestUrl).origin) continue;
            if (assets.has(asset.exerciseId)) {
              throw new Error("Exercise media manifest contains duplicate exercise IDs.");
            }
            assets.set(asset.exerciseId, { ...asset, url: fileUrl.href });
          }
          return assets;
        })
        .catch(() => new Map());
    }
    return manifestPromise;
  }

  return async function officialExerciseMediaFor(exerciseId) {
    if (typeof exerciseId !== "string" || !exerciseId) return null;
    return (await loadManifest()).get(exerciseId) || null;
  };
}
