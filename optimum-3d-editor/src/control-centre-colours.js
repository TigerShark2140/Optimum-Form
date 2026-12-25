// Move all colour controls to the bottom of the actual Control Centre.
const centre = document.querySelector("#control-centre");
if (centre && !centre.querySelector(".control-centre-colours")) {
 const selectors = [
  'select[data-appearance-kind="skinTone"][data-appearance-sex]',
  'input[data-appearance-detail-kind][data-appearance-sex]',
  'input[data-appearance-color]'
 ];
 const controls = [...new Set(selectors.flatMap(selector => [...document.querySelectorAll(selector)]))];
 const section = document.createElement("section");
 section.className = "control-centre-colours";
 section.setAttribute("aria-label", "Colour controls");
 const heading = document.createElement("h3");
 heading.textContent = "COLOURS";
 section.append(heading);
 const groups = new Map();
 for (const control of controls) {
  const widget = control.closest('details[data-widget-id^="appearance-"]');
  if (!widget) continue;
  const host = widget.dataset.appearanceHost || "model";
  const panel = widget.dataset.appearancePanel || control.dataset.appearanceSex || control.dataset.appearanceColor;
  const key = host + ":" + panel;
  let group = groups.get(key);
  if (!group) {
   group = document.createElement("div");
   group.className = "control-centre-colour-group";
   group.dataset.appearanceHost = host;
   group.dataset.appearancePanel = panel;
   const title = document.createElement("p");
   title.className = "note";
   title.textContent = (host === "parts" ? "Parts · " : "") + (panel === "female" ? "Female" : "Male");
   const grid = document.createElement("div");
   grid.className = "control-centre-colour-grid";
   group.append(title, grid);
   section.append(group);
   groups.set(key, group);
  }
  const label = control.previousElementSibling?.matches("label") ? control.previousElementSibling : null;
  const item = document.createElement("div");
  item.className = "control-centre-colour-item";
  if (label) item.append(label);
  item.append(control);
  group.querySelector(".control-centre-colour-grid").append(item);
 }
 if (groups.size) centre.append(section);
 const syncVisibility = () => {
  const partsSelected = document.querySelector("#parts-tab")?.getAttribute("aria-selected") === "true";
  const sex = document.querySelector("#female-tab")?.getAttribute("aria-selected") === "true" ? "female" : "male";
  const partsSex = document.querySelector("#viewer-parts-sex")?.value || "male";
  for (const group of groups.values()) {
   group.hidden = group.dataset.appearanceHost === "parts"
    ? !partsSelected || group.dataset.appearancePanel !== partsSex
    : partsSelected || group.dataset.appearancePanel !== sex;
  }
 };
 syncVisibility();
 document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", syncVisibility));
 document.querySelector("#viewer-parts-sex")?.addEventListener("change", syncVisibility);
 document.querySelector("#parts-target")?.addEventListener("change", syncVisibility);
 const observer = new MutationObserver(syncVisibility);
 document.querySelectorAll(".tab").forEach(tab => observer.observe(tab, {attributes:true, attributeFilter:["aria-selected"]}));
}
