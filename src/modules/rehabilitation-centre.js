import { getAllRecords, putRecord } from "../core/database.js";
import { renderMuscleTrainingFinder } from "./muscle-training-finder.js";
import { getRehabRecommendations } from "./anatomy-recommendations.js";

const STORE = "progress";
const KIND_INJURY = "rehabilitation-injury";
const KIND_CHECKIN = "rehabilitation-checkin";
let selectedAnatomy = null;
let selectedAnatomyRegionId = null;
const REGIONS = [
  "Neck", "Upper back", "Lower back", "Chest", "Shoulder", "Upper arm",
  "Elbow", "Forearm", "Wrist / hand", "Abdomen", "Hip", "Gluteal area",
  "Groin", "Thigh", "Knee", "Lower leg", "Ankle / foot", "Multiple areas"
];

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function isValidDateKey(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [year,month,day]=value.split("-").map(Number);
  const date=new Date(year,month-1,day);
  return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day;
}
function makeId(prefix) {
  return prefix + "-" + (globalThis.crypto?.randomUUID?.() || (Date.now().toString(36)+"-"+Math.random().toString(36).slice(2)));
}
export function validateInjuryInput(input) {
  if (!input || typeof input !== "object") throw new Error("Enter the injury details before saving.");
  const title=String(input.title||"").trim();
  const region=String(input.region||"");
  const date=String(input.date||"");
  if(!title)throw new Error("Add a short injury description.");
  if(!REGIONS.includes(region))throw new Error("Choose an injury location from the list.");
  if(!isValidDateKey(date))throw new Error("Choose a valid injury date.");
  return {
    id:makeId("rehab-injury"),kind:KIND_INJURY,title,region,
    injuryType:String(input.injuryType||"Not sure / not diagnosed"),
    date,mechanism:String(input.mechanism||""),
    diagnosis:String(input.diagnosis||""),
    clinician:String(input.clinician||""),
    restrictions:String(input.restrictions||""),
    notes:String(input.notes||""),
    status:"active",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()
  };
}
function statusLabel(status) {
  return ({red:"Early / needs attention",yellow:"Monitoring progress",green:"Milestone recorded"})[status]||"Not set";
}
function statusColor(status) {
  return ({red:"#e35b62",yellow:"#e6b94e",green:"#35b77b"})[status]||"#718096";
}
function formatDate(value) {
  if(!value)return "Date not recorded";
  const date=new Date(value+"T12:00:00");
  return Number.isNaN(date.getTime())?escapeHtml(value):date.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
}
function renderSelectedAnatomy(structure, regionId) {
  if (!structure) return '<p class="eyebrow">SELECTED ANATOMY</p><h3>No structure selected</h3><p class="muted small-copy">Choose a body structure in the model above. This selection can help you describe the area in your personal records.</p>';
  const recommendations = structure.kind === "muscle" ? getRehabRecommendations(regionId) : [];
  const cards = recommendations.map(([name,type,instruction]) =>
    '<article class="anatomy-recommendation-card"><div><strong>'+escapeHtml(name)+'</strong><span>'+escapeHtml(type)+'</span></div><p>'+escapeHtml(instruction)+'</p></article>'
  ).join("");
  return '<p class="eyebrow">SELECTED ANATOMY</p><h3>'+escapeHtml(structure.name||"Selected structure")+'</h3><p class="muted small-copy">Layer: '+escapeHtml(structure.layer||"Anatomy")+' · Type: '+escapeHtml(structure.kind||"Structure")+'</p>'+
    '<p class="small-copy">If this area is a concern, record when it began, what activities affect it, changes in movement or function, and any professional instructions. A selected structure does not diagnose an injury or establish exercise safety.</p>'+
    (cards?'<div class="anatomy-recommendations"><p class="eyebrow">GENTLE MOVEMENT IDEAS</p><h4>Recommended stretches &amp; light exercises</h4><p class="muted small-copy">Suggestions are general movement ideas, not treatment. Stay in a comfortable range and stop if pain, tingling or symptoms increase.</p>'+cards+'</div>':
    '<p class="muted small-copy">Gentle movement recommendations are currently mapped to selected muscles. For bones, joints or other structures, follow qualified clinical guidance rather than applying a muscle stretch.</p>');
}
function injuryCard(injury,checkins,history=false) {
  const logs=checkins.filter(item=>item.injuryId===injury.id).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  const latest=logs[0];
  return `<article class="rehab-injury-card" data-injury-card="${escapeHtml(injury.id)}">
    <div class="rehab-card-heading"><div><p class="eyebrow">${escapeHtml(injury.region)} · ${formatDate(injury.date)}</p><h4>${escapeHtml(injury.title)}</h4></div><span class="rehab-status" style="--rehab-status:${statusColor(latest?.indicator)}">${statusLabel(latest?.indicator)}</span></div>
    <p class="muted small-copy">${escapeHtml(injury.injuryType)}${injury.diagnosis?" · "+escapeHtml(injury.diagnosis):""}</p>
    ${latest?`<p class="rehab-latest">Latest check-in: ${formatDate(latest.date)} · Pain ${latest.pain}/10</p>`:'<p class="muted small-copy">No recovery check-ins recorded yet.</p>'}
    <div class="rehab-card-actions">${history?"":`<button class="button secondary" type="button" data-rehab-checkin="${escapeHtml(injury.id)}">Add check-in</button><button class="text-button" type="button" data-rehab-archive="${escapeHtml(injury.id)}">Archive</button>`}</div>
    <details class="rehab-details"><summary>Injury details and check-in history</summary>
      <dl><dt>How it happened</dt><dd>${escapeHtml(injury.mechanism||"Not recorded")}</dd><dt>Diagnosis</dt><dd>${escapeHtml(injury.diagnosis||"Not provided")}</dd><dt>Clinician / provider</dt><dd>${escapeHtml(injury.clinician||"Not provided")}</dd><dt>Professional restrictions</dt><dd>${escapeHtml(injury.restrictions||"None recorded")}</dd><dt>Notes</dt><dd>${escapeHtml(injury.notes||"None")}</dd></dl>
      ${logs.length?`<ul class="rehab-checkin-list">${logs.map(log=>`<li><span>${formatDate(log.date)} · Pain ${log.pain}/10</span><span class="rehab-status" style="--rehab-status:${statusColor(log.indicator)}">${statusLabel(log.indicator)}</span><small>${escapeHtml(log.mobility||"")}${log.notes?" · "+escapeHtml(log.notes):""}</small></li>`).join("")}</ul>`:'<p class="muted small-copy">No check-ins yet.</p>'}
    </details>
  </article>`;
}
export async function renderRehabilitationCentre(root, options = {}) {
  if(!root)return;
  const records=await getAllRecords(STORE);
  const injuries=records.filter(item=>item?.kind===KIND_INJURY).sort((a,b)=>(b.updatedAt||"").localeCompare(a.updatedAt||""));
  const checkins=records.filter(item=>item?.kind===KIND_CHECKIN);
  const active=injuries.filter(item=>item.status!=="archived");
  const archived=injuries.filter(item=>item.status==="archived");
  const selectedAnatomyMarkup = renderSelectedAnatomy(selectedAnatomy, selectedAnatomyRegionId);
  root.innerHTML=`<section class="rehab-panel">
    <section class="rehab-selected-anatomy" id="rehab-selected-anatomy" aria-live="polite">${selectedAnatomyMarkup}</section>
    <div class="rehab-safety-note" role="note"><strong>Important</strong><p>This is a personal record and progress tracker, not a diagnostic tool or physiotherapy prescription. It does not determine whether an injury is safe to exercise. Follow your clinician's instructions. Seek urgent medical help for severe or rapidly worsening symptoms, major deformity, new numbness or weakness, or loss of bladder or bowel control.</p></div>
    <div class="rehab-summary"><span><strong>${active.length}</strong><small>Active records</small></span><span><strong>${checkins.length}</strong><small>Check-ins</small></span><span><strong>${archived.length}</strong><small>Archived</small></span></div>
    <section class="rehab-section"><div class="rehab-section-heading"><div><p class="eyebrow">YOUR RECORDS</p><h3>My Injuries</h3></div><button class="button primary" type="button" id="rehab-add-injury">＋ Add injury</button></div>
      <div id="rehab-injury-form-wrap" hidden>
        <form id="rehab-injury-form" class="rehab-form">
          <div class="field"><label for="rehab-title">Injury or concern</label><input id="rehab-title" name="title" maxlength="100" required placeholder="e.g. Left shoulder pain"></div>
          <div class="field"><label for="rehab-region">Body area</label><select id="rehab-region" name="region" required><option value="">Choose area</option>${REGIONS.map(region=>`<option>${escapeHtml(region)}</option>`).join("")}</select></div>
          <div class="field"><label for="rehab-type">Injury type</label><select id="rehab-type" name="injuryType"><option>Not sure / not diagnosed</option><option>Muscle strain</option><option>Muscle tear (diagnosed)</option><option>Sprain</option><option>Impact / contusion</option><option>Tendon concern</option><option>Joint / ligament concern</option><option>Other / not sure</option></select></div>
          <div class="field"><label for="rehab-date">Date it happened / began</label><input id="rehab-date" name="date" type="date" required value="${new Date().toISOString().slice(0,10)}"></div>
          <div class="field"><label for="rehab-mechanism">How did it happen? (optional)</label><textarea id="rehab-mechanism" name="mechanism" rows="2" maxlength="500" placeholder="Workplace, sports, fall, accident, gradual onset…"></textarea></div>
          <div class="field"><label for="rehab-diagnosis">Professional diagnosis (if any)</label><input id="rehab-diagnosis" name="diagnosis" maxlength="160" placeholder="Use the wording provided by your clinician"></div>
          <div class="field"><label for="rehab-clinician">Clinician / physiotherapist (optional)</label><input id="rehab-clinician" name="clinician" maxlength="120"></div>
          <div class="field"><label for="rehab-restrictions">Professional restrictions or instructions</label><textarea id="rehab-restrictions" name="restrictions" rows="2" maxlength="600" placeholder="Record only instructions you were given"></textarea></div>
          <div class="field rehab-form-wide"><label for="rehab-notes">Additional notes (optional)</label><textarea id="rehab-notes" name="notes" rows="3" maxlength="1000"></textarea></div>
          <p class="muted small-copy rehab-form-wide">Do not use this form to self-diagnose. If you have not been assessed, leave the diagnosis field blank.</p>
          <p id="rehab-form-status" class="rehab-form-wide muted small-copy" role="status" aria-live="polite"></p>
          <div class="rehab-form-actions rehab-form-wide"><button class="button primary" type="submit">Save injury record</button><button class="button secondary" type="button" id="rehab-cancel-injury">Cancel</button></div>
        </form>
      </div>
      <div class="rehab-record-list">${active.length?active.map(injury=>injuryCard(injury,checkins)).join(""):'<p class="muted">No active injury records. Use Add injury to start a private record.</p>'}</div>
    </section>
    <section class="rehab-section rehab-training-finder-section"><p class="eyebrow">TARGETED TRAINING</p><h3>Muscle Training Finder</h3><p class="muted small-copy">Select a muscle on the same 3D anatomy system used by the Muscle Recovery Map. This section finds exercises from the existing library that target the selected group. It is for general training discovery, not injury treatment.</p><div id="muscle-training-finder-root"><p class="muted">Loading the muscle training finder…</p></div></section>
    <section class="rehab-section"><p class="eyebrow">PERSONAL PROGRESS</p><h3>Recovery check-ins</h3><p class="muted small-copy">Record how you feel and any milestones you have discussed with a qualified professional. The colour is a self-reported tracking marker only, not a medical recovery rating.</p><div id="rehab-checkin-form-wrap" hidden></div></section>
    <section class="rehab-section"><p class="eyebrow">PAST RECORDS</p><h3>Injury History</h3><div class="rehab-record-list">${archived.length?archived.map(injury=>injuryCard(injury,checkins,true)).join(""):'<p class="muted">Archived injuries will appear here.</p>'}</div></section>
    <p class="muted small-copy">Your rehabilitation records are stored locally on this device in the app's existing backup category. Export a backup regularly if you want to preserve them when changing devices or clearing browser data.</p>
  </section>`;
  if (!root.dataset.anatomySelectionBound) {
    root.addEventListener("optimum-anatomy-selection", event => {
      const structure=event.detail?.structure;
      const panel=root.querySelector("#rehab-selected-anatomy");
      if(!structure||!panel)return;
      selectedAnatomy=structure;
      selectedAnatomyRegionId=event.detail?.regionId||null;
      panel.innerHTML=renderSelectedAnatomy(selectedAnatomy,selectedAnatomyRegionId);
    });
    root.dataset.anatomySelectionBound = "true";
  }
  const formWrap=root.querySelector("#rehab-injury-form-wrap");
  root.querySelector("#rehab-add-injury")?.addEventListener("click",()=>{formWrap.hidden=!formWrap.hidden;});
  root.querySelector("#rehab-cancel-injury")?.addEventListener("click",()=>{formWrap.hidden=true;});
  root.querySelector("#rehab-injury-form")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget,status=root.querySelector("#rehab-form-status"),button=form.querySelector('[type="submit"]');
    const values=Object.fromEntries(new FormData(form).entries());
    button.disabled=true;
    try {
      await putRecord(STORE,validateInjuryInput(values));
      await renderRehabilitationCentre(root, options);
    } catch(error) {
      button.disabled=false;
      if(status)status.textContent=error.message||"The injury record could not be saved. Try again.";
    }
  });
  root.querySelectorAll("[data-rehab-archive]").forEach(button=>button.addEventListener("click",async()=>{
    const injury=injuries.find(item=>item.id===button.dataset.rehabArchive);
    if(!injury||!confirm("Archive this injury record? It will remain in Injury History."))return;
    await putRecord(STORE,{...injury,status:"archived",updatedAt:new Date().toISOString()});
    await renderRehabilitationCentre(root, options);
  }));
  root.querySelectorAll("[data-rehab-checkin]").forEach(button=>button.addEventListener("click",()=>{
    const injuryId=button.dataset.rehabCheckin,wrap=root.querySelector("#rehab-checkin-form-wrap");
    wrap.hidden=false;
    wrap.innerHTML=`<form id="rehab-checkin-form" class="rehab-form"><input type="hidden" name="injuryId" value="${escapeHtml(injuryId)}"><div class="field"><label for="rehab-checkin-date">Check-in date</label><input id="rehab-checkin-date" type="date" name="date" required value="${new Date().toISOString().slice(0,10)}"></div><div class="field"><label for="rehab-pain">Pain / discomfort today (0–10)</label><input id="rehab-pain" type="number" name="pain" min="0" max="10" step="1" required value="0"></div><div class="field"><label for="rehab-indicator">Personal tracking colour</label><select id="rehab-indicator" name="indicator"><option value="red">Red · early / needs attention</option><option value="yellow">Yellow · monitoring progress</option><option value="green">Green · milestone recorded</option></select></div><div class="field rehab-form-wide"><label for="rehab-mobility">Mobility / function notes</label><textarea id="rehab-mobility" name="mobility" rows="2" maxlength="400"></textarea></div><div class="field rehab-form-wide"><label for="rehab-checkin-notes">Notes / clinician-approved milestones</label><textarea id="rehab-checkin-notes" name="notes" rows="2" maxlength="500"></textarea></div><p id="rehab-checkin-status" class="rehab-form-wide muted small-copy" role="status"></p><div class="rehab-form-actions rehab-form-wide"><button class="button primary" type="submit">Save check-in</button><button class="button secondary" type="button" id="rehab-cancel-checkin">Cancel</button></div></form>`;
    wrap.querySelector("#rehab-cancel-checkin").addEventListener("click",()=>{wrap.hidden=true;});
    wrap.querySelector("form").addEventListener("submit",async event=>{
      event.preventDefault();
      const form=event.currentTarget,status=wrap.querySelector("#rehab-checkin-status"),button=form.querySelector('[type="submit"]'),data=Object.fromEntries(new FormData(form).entries());
      const pain=Number(data.pain);
      if(!Number.isInteger(pain)||pain<0||pain>10){status.textContent="Enter a pain score from 0 to 10.";return;}
      button.disabled=true;
      try {
        await putRecord(STORE,{id:makeId("rehab-checkin"),kind:KIND_CHECKIN,injuryId:data.injuryId,date:data.date,pain,indicator:["red","yellow","green"].includes(data.indicator)?data.indicator:"red",mobility:String(data.mobility||""),notes:String(data.notes||""),createdAt:new Date().toISOString()});
        await renderRehabilitationCentre(root, options);
      } catch(error) {button.disabled=false;status.textContent=error.message||"The check-in could not be saved. Try again.";}
    });
  }));
  await renderMuscleTrainingFinder(root.querySelector("#muscle-training-finder-root"), options);
}
