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
        '<div class="muscle-model-controls"><button type="button" class="button primary" id="muscle-model-load">Load 3D anatomy</button><button type="button" class="button secondary" id="anatomy-centre-reset">Reset view</button></div>' +
        '<p id="muscle-model-status" class="muted small-copy" role="status" aria-live="polite">Loading the shared six-layer model. Its first load requires internet; cached assets can be used offline afterwards.</p>' +
        '<div class="muscle-model-stage" id="muscle-model-viewer"><div class="muscle-model-placeholder"><strong>Interactive anatomy not loaded yet</strong><span>Load the model once. It will remain in place as you switch tabs.</span></div></div>' +
      '</section>' +
      '<section class="anatomy-control-widgets" aria-label="Anatomy model controls">' +
        '<section class="anatomy-control-widget anatomy-layer-widget"><div class="anatomy-widget-heading"><h3>Body layers</h3><span class="muted small-copy">Choose what to show</span></div><div class="anatomy-layer-options">' +
          '<label><input type="checkbox" data-anatomy-layer="underwear" checked><span>1. Underwear</span></label>' +
          '<label><input type="checkbox" data-anatomy-layer="skin"><span>2. Naked skin</span></label>' +
          '<label><input type="checkbox" data-anatomy-layer="fat"><span>3. Fat</span></label>' +
          '<label><input type="checkbox" data-anatomy-layer="muscles"><span>4. Muscle</span></label>' +
          '<label><input type="checkbox" data-anatomy-layer="tendons"><span>5. Tendon</span></label>' +
          '<label><input type="checkbox" data-anatomy-layer="skeleton"><span>6. Skeletal</span></label>' +
        '</div><button type="button" class="button secondary anatomy-all-layers" id="anatomy-all-layers">Show all layers</button></section>' +
        '<section class="anatomy-control-widget anatomy-view-widget"><div class="anatomy-widget-heading"><h3>View controls</h3><span class="muted small-copy">Adjust your view</span></div><div class="anatomy-view-options">' +
          '<button type="button" data-anatomy-view="three" class="selected">¾ View</button><button type="button" data-anatomy-view="front">Front</button><button type="button" data-anatomy-view="back">Back</button><button type="button" data-anatomy-view="side">Side</button>' +
        '</div><div class="anatomy-view-actions"><button type="button" class="button secondary" id="anatomy-auto-rotate">Auto rotate</button><button type="button" class="button secondary" id="anatomy-centre-reset">Reset view</button></div><label class="anatomy-explode-control" for="anatomy-explode"><span>Exploded layer view</span><output id="anatomy-explode-value">0%</output><input id="anatomy-explode" type="range" min="0" max="100" value="0"></label></section>' +
      '</section>' +
      '<section class="anatomy-centre-panel" id="anatomy-panel-atlas" data-anatomy-panel="atlas" aria-labelledby="anatomy-tab-atlas" role="tabpanel"><h3>Atlas selection</h3><div id="anatomy-centre-selection" aria-live="polite"><p class="muted">Select an individual structure in the 3D model. Its details and related tools will follow your selection in the other tabs.</p></div><p class="muted small-copy">Layer order: Underwear · Naked skin · Fat · Muscle · Tendon · Skeletal. The layer controls remain in the model above while you move between tabs.</p><p class="muted small-copy">Educational visualisation only — not a medical diagnostic tool.</p></section>' +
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
  root.querySelectorAll("[data-anatomy-layer]").forEach(input => input.addEventListener("change", () => {
    sendViewerCommand({ type: "optimum-anatomy-layer-toggle", layer: input.dataset.anatomyLayer, enabled: input.checked });
  }));
  root.querySelector("#anatomy-all-layers")?.addEventListener("click", () => {
    root.querySelectorAll("[data-anatomy-layer]").forEach(input => { input.checked = true; });
    sendViewerCommand({ type: "optimum-anatomy-show-all-layers" });
  });
  root.querySelectorAll("[data-anatomy-view]").forEach(button => button.addEventListener("click", () => {
    root.querySelectorAll("[data-anatomy-view]").forEach(item => item.classList.toggle("selected", item === button));
    sendViewerCommand({ type: "optimum-anatomy-set-view", view: button.dataset.anatomyView });
  }));
  root.querySelector("#anatomy-auto-rotate")?.addEventListener("click", event => {
    const enabled = !event.currentTarget.classList.contains("selected");
    event.currentTarget.classList.toggle("selected", enabled);
    sendViewerCommand({ type: "optimum-anatomy-auto-rotate", enabled });
  });
  root.querySelector("#anatomy-explode")?.addEventListener("input", event => {
    root.querySelector("#anatomy-explode-value").textContent = event.target.value + "%";
    sendViewerCommand({ type: "optimum-anatomy-explode", value: Number(event.target.value) });
  });
  root.querySelector("#anatomy-centre-reset")?.addEventListener("click", () => {
    root.querySelector("#anatomy-explode").value = "0";
    root.querySelector("#anatomy-explode-value").textContent = "0%";
    root.querySelector("#anatomy-auto-rotate")?.classList.remove("selected");
    root.querySelectorAll("[data-anatomy-view]").forEach(item => item.classList.toggle("selected", item.dataset.anatomyView === "three"));
    sendViewerCommand({ type: "optimum-anatomy-reset-view" });
  });
  const screenChange = event => {
    if (event.detail?.previous === "anatomy-centre" && event.detail?.screen !== "anatomy-centre") {
      viewer?.dispose();
      window.removeEventListener("optimum-form-screen-change", screenChange);
    }
  };
  window.addEventListener("optimum-form-screen-change", screenChange);
}
