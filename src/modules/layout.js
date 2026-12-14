import { getRecord, putRecord } from "../core/database.js";

const PAGE_WIDGETS = {
  home: ".welcome, #home-reminders-root, .home-grid, .home-section, .home-panel",
  dashboard: ".dashboard-screen > .dashboard-metrics, .dashboard-screen > .dashboard-panel, .dashboard-screen > .dashboard-section, .dashboard-screen > .dashboard-card, .dashboard-screen > .dashboard-activity-tabs, .dashboard-screen > #home-reminders-root, .dashboard-screen > .feature-panel",
  recommendations: ".recommendation-screen > .recommendation-summary, .recommendation-screen > .feature-panel, .recommendation-screen > .recommendation-actions",
  workout: "#workout-panel > *, .workout-screen > .feature-panel, .workout-screen > section",
  kegel: ".personal-training-portal > .kegel-panel, .personal-training-portal > section, .kegel-centre > .kegel-actions, .kegel-centre > .kegel-panel, .kegel-centre > section",
  edging: ".edging-centre > [data-layout-id^=\"edging-\"]",
  nutrition: ".nutrition-centre > section, .nutrition-centre > .nutrition-form, .nutrition-centre > .nutrition-summary, .nutrition-centre > .nutrition-date, .nutrition-centre > .nutrition-period, .nutrition-centre > .nutrition-recommendations, .nutrition-centre > .section-heading, #recipe-centre-root > .recipe-centre",
  schedule: ".schedule-screen > .schedule-daily-routine, .schedule-screen > .schedule-view-toggle, .schedule-screen > section, .schedule-screen > div, .schedule-screen > form",
  goals: ".goals-screen > form > .feature-panel, .goals-screen > form > section",
  progress: ".progress-centre > section, .progress-centre > .progress-area, .progress-centre > .feature-panel",
  settings: ".settings-group, #backup-root > .backup-centre, #backup-root > .settings-group",
  "ai-coach": ".ai-coach-screen > .ai-coach-panel",
  "self-defence": ".self-defence-intro, .self-defence-section, .self-defence-safety",
  "recovery-readiness": ".recovery-readiness-screen > .recovery-readiness-intro, .recovery-readiness-screen > .recovery-checkin, .recovery-readiness-screen > .recovery-result, .recovery-readiness-screen > .recovery-history, .recovery-readiness-screen > .recovery-readiness-privacy"
};

const layoutObservers = new WeakMap();
const layoutPending = new WeakMap();

const slug = value => String(value || "section").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const titleFor = element => {
  if (element.classList.contains("exercise-filter-group")) {
    const label = element.querySelector(".filter-group-title strong")?.textContent?.trim();
    if (label) return label;
  }
  if (element.classList.contains("filter-row")) {
    if (element.querySelector("[data-filter]")) return "Exercise Type";
    if (element.querySelector("[data-library-difficulty]")) return "Difficulty Level";
  }
  const heading = element.querySelector(":scope > h2, :scope > h3, :scope > h4, :scope .section-heading h3, :scope .portal-heading h3, :scope .progress-area-heading > h3, :scope legend");
  return (heading?.textContent || element.getAttribute("aria-label") || element.id || (element.classList[0] || "Section").replace(/[-_]+/g, " ")).trim().slice(0, 70);
};
const isSessionScreen = root => root.querySelector(".active-workout, .guided-routine-screen, .kegel-session-head, .edging-session");

function candidateNodes(root, page) {
  const selector = PAGE_WIDGETS[page];
  if (!selector || !root) return [];
  let matches = [...root.querySelectorAll(selector)].filter(node => !node.closest("[data-layout-widget]"));
  if ((page === "workout" || page === "kegel") && isSessionScreen(root)) return [];
  if (!matches.length) return [];
  // Keep only the outermost selected sections. This prevents a broad page
  // selector from wrapping a panel and then wrapping its nested cards again.
  matches = matches.filter(node => !matches.some(other => other !== node && other.contains(node)));
  // Selected sections may live in different source containers (for example,
  // Settings and Backup). They are intentionally gathered into one page
  // canvas so every meaningful section can be reordered together.
  return matches;
}

export async function applyPageLayout(root, page) {
  if (!root || !PAGE_WIDGETS[page] || root.querySelector(`[data-layout-canvas="${page}"]`)) return false;
  let pending = layoutPending.get(root);
  if (!pending) { pending = new Set(); layoutPending.set(root, pending); }
  if (pending.has(page)) return false;
  pending.add(page);
  const nodes = candidateNodes(root, page);
  if (nodes.length < 1) { pending.delete(page); return false; }

  const recordId = "layout:" + page;
  let saved = {};
  try { saved = (await getRecord("settings", recordId))?.value || {}; }
  catch (error) { console.warn("Layout preferences could not be loaded:", error); }

  const homeGrid = page === "home" ? root.querySelector(".home-grid") : null;
  const homeTileDefaults = homeGrid ? [...homeGrid.querySelectorAll(":scope > .feature-tile")] : [];
  const applyHomeTileOrder = order => {
    if (!homeGrid) return;
    const tiles = new Map(homeTileDefaults.map(tile => [tile.dataset.go, tile]));
    const arranged = Array.isArray(order) ? order.filter(id => tiles.has(id)).map(id => tiles.get(id)) : [];
    for (const tile of homeTileDefaults) if (!arranged.includes(tile)) arranged.push(tile);
    for (const tile of arranged) homeGrid.append(tile);
  };
  if (homeGrid) applyHomeTileOrder(saved.homeTileOrder);
  const entries = nodes.map((node, index) => {
    const baseId = node.dataset.layoutId || node.id || slug(titleFor(node)) || slug(node.classList[0]) || "section";
    const duplicateIndex = nodes.slice(0, index).filter(previous => (previous.dataset.layoutId || previous.id || slug(titleFor(previous)) || slug(previous.classList[0]) || "section") === baseId).length;
    const id = duplicateIndex ? baseId + "-" + (duplicateIndex + 1) : baseId;
    node.dataset.layoutId = id;
    const title = titleFor(node);
    const widget = document.createElement("div");
    widget.className = "layout-widget";
    widget.dataset.layoutWidget = id;
    widget.dataset.layoutTitle = title;
    const header = document.createElement("div");
    header.className = "layout-widget-header";
    const heading = node.querySelector(":scope > h2, :scope > h3, :scope > h4, :scope .section-heading h3, :scope .portal-heading h3, :scope .progress-area-heading > h3, :scope legend");
    if (heading) header.append(heading);
    else {
      const label = document.createElement("strong");
      label.className = "layout-widget-title";
      label.textContent = title;
      header.append(label);
    }
    // Do not infer header actions from button wording. Labels such as "Start
    // strengthening", "Start session" and "Save Quick Start" belong to their
    // own section cards. Keep ordinary controls where they were authored.
    // Only an explicitly marked action may be promoted into this header.
    const actions = document.createElement("div");
    actions.className = "layout-widget-primary-actions";
    for (const action of [...node.querySelectorAll("[data-layout-primary-action='true']")]) actions.append(action);
    if (actions.childElementCount) header.append(actions);
    const originalStart = node.querySelector("[data-layout-start-action='true']") || [...node.querySelectorAll("button, a, [role='button']")].find(control => !control.closest("#progress-photo-form, #progress-camera-panel") && /^(start|begin)\b/i.test((control.textContent || "").trim()));
    let compactStart = null;
    if (originalStart) {
      compactStart = document.createElement("button");
      compactStart.type = "button";
      compactStart.className = "layout-widget-start";
      compactStart.dataset.layoutStart = id;
      compactStart.textContent = "Start";
      compactStart.setAttribute("aria-label", "Start " + title);
      compactStart.addEventListener("click", () => originalStart.click());
      header.append(compactStart);
    }
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "layout-collapse-toggle";
    toggle.dataset.layoutCollapse = id;
    toggle.setAttribute("aria-label", (saved.collapsed || []).includes(id) ? "Expand " + title : "Collapse " + title);
    toggle.textContent = (saved.collapsed || []).includes(id) ? "＋" : "−";
    header.append(toggle);
    node.classList.add("layout-widget-content");
    node.parentElement.insertBefore(widget, node);
    widget.append(header, node);
    return { id, widget, node, title, index };
  });
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const order = Array.isArray(saved.order) ? saved.order.filter(id => byId.has(id)) : [];
  for (const entry of entries) if (!order.includes(entry.id)) order.push(entry.id);
  const hidden = new Set(Array.isArray(saved.hidden) ? saved.hidden.filter(id => byId.has(id)) : []);
  const collapsed = new Set(Array.isArray(saved.collapsed) ? saved.collapsed.filter(id => byId.has(id)) : []);

  const canvas = document.createElement("div");
  canvas.className = "layout-canvas";
  canvas.dataset.layoutCanvas = page;
  const toolbar = document.createElement("div");
  toolbar.className = "layout-toolbar";
  toolbar.innerHTML = '<div><strong>Page layout</strong><small>Arrange sections the way you like.</small></div><button type="button" class="button secondary layout-edit-toggle">Edit layout</button>';
  const widgets = document.createElement("div");
  widgets.className = "layout-widgets";
  canvas.append(toolbar, widgets);
  entries[0].widget.parentElement.insertBefore(canvas, entries[0].widget);
  for (const id of order) widgets.append(byId.get(id).widget);
  const save = async () => {
    const value = {
      order: [...widgets.querySelectorAll(":scope > [data-layout-widget]")].map(node => node.dataset.layoutWidget),
      hidden: [...hidden],
      collapsed: [...collapsed],
      ...(homeGrid ? { homeTileOrder: [...homeGrid.querySelectorAll(":scope > .feature-tile")].map(tile => tile.dataset.go) } : {})
    };
    try { await putRecord("settings", { id: recordId, value, updatedAt: new Date().toISOString() }); }
    catch (error) { announce("Your layout could not be saved. Check available device storage and try again."); console.error("Layout save:", error); }
  };
  const announce = message => {
    const status = canvas.querySelector(".layout-status");
    if (status) status.textContent = message;
    const live = document.querySelector("#app-announcements");
    if (live) live.textContent = message;
  };
  const applyVisibility = () => {
    for (const entry of entries) {
      entry.widget.hidden = hidden.has(entry.id);
      entry.node.hidden = collapsed.has(entry.id);
      const compactStart = entry.widget.querySelector("[data-layout-start]");
      if (compactStart) compactStart.hidden = !collapsed.has(entry.id);
      const toggle = entry.widget.querySelector("[data-layout-collapse]");
      if (toggle) {
        toggle.textContent = collapsed.has(entry.id) ? "＋" : "−";
        toggle.setAttribute("aria-expanded", String(!collapsed.has(entry.id)));
        toggle.setAttribute("aria-label", (collapsed.has(entry.id) ? "Expand " : "Collapse ") + entry.title);
      }
    }
  };
  const updateHomeTileMoveButtons = () => {
    if (!homeGrid) return;
    const tiles = [...homeGrid.querySelectorAll(":scope > .feature-tile")];
    tiles.forEach((tile, index) => {
      const controls = tile.querySelector(".layout-home-tile-controls");
      if (!controls) return;
      const up = controls.querySelector('[data-home-tile-move="up"]');
      const down = controls.querySelector('[data-home-tile-move="down"]');
      const left = controls.querySelector('[data-home-tile-move="left"]');
      const right = controls.querySelector('[data-home-tile-move="right"]');
      if (up) up.disabled = index < 2;
      if (down) down.disabled = index + 2 >= tiles.length;
      if (left) left.disabled = index % 2 === 0;
      if (right) right.disabled = index % 2 === 1 || index + 1 >= tiles.length;
    });
  };
  const updateMoveButtons = () => {
    const visible = [...widgets.querySelectorAll(":scope > [data-layout-widget]:not([hidden])")];
    visible.forEach((widget, index) => {
      const up = widget.querySelector("[data-layout-move=\"up\"]");
      const down = widget.querySelector("[data-layout-move=\"down\"]");
      if (up) up.disabled = index === 0;
      if (down) down.disabled = index === visible.length - 1;
    });
    updateHomeTileMoveButtons();
  };
  const renderEditor = editing => {
    canvas.classList.toggle("layout-editing", editing);
    const button = toolbar.querySelector(".layout-edit-toggle");
    button.textContent = editing ? "Done" : "Edit layout";
    toolbar.querySelector(".layout-editor")?.remove();
    if (!editing) {
      widgets.querySelectorAll(".layout-move-controls").forEach(controls => controls.remove());
      widgets.querySelectorAll(".layout-home-tile-controls").forEach(controls => controls.remove());
      return;
    }
    const editor = document.createElement("div");
    editor.className = "layout-editor";
    editor.innerHTML = '<p class="muted small-copy">Use the arrows on each home tile to move it up, down, left or right. Use the up and down arrows on other sections to rearrange them. You can also drag section handles. Hide sections you do not need, or add them back below.</p><div class="layout-hidden-list"></div><button type="button" class="text-button layout-reset">Reset this page to default</button>';
    const hiddenList = editor.querySelector(".layout-hidden-list");
    for (const entry of entries) {
      const controls = document.createElement("div");
      controls.className = "layout-widget-controls";
      controls.innerHTML = '<span></span><button type="button" class="text-button layout-hide"></button>';
      controls.querySelector("span").textContent = entry.title;
      controls.querySelector("button").textContent = hidden.has(entry.id) ? "Add back" : "Hide";
      controls.querySelector("button").dataset.layoutToggle = entry.id;
      hiddenList.append(controls);
    }
    toolbar.append(editor);
    widgets.querySelectorAll(".layout-move-controls").forEach(controls => controls.remove());
    widgets.querySelectorAll(".layout-home-tile-controls").forEach(controls => controls.remove());
    for (const entry of entries) {
      const controls = document.createElement("div");
      controls.className = "layout-move-controls";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "layout-move-button";
      up.dataset.layoutMove = "up";
      up.textContent = "↑";
      up.setAttribute("aria-label", "Move " + entry.title + " up");
      const down = document.createElement("button");
      down.type = "button";
      down.className = "layout-move-button";
      down.dataset.layoutMove = "down";
      down.textContent = "↓";
      down.setAttribute("aria-label", "Move " + entry.title + " down");
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "layout-drag-handle";
      handle.textContent = "⠿";
      handle.setAttribute("aria-label", "Drag " + entry.title + " section");
      handle.title = "Drag to rearrange";
      controls.append(up, down, handle);
      entry.widget.prepend(controls);
    }
    if (homeGrid) {
      for (const tile of homeTileDefaults) {
        const controls = document.createElement("div");
        controls.className = "layout-home-tile-controls";
        for (const [direction, symbol] of [["up","↑"],["down","↓"],["left","←"],["right","→"]]) {
          const move = document.createElement("button");
          move.type = "button";
          move.className = "layout-home-tile-move";
          move.dataset.homeTileMove = direction;
          move.textContent = symbol;
          move.setAttribute("aria-label", "Move " + (tile.textContent || tile.dataset.go) + " " + direction);
          controls.append(move);
        }
        tile.prepend(controls);
      }
    }
    updateMoveButtons();
  };
  applyVisibility();
  let editing = false, dragging = null;
  toolbar.querySelector(".layout-edit-toggle").addEventListener("click", () => {
    editing = !editing;
    renderEditor(editing);
  });
  toolbar.addEventListener("click", async event => {
    const toggle = event.target.closest("[data-layout-toggle]");
    if (toggle) {
      const id = toggle.dataset.layoutToggle;
      if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
      applyVisibility();
      await save();
      renderEditor(true);
      announce(hidden.has(id) ? "Section hidden. Its information is still saved." : "Section added back.");
      return;
    }
    if (event.target.closest(".layout-reset")) {
      hidden.clear();
      collapsed.clear();
      applyVisibility();
      for (const entry of entries.sort((a,b) => a.index-b.index)) widgets.append(entry.widget);
      if (homeGrid) for (const tile of homeTileDefaults) homeGrid.append(tile);
      applyVisibility();
      await save();
      renderEditor(true);
      announce("This page has been reset to its default layout.");
    }
  });
  widgets.addEventListener("click", async event => {
    const collapseButton = event.target.closest("[data-layout-collapse]");
    if (collapseButton) {
      const id = collapseButton.dataset.layoutCollapse;
      if (collapsed.has(id)) collapsed.delete(id); else collapsed.add(id);
      applyVisibility();
      await save();
      announce((collapsed.has(id) ? "Collapsed " : "Expanded ") + (byId.get(id)?.title || "section") + ". Layout saved.");
      return;
    }
    const tileButton = event.target.closest("[data-home-tile-move]");
    if (editing && tileButton && homeGrid) {
      event.preventDefault();
      event.stopPropagation();
      const tile = tileButton.closest(".feature-tile");
      const tiles = [...homeGrid.querySelectorAll(":scope > .feature-tile")];
      const index = tiles.indexOf(tile);
      const direction = tileButton.dataset.homeTileMove;
      const offsets = { up: -2, down: 2, left: -1, right: 1 };
      const targetIndex = index + offsets[direction];
      if (!tile || targetIndex < 0 || targetIndex >= tiles.length ||
          (direction === "left" && index % 2 === 0) ||
          (direction === "right" && (index % 2 === 1 || targetIndex >= tiles.length))) return;
      const reordered = [...tiles];
      [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
      for (const item of reordered) homeGrid.append(item);
      updateHomeTileMoveButtons();
      await save();
      announce("Moved " + (tile.textContent || "home tile").trim() + " " + direction + ". Home layout saved.");
      return;
    }
    const button = event.target.closest("[data-layout-move]");
    if (!editing || !button) return;
    const widget = button.closest("[data-layout-widget]");
    const visible = [...widgets.querySelectorAll(":scope > [data-layout-widget]:not([hidden])")];
    const index = visible.indexOf(widget);
    const direction = button.dataset.layoutMove;
    const neighbour = visible[index + (direction === "up" ? -1 : 1)];
    if (!widget || !neighbour) return;
    if (direction === "up") widgets.insertBefore(widget, neighbour);
    else widgets.insertBefore(widget, neighbour.nextSibling);
    updateMoveButtons();
    await save();
    announce("Moved " + (widget.dataset.layoutTitle || "section") + (direction === "up" ? " up." : " down.") + " Layout saved.");
  });
  const doc = widgets.ownerDocument;
  let dragPointerId = null, activeHandle = null, touchIdentifier = null;
  const reorderAtY = clientY => {
    if (!dragging) return;
    const target = [...widgets.querySelectorAll(":scope > [data-layout-widget]:not([hidden])")].find(node => {
      if (node === dragging) return false;
      const rect = node.getBoundingClientRect();
      return clientY < rect.top + rect.height / 2;
    });
    if (target) widgets.insertBefore(dragging, target);
    else widgets.append(dragging);
  };
  const moveToPointer = event => {
    if (!dragging || event.pointerId !== dragPointerId) return;
    reorderAtY(event.clientY);
  };
  const moveToTouch = event => {
    if (!dragging || touchIdentifier === null) return;
    const touch = [...event.changedTouches, ...event.touches].find(item => item.identifier === touchIdentifier);
    if (!touch) return;
    event.preventDefault();
    reorderAtY(touch.clientY);
  };
  const finishDrag = async event => {
    if (!dragging || (event && event.pointerId !== undefined && event.pointerId !== dragPointerId)) return;
    dragging.classList.remove("layout-dragging");
    dragging = null;
    dragPointerId = null;
    touchIdentifier = null;
    if (activeHandle) activeHandle.removeEventListener("lostpointercapture", finishDrag);
    activeHandle = null;
    doc.removeEventListener("pointermove", moveToPointer, true);
    doc.removeEventListener("pointerup", finishDrag, true);
    doc.removeEventListener("pointercancel", finishDrag, true);
    doc.removeEventListener("touchmove", moveToTouch, true);
    doc.removeEventListener("touchend", finishDrag, true);
    doc.removeEventListener("touchcancel", finishDrag, true);
    await save();
    announce("Page layout saved.");
  };
  widgets.addEventListener("touchstart", event => {
    const handle = event.target.closest(".layout-drag-handle");
    if (!editing || !handle || event.touches.length !== 1) return;
    const touch = event.changedTouches[0];
    const widget = handle.closest("[data-layout-widget]");
    if (!widget || !touch) return;
    dragging = widget;
    touchIdentifier = touch.identifier;
    activeHandle = handle;
    widget.classList.add("layout-dragging");
    doc.addEventListener("touchmove", moveToTouch, { capture: true, passive: false });
    doc.addEventListener("touchend", finishDrag, true);
    doc.addEventListener("touchcancel", finishDrag, true);
    event.preventDefault();
  }, { passive: false });
  widgets.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch") return;
    const handle = event.target.closest(".layout-drag-handle");
    if (!editing || !handle || event.isPrimary === false) return;
    const widget = handle.closest("[data-layout-widget]");
    if (!widget) return;
    dragging = widget;
    dragPointerId = event.pointerId;
    activeHandle = handle;
    widget.classList.add("layout-dragging");
    doc.addEventListener("pointermove", moveToPointer, true);
    doc.addEventListener("pointerup", finishDrag, true);
    doc.addEventListener("pointercancel", finishDrag, true);
    handle.addEventListener("lostpointercapture", finishDrag, { once: true });
    try { handle.setPointerCapture?.(event.pointerId); } catch (error) {
      console.warn("Widget drag pointer capture was unavailable:", error);
    }
    event.preventDefault();
  });
  widgets.addEventListener("keydown", async event => {
    const handle = event.target.closest(".layout-drag-handle");
    if (!editing || !handle || !["ArrowUp","ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const widget = handle.closest("[data-layout-widget]");
    const siblings = [...widgets.querySelectorAll(":scope > [data-layout-widget]:not([hidden])")];
    const index = siblings.indexOf(widget), next = siblings[index + (event.key === "ArrowUp" ? -1 : 1)];
    if (!next) return;
    widgets.insertBefore(widget, event.key === "ArrowUp" ? next : next.nextSibling);
    updateMoveButtons();
    await save();
    announce("Page layout saved.");
  });
  const status = document.createElement("p");
  status.className = "layout-status muted small-copy";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  toolbar.append(status);
  pending.delete(page);
  if (typeof MutationObserver !== "undefined") {
    let observers = layoutObservers.get(root);
    if (!observers) { observers = new Map(); layoutObservers.set(root, observers); }
    if (!observers.has(page)) {
      const observer = new MutationObserver(() => {
        const activePage = document.querySelector("#main-content")?.dataset.currentScreen;
        if (activePage !== page || !root.isConnected || root.querySelector(`[data-layout-canvas="${page}"]`)) return;
        queueMicrotask(() => applyPageLayout(root, page).catch(error => console.error("Layout refresh:", error)));
      });
      observer.observe(root, { childList: true, subtree: true });
      observers.set(page, observer);
    }
  }
  return true;
}
