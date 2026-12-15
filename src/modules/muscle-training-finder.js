import { EXERCISES, EXPANDED_PROGRAM_EXERCISES } from "./workout.js";
import { MUSCLE_REGIONS, getExerciseMuscleRegions } from "./muscle-recovery.js";
import { mountSharedAnatomyViewer } from "./shared-anatomy-viewer.js";

function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
const CATEGORIES=["Calisthenics","Gym Equipment","Mobility & Recovery"];
export async function renderMuscleTrainingFinder(root, options = {}) {
  if(!root)return;
  const exercises=[...EXERCISES,...EXPANDED_PROGRAM_EXERCISES];
  let selectedRegion=null,selectedStructure=null,category="All",viewerApi=null;
  root.innerHTML =
    '<div class="muscle-training-finder">' +
    '<div class="muscle-model-controls"><button type="button" class="button primary" id="muscle-model-load">Load 3D anatomy</button><button type="button" class="button secondary" id="training-model-reset">Reset view</button></div>' +
    '<p id="muscle-model-status" class="muted small-copy" role="status" aria-live="polite">Load the same anatomical model used throughout this app. Its first download needs internet; it is cached locally for offline use.</p>' +
    '<div class="muscle-model-stage" id="muscle-model-viewer"><div class="muscle-model-placeholder"><strong>Select a muscle group</strong><span>Load the model, rotate it and tap a muscle to find matching exercises.</span></div></div>' +
    '<section class="muscle-training-results" aria-live="polite"><div class="muscle-training-heading"><div><p class="eyebrow">RECOMMENDED FOR SELECTED MUSCLE</p><h4 id="training-selected-label">No muscle selected</h4></div><span id="training-exercise-count" class="muted small-copy"></span></div>' +
    '<div class="muscle-training-filters" role="group" aria-label="Exercise category"><button type="button" class="selected" data-training-category="All" aria-pressed="true">All</button>' +
    CATEGORIES.map(value=>'<button type="button" data-training-category="'+escapeHtml(value)+'" aria-pressed="false">'+escapeHtml(value)+'</button>').join("") +
    '</div><div id="training-exercise-list" class="muscle-training-exercise-list"><p class="muted small-copy">Select a muscle on the 3D model first. Matching exercises will appear here after you choose a target.</p></div></section>' +
    '<p class="muted small-copy">Exercise matches use the existing exercise library muscle-target metadata. A listed exercise may involve additional muscles. Choose movements appropriate to your experience and equipment; this finder does not assess injuries or prescribe rehabilitation.</p></div>';
  const list=root.querySelector("#training-exercise-list");
  const label=root.querySelector("#training-selected-label");
  const count=root.querySelector("#training-exercise-count");
  const renderResults=()=>{
    const region=MUSCLE_REGIONS.find(item=>item.id===selectedRegion);
    if(!region){
      label.textContent=selectedStructure?.name||"No muscle selected";
      count.textContent=selectedStructure?.kind?String(selectedStructure.kind).replace(/-/g," "):"";
      list.innerHTML=selectedStructure
        ? '<p class="muted small-copy"><strong>Layer:</strong> '+escapeHtml(selectedStructure.layer||"Anatomy")+'</p><p class="muted small-copy"><strong>Type:</strong> '+escapeHtml(selectedStructure.kind||"Structure")+'</p><p class="muted small-copy"><strong>Region:</strong> '+escapeHtml(selectedStructure.region||"Not specified in source data")+'</p><p class="muted small-copy">This structure is selectable in the shared anatomy atlas. Exercise matching is currently available for mapped muscle groups.</p>'
        : '<p class="muted small-copy">Select an individual muscle on the 3D model to find matching exercises.</p>';
      return;
    }
    label.textContent=selectedStructure?.name ? selectedStructure.name+" · "+region.label : region.label;
    const matches=exercises.filter(exercise=>getExerciseMuscleRegions(exercise).includes(selectedRegion));
    const visible=category==="All"?matches:matches.filter(item=>item.category===category);
    count.textContent=visible.length+" exercises";
    list.innerHTML='<p class="muted small-copy">These are the closest matches in your exercise library for the selected muscle group. They may also train supporting muscles.</p>'+(visible.length?visible.map(exercise=>
      '<article class="muscle-training-exercise-card"><div class="muscle-training-exercise-heading"><h5>'+escapeHtml(exercise.name)+'</h5><span>'+escapeHtml(exercise.category||"Training")+'</span></div>' +
      '<p class="muted small-copy">Targets: '+escapeHtml(exercise.muscles||region.label)+'</p><details><summary>Technique, safety &amp; alternatives</summary>' +
      '<p><strong>Technique:</strong> '+escapeHtml(exercise.technique||"Follow a controlled technique.")+'</p>' +
      (exercise.breathing?'<p><strong>Breathing:</strong> '+escapeHtml(exercise.breathing)+'</p>':"") +
      (exercise.safety?'<p><strong>Safety:</strong> '+escapeHtml(exercise.safety)+'</p>':"") +
      (exercise.easier?'<p><strong>Easier option:</strong> '+escapeHtml(exercise.easier)+'</p>':"") +
      (exercise.harder?'<p><strong>Progression:</strong> '+escapeHtml(exercise.harder)+'</p>':"") +
      '</details></article>').join("") :
      '<p class="muted small-copy">No exercises in this category are currently tagged for this muscle group. Try All or another muscle group.</p>');
  };
  const selectRegion=(name,id,structure)=>{selectedStructure=structure||null;selectedRegion=id||null;renderResults();};
  root.addEventListener("optimum-anatomy-selection", event => { const detail=event.detail||{}; if(detail.structure) selectRegion(detail.structure.name, detail.regionId, detail.structure); });
  root.querySelectorAll("[data-training-category]").forEach(button=>button.addEventListener("click",()=>{
    category=button.dataset.trainingCategory;
    root.querySelectorAll("[data-training-category]").forEach(item=>{const active=item===button;item.classList.toggle("selected",active);item.setAttribute("aria-pressed",String(active));});
    renderResults();
  }));
  root.querySelector("#training-model-reset").addEventListener("click",()=>root.dispatchEvent(new Event("optimum-muscle-view-reset")));
  if (!options.sharedViewer) await mountSharedAnatomyViewer(root,selectRegion,api=>{viewerApi=api;});
  else root.classList.add("shared-anatomy-consumer");
  renderResults();
}
