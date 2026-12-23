import { getMuscleRegionForStructure } from "./muscle-recovery.js";

const VIEWER_URL = new URL("../../anatomy-lab-v2/index.html?embed=1", import.meta.url);

export async function mountSharedAnatomyViewer(root, onSelect, onReady, options = {}) {
  const host = root?.querySelector("#muscle-model-viewer");
  const status = root?.querySelector("#muscle-model-status");
  const loadButton = root?.querySelector("#muscle-model-load");
  if (!host || !loadButton) return null;

  let frame = null;
  let disposed = false;
  let messageListening = false;
  const receive = event => {
    if (disposed || event.origin !== window.location.origin || event.source !== frame?.contentWindow) return;
    const message = event.data;
    if (message?.type === "optimum-anatomy-error") {
      const detail = String(message.error || "Unknown anatomy loading error");
      if (status) status.textContent = "The 3D anatomy could not load: " + detail;
      if (loadButton) { loadButton.textContent = "Try loading again"; loadButton.disabled = false; }
      return;
    }
    if (message?.type === "optimum-anatomy-pick-debug") {
      const detail = message.detail || {};
      if (status) {
        if (detail.selected?.name) status.textContent = "3D anatomy ready · Selected: " + detail.selected.name + " · " + (detail.selected.layer || detail.target || "Anatomy");
        else if (detail.reason === "No selectable anatomy mesh intersected") status.textContent = "3D anatomy ready · Tap received by the 3D viewer, but no selectable part was found (" + (detail.hitCount ?? 0) + " surface hits).";
        else status.textContent = "3D anatomy ready · Viewer received the tap · " + String(detail.reason || "checking anatomy selection");
      }
    }
    if (message?.type === "optimum-anatomy-ready") {
      if (loadButton) { loadButton.textContent = "3D anatomy ready"; loadButton.disabled = true; }
      if (status) status.textContent = "Shared Interactive Anatomy Atlas ready. Choose a layer, then tap an individual structure.";
      onReady?.({
        meshes: [],
        selectRegion() { return false; },
        reset() { if (frame?.contentWindow) frame.contentWindow.postMessage({ type: "optimum-anatomy-reset-view" }, window.location.origin); }
      });
    }
    if (message?.type === "optimum-anatomy-selection" && message.structure) {
      const structure = message.structure;
      const regionId = structure.kind === "muscle" ? getMuscleRegionForStructure(structure.name) : null;
      onSelect?.(structure.name, regionId, structure);
    }
  };

  const mount = () => {
    if (frame || disposed) return;
    loadButton.disabled = true;
    loadButton.textContent = "Loading anatomy…";
    if (status) status.textContent = "Loading the shared anatomy model… The first load requires internet; the app caches its assets for offline use.";
    frame = document.createElement("iframe");
    frame.title = "Shared interactive male anatomy model";
    frame.loading = "lazy";
    frame.allow = "fullscreen";
    frame.src = VIEWER_URL.href;
    const embeddedHeight = window.matchMedia("(max-width: 760px)").matches ? 562 : 502; // Increased the model viewport again while keeping controls below it.
    // Set the iframe AND its real layout host explicitly. The host used to inherit
    // the legacy 560px recovery-map height in some installed-app CSS states.
    host.style.setProperty("display", "block", "important");
    host.style.setProperty("width", "100%", "important");
    host.style.setProperty("height", embeddedHeight + "px", "important");
    host.style.setProperty("min-height", embeddedHeight + "px", "important");
    host.style.setProperty("max-height", "none", "important");
    host.style.setProperty("overflow", "visible", "important");
    host.style.setProperty("position", "relative", "important");
    host.parentElement?.style.setProperty("height", "auto", "important");
    host.parentElement?.style.setProperty("max-height", "none", "important");
    host.parentElement?.style.setProperty("overflow", "visible", "important");
    frame.style.cssText = `display:block;width:100%;height:${embeddedHeight}px;min-height:${embeddedHeight}px;max-height:none;border:0;border-radius:14px;background:#090d12`;
    frame.addEventListener("load", () => {
      if (status) status.textContent = "Anatomy viewer opened. Waiting for the model to finish loading…";
    }, { once: true });
    host.replaceChildren(frame);
    if (!messageListening) {
      window.addEventListener("message", receive);
      messageListening = true;
    }
  };
  const handleLoad = () => {
    if (frame && loadButton.textContent === "Try loading again") {
      // The parent can report a recoverable bridge error even when the embedded
      // model itself is still healthy. Do not tear down and download the six
      // anatomy layers again in that case; reserve a full remount for a viewer
      // that actually failed before reaching its Ready state.
      try {
        const viewerStatus = frame.contentDocument?.getElementById("status")?.textContent || "";
        if (viewerStatus.startsWith("Ready")) {
          loadButton.textContent = "3D anatomy ready";
          loadButton.disabled = true;
          if (status) status.textContent = "Shared Interactive Anatomy Atlas ready. Choose a layer, then tap an individual structure.";
          return;
        }
      } catch { /* A failed or inaccessible frame must be remounted below. */ }
      frame.remove();
      frame = null;
    }
    mount();
  };
  loadButton.addEventListener("click", handleLoad);
  const reset = () => { if (frame?.contentWindow) frame.contentWindow.postMessage({ type: "optimum-anatomy-reset-view" }, window.location.origin); };
  root.addEventListener("optimum-muscle-view-reset", reset);
  root.addEventListener("optimum-anatomy-view-reset", reset);
  if (options.autoLoad) mount();

  const withViewerDocument = callback => {
    try {
      const doc = frame?.contentDocument;
      if (!doc || !doc.getElementById("scene")) return false;
      return callback(doc);
    } catch { return false; }
  };
  const clickOriginal = selector => withViewerDocument(doc => {
    const control = doc.querySelector(selector);
    if (!control) return false;
    control.click();
    return true;
  });
  const setOriginalRange = (id, value) => withViewerDocument(doc => {
    const control = doc.getElementById(id);
    if (!control) return false;
    control.value = String(Math.max(0, Math.min(100, Number(value) || 0)));
    control.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
    return true;
  });

  return {
    reset() { clickOriginal("#resetView"); },
    setLayer(layer, enabled) {
      if (!["underwear", "skin", "fat", "muscles", "tendons", "skeleton"].includes(layer)) return false;
      return withViewerDocument(doc => {
        const control = doc.querySelector('[data-layer="' + layer + '"]');
        if (!control) return false;
        control.checked = Boolean(enabled);
        control.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
        return true;
      });
    },
    setPreset(preset) {
      if (!["underwear", "skin", "fat", "muscles", "tendons", "skeleton"].includes(preset)) return false;
      return clickOriginal('[data-preset="' + preset + '"]');
    },
    showAllLayers() { return clickOriginal("#allLayers"); },
    setView(view) {
      if (!["three", "front", "back", "side"].includes(view)) return false;
      return clickOriginal('[data-view="' + view + '"]');
    },
    setAutoRotate(enabled) {
      return withViewerDocument(doc => {
        const control = doc.getElementById("autoRotate");
        if (!control) return false;
        if (control.classList.contains("active") !== Boolean(enabled)) control.click();
        return true;
      });
    },
    setExplode(value) { return setOriginalRange("explode", value); },
    resetView() { return clickOriginal("#resetView"); },
    send(message) { if (frame?.contentWindow) frame.contentWindow.postMessage(message, window.location.origin); },
    dispose() {
      disposed = true;
      window.removeEventListener("message", receive);
      loadButton.removeEventListener("click", handleLoad);
      root.removeEventListener("optimum-muscle-view-reset", reset);
      root.removeEventListener("optimum-anatomy-view-reset", reset);
      frame?.remove();
      frame = null;
    }
  };
}
