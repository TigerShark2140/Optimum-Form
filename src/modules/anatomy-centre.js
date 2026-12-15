import { mountSharedAnatomyViewer } from "./shared-anatomy-viewer.js";
import { renderMuscleRecovery } from "./muscle-recovery.js";
import { renderRehabilitationCentre } from "./rehabilitation-centre.js";
import { renderMuscleTrainingFinder } from "./muscle-training-finder.js";

const TABS = ["atlas", "recovery", "rehabilitation", "training", "more"];
const escapeHtml = value => String(value ?? "").replace(/[&<>]/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;" }[char]));

export async function renderAnatomyCentre(root, options = {}) {
  if (!root) return;
  const initialTab = TABS.includes(options.initialTab) ? options.initialTab : "atlas";
  root.innerHTML =
    '<section class="screen-content anatomy-centre">' +
      '<p class="eyebrow">ONE SHARED 3D ANATOMY SYSTEM</p><h2>Anatomy Centre</h2>' +
      '<p class="muted">Explore the body, review training recovery, record rehabilitation progress and find targeted exercises — all connected to one selected anatomical structure.</p>' +
      '<nav class="anatomy-centre-tabs" role="tablist" aria-label="Anatomy Centre sections">' +
        '<button type="button" role="tab" id="anatomy-tab-atlas" data-anatomy-tab="atlas" aria-controls="anatomy-panel-atlas" aria-selected="false">Atlas</button>' +
        '<button type="button" role="tab" id="anatomy-tab-recovery" data-anatomy-tab="recovery" aria-controls="anatomy-panel-recovery" aria-selected="false">Recovery</button>' +
        '<button type="button" role="tab" id="anatomy-tab-rehabilitation" data-anatomy-tab="rehabilitation" aria-controls="anatomy-panel-rehabilitation" aria-label="Rehabilitation" aria-selected="false">Rehab</button>' +
        '<button type="button" role="tab" id="anatomy-tab-training" data-anatomy-tab="training" aria-controls="anatomy-panel-training" aria-selected="false">Training</button>' +
        '<button type="button" role="tab" id="anatomy-tab-more" data-anatomy-tab="more" aria-controls="anatomy-panel-more" aria-selected="false">More</button>' +
      '</nav>' +
      '<section class="anatomy-centre-model" aria-label="Interactive anatomy model">' +
        '<div class="muscle-model-controls"><button type="button" class="button primary" id="muscle-model-load">Load 3D anatomy</button></div>' +
        '<p id="muscle-model-status" class="muted small-copy" role="status" aria-live="polite">Loading the shared six-layer model. Its first load requires internet; cached assets can be used offline afterwards.</p>' +
        '<div class="muscle-model-stage" id="muscle-model-viewer"><div class="muscle-model-placeholder"><strong>Interactive anatomy not loaded yet</strong><span>Load the model once. It will remain in place as you switch tabs.</span></div></div>' +
      '</section>' +
      '<section class="anatomy-centre-controls" aria-label="Original anatomy model controls">' +
        '<aside class="layers panel anatomy-page-layers"><div class="panel-heading"><div><span class="eyebrow">ANATOMICAL LAYERS</span><h3>Explore the body</h3></div><span class="layer-always-visible">Always available</span></div>' +
        '<div class="layer-content"><button id="allLayers" class="small-button all-layers-button" type="button">All layers</button>' +
        '<div class="presets"><button type="button" data-preset="underwear" class="active">Underwear</button><button type="button" data-preset="skin">Naked skin</button><button type="button" data-preset="fat">Fat</button><button type="button" data-preset="muscles">Muscle</button><button type="button" data-preset="tendons">Tendon</button><button type="button" data-preset="skeleton">Skeletal</button></div>' +
        '<div class="layer-list">' +
          '<label><input type="checkbox" data-layer="underwear" checked><span class="swatch underwear"></span><span><b>1. Underwear</b><small>Skin surface with black boxer-briefs; external anatomy concealed</small></span></label>' +
          '<label><input type="checkbox" data-layer="skin"><span class="swatch skin"></span><span><b>2. Naked skin</b><small>Complete external skin anatomy</small></span></label>' +
          '<label><input type="checkbox" data-layer="fat"><span class="swatch fat"></span><span><b>3. Fat</b><small>Illustrative inset shell</small></span></label>' +
          '<label><input type="checkbox" data-layer="muscles"><span class="swatch muscle"></span><span><b>4. Muscle</b><small>Deep and superficial muscle groups</small></span></label>' +
          '<label><input type="checkbox" data-layer="tendons"><span class="swatch tendon"></span><span><b>5. Tendon</b><small>Tendons, ligaments, fascia and supporting tissues</small></span></label>' +
          '<label><input type="checkbox" data-layer="skeleton"><span class="swatch bone"></span><span><b>6. Skeletal</b><small>Bones and cartilage</small></span></label>' +
        '</div><div class="panel-note">Select any combination of layers. The connective-tissue layer includes source anatomy and clearly identified schematic reconstructions.</div></div></aside>' +
        '<aside class="tools panel anatomy-page-tools"><div class="panel-heading"><span class="eyebrow">VIEW CONTROLS</span><button id="toggleTools" class="small-button" type="button" aria-expanded="true">Hide</button></div>' +
        '<div class="tools-content"><div class="view-buttons"><button type="button" data-view="three" class="active">¾</button><button type="button" data-view="front">Front</button><button type="button" data-view="back">Back</button><button type="button" data-view="side">Side</button></div>' +
        '<div class="tool-row"><button type="button" id="autoRotate">⟳ Auto rotate</button><button type="button" id="resetView">Reset</button></div>' +
        '<div class="explode-control"><div><label for="explode">Exploded layer view</label><output id="explodeValue">0%</output></div><input id="explode" type="range" min="0" max="100" value="0"></div>' +
        '<p class="gesture-hint">Drag to rotate · Pinch to zoom · Two-finger drag to pan</p></div></aside>' +
      '</section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-atlas" data-anatomy-panel="atlas" aria-labelledby="anatomy-tab-atlas" role="tabpanel"><h3>Atlas selection</h3><div id="anatomy-centre-selection" aria-live="polite"><p class="muted">Select an individual structure in the 3D model. Its details and related tools will follow your selection in the other tabs.</p></div><p class="muted small-copy">Layer order: Underwear · Naked skin · Fat · Muscle · Tendon · Skeletal. Use the two control widgets directly below the model to adjust the visible layers and camera view.</p><p class="muted small-copy">Educational visualisation only — not a medical diagnostic tool.</p></section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-recovery" data-anatomy-panel="recovery" aria-labelledby="anatomy-tab-recovery" role="tabpanel" hidden><div id="anatomy-centre-recovery-root"><p class="muted">Loading recovery data…</p></div></section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-rehabilitation" data-anatomy-panel="rehabilitation" aria-labelledby="anatomy-tab-rehabilitation" role="tabpanel" hidden><div id="anatomy-centre-rehabilitation-root"><p class="muted">Loading rehabilitation records…</p></div></section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-training" data-anatomy-panel="training" aria-labelledby="anatomy-tab-training" role="tabpanel" hidden><div id="anatomy-centre-training-root"><p class="muted">Loading targeted exercise library…</p></div></section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-more" data-anatomy-panel="more" aria-labelledby="anatomy-tab-more" role="tabpanel" hidden><h3>More anatomy tools</h3><p class="muted">Additional anatomy, mobility and assessment tools can be added here without creating another 3D model.</p></section>' +
    '</section>';

  const panelRoots = {
    recovery: root.querySelector("#anatomy-centre-recovery-root"),
    rehabilitation: root.querySelector("#anatomy-centre-rehabilitation-root"),
    training: root.querySelector("#anatomy-centre-training-root")
  };
  const selectTab = tab => {
    const active = TABS.includes(tab) ? tab : "atlas";
    root.querySelectorAll("[data-anatomy-tab]").forEach(button => {
      const selected = button.dataset.anatomyTab === active;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    root.querySelectorAll("[data-anatomy-panel]").forEach(panel => {
      panel.hidden = panel.dataset.anatomyPanel !== active;
    });
  };
  root.querySelectorAll("[data-anatomy-tab]").forEach(button => {
    button.addEventListener("click", () => selectTab(button.dataset.anatomyTab));
    button.addEventListener("keydown", event => {
      const tabs = [...root.querySelectorAll("[data-anatomy-tab]")];
      const index = tabs.indexOf(button);
      let nextIndex = null;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;
      if (nextIndex !== null) {
        event.preventDefault();
        selectTab(tabs[nextIndex].dataset.anatomyTab);
        tabs[nextIndex].focus();
      }
    });
  });
  selectTab(initialTab);

  const selectionLabel = root.querySelector("#anatomy-centre-selection");
  const distributeSelection = (name, regionId, structure) => {
    const detail = { name, regionId, structure };
    selectionLabel.innerHTML = '<h4>' + String(name || "Selected structure").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char])) + '</h4><p class="muted small-copy">Type: ' + escapeHtml(structure?.kind || "Structure") + ' · Layer: ' + escapeHtml(structure?.layer || "Anatomy") + '</p>';
    for (const panelRoot of Object.values(panelRoots)) {
      panelRoot?.dispatchEvent(new CustomEvent("optimum-anatomy-selection", { detail }));
    }
    const nestedFinder = panelRoots.rehabilitation?.querySelector("#muscle-training-finder-root");
    nestedFinder?.dispatchEvent(new CustomEvent("optimum-anatomy-selection", { detail }));
  };

  let viewerApi = null, viewerReady = false, recoveryHighlights = null;
  panelRoots.recovery.addEventListener("optimum-muscle-highlights-change", event => {
    recoveryHighlights = event.detail;
    if (viewerReady) viewerApi?.send({ type: "optimum-anatomy-recovery-highlights", ...recoveryHighlights });
  });

  await Promise.all([
    renderMuscleRecovery(panelRoots.recovery, { sharedViewer: true }),
    renderRehabilitationCentre(panelRoots.rehabilitation, { sharedViewer: true }),
    renderMuscleTrainingFinder(panelRoots.training, { sharedViewer: true })
  ]);

  const viewer = await mountSharedAnatomyViewer(root, distributeSelection, () => {
    viewerReady = true;
    if (recoveryHighlights) viewerApi?.send({ type: "optimum-anatomy-recovery-highlights", ...recoveryHighlights });
  }, { autoLoad: true });
  viewerApi = viewer;
  if (viewerReady && recoveryHighlights) viewerApi?.send({ type: "optimum-anatomy-recovery-highlights", ...recoveryHighlights });
  const sendViewerCommand = message => viewerApi?.send(message);
  root.querySelectorAll("[data-layer]").forEach(input => input.addEventListener("change", () => {
    viewerApi?.setLayer(input.dataset.layer, input.checked);
    if (input.checked && ["underwear", "skin"].includes(input.dataset.layer)) {
      const otherLayer = root.querySelector('[data-layer="' + (input.dataset.layer === "underwear" ? "skin" : "underwear") + '"]');
      if (otherLayer) { otherLayer.checked = false; viewerApi?.setLayer(otherLayer.dataset.layer, false); }
    }
  }));
  root.querySelectorAll("[data-preset]").forEach(button => button.addEventListener("click", () => {
    root.querySelectorAll("[data-preset]").forEach(item => item.classList.toggle("active", item === button));
    viewerApi?.setPreset(button.dataset.preset);
    root.querySelectorAll("[data-layer]").forEach(input => { input.checked = input.dataset.layer === button.dataset.preset; });
  }));
  root.querySelector("#allLayers")?.addEventListener("click", () => {
    root.querySelectorAll("[data-layer]").forEach(input => { input.checked = true; });
    root.querySelectorAll("[data-preset]").forEach(button => button.classList.remove("active"));
    viewerApi?.showAllLayers();
  });
  root.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => {
    root.querySelectorAll("[data-view]").forEach(item => item.classList.toggle("active", item === button));
    viewerApi?.setView(button.dataset.view);
  }));
  root.querySelector("#autoRotate")?.addEventListener("click", event => {
    const enabled = !event.currentTarget.classList.contains("active");
    event.currentTarget.classList.toggle("active", enabled);
    viewerApi?.setAutoRotate(enabled);
  });
  root.querySelector("#explode")?.addEventListener("input", event => {
    root.querySelector("#explodeValue").textContent = event.target.value + "%";
    viewerApi?.setExplode(Number(event.target.value));
  });
  root.querySelector("#resetView")?.addEventListener("click", () => {
    const explode = root.querySelector("#explode");
    if (explode) explode.value = "0";
    root.querySelector("#explodeValue").textContent = "0%";
    root.querySelector("#autoRotate")?.classList.remove("active");
    root.querySelectorAll("[data-view]").forEach(item => item.classList.toggle("active", item.dataset.view === "three"));
    viewerApi?.resetView();
  });
  root.querySelector("#toggleTools")?.addEventListener("click", event => {
    const tools = root.querySelector(".anatomy-page-tools");
    const collapsed = tools?.classList.toggle("collapsed") ?? false;
    event.currentTarget.textContent = collapsed ? "View" : "Hide";
    event.currentTarget.setAttribute("aria-expanded", String(!collapsed));
  });
  const screenChange = event => {
    if (event.detail?.previous === "anatomy-centre" && event.detail?.screen !== "anatomy-centre") {
      viewer?.dispose();
      window.removeEventListener("optimum-form-screen-change", screenChange);
    }
  };
  window.addEventListener("optimum-form-screen-change", screenChange);
}
