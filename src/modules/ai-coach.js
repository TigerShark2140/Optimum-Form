import { getWorkoutExerciseCatalog } from "./workout.js";
import { readCoachPlanFile, saveApprovedCoachPlan } from "./coach-plan-import.js";

const PROTECTED_LABELS = [
  "Photo Library",
  "Personal Training (Kegel and Edging)",
  "Private files",
  "Backups",
  "PINs, passwords and credentials"
];
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const DAY_ORDER = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

export async function renderAiCoach(root) {
  if (!root) return;
  root.innerHTML = `
    <section class="screen-content ai-coach-screen">
      <section class="ai-coach-panel feature-panel">
        <p class="eyebrow">CHATGPT-ASSISTED PLANNING</p>
        <h2>Coach Plan Import</h2>
        <p class="muted">Talk with Aiden in ChatGPT. When your routine is ready, ask for an Optimum Form Coach Plan JSON file and import it here. Optimum Form does not contain a chat window or connect to an AI service.</p>
        <ol class="ai-coach-steps">
          <li>Discuss your goals, availability and training with ChatGPT.</li>
          <li>Ask for your finished weekly routine as an Optimum Form Coach Plan file.</li>
          <li>Choose the file below, review all seven days, then approve the import.</li>
        </ol>
        <div class="ai-connection-status" role="status"><span class="ai-status-dot" aria-hidden="true"></span><span><strong>Manual one-way import</strong><small>No account linking, API key, subscription or network transfer is used.</small></span></div>
      </section>

      <section class="ai-coach-panel settings-group" aria-labelledby="coach-import-title">
        <h3 id="coach-import-title">Import a prepared routine</h3>
        <label class="backup-field" for="coach-plan-file">Choose Coach Plan file (.json)
          <input id="coach-plan-file" type="file" accept=".json,application/json">
        </label>
        <p class="muted small-copy">Files are read locally on this device. The plan must use exercises from the Optimum Form exercise library. Maximum file size: 1 MB.</p>
        <div id="coach-plan-preview" class="coach-plan-preview" aria-live="polite"><p class="muted small-copy">No plan selected yet.</p></div>
        <button class="button primary" id="coach-plan-approve" type="button" disabled>Approve and import plan</button>
        <p id="coach-plan-status" class="muted small-copy" role="status" aria-live="polite">Nothing will be saved until you approve a valid plan.</p>
      </section>

      <section class="ai-coach-panel settings-group" aria-labelledby="ai-protected-title">
        <h3 id="ai-protected-title">Protected information</h3>
        <p class="muted small-copy">This import is one-way. It does not read or send your app records. The following areas are not part of Coach Plan files and remain protected by their existing controls:</p>
        <ul class="ai-protected-list">${PROTECTED_LABELS.map(label => `<li><span>${escapeHtml(label)}</span><strong>Excluded</strong></li>`).join("")}</ul>
      </section>
      <section class="ai-coach-panel settings-group">
        <h3>Your data stays yours</h3>
        <p class="muted small-copy">Imported routines are saved locally as new workout plans and schedule activities. Existing plans, completed workouts and personal records are not overwritten or deleted. You can review and manage the imported routine using the normal Workout Centre and My Schedule features.</p>
      </section>
    </section>`;

  const fileInput=root.querySelector("#coach-plan-file");
  const preview=root.querySelector("#coach-plan-preview");
  const approve=root.querySelector("#coach-plan-approve");
  const status=root.querySelector("#coach-plan-status");
  let pendingPlan=null,selectionRevision=0;
  fileInput.addEventListener("change",async()=>{
    const revision=++selectionRevision;
    pendingPlan=null;approve.disabled=true;preview.innerHTML='<p class="muted small-copy">Checking selected file…</p>';
    const file=fileInput.files?.[0];
    if(!file){preview.innerHTML='<p class="muted small-copy">No plan selected yet.</p>';status.textContent="Nothing has been imported.";return;}
    try{
      const parsedPlan=await readCoachPlanFile(file,getWorkoutExerciseCatalog());
      if(revision!==selectionRevision)return;
      pendingPlan=parsedPlan;
      const rows=pendingPlan.days.map(day=>{
        if(day.type==="rest")return `<li><strong>${day.day} · Complete rest</strong></li>`;
        if(day.type==="active-recovery")return `<li><strong>${day.day} · Active recovery</strong></li>`;
        const exercises=day.exercises.map(item=>{
          const found=getWorkoutExerciseCatalog().find(ex=>ex.id===item.exerciseId);
          return `<li>${escapeHtml(found?.name||item.exerciseId)} · ${item.sets} sets · ${item.mode==="timed"?item.durationSeconds+" sec":" "+item.reps+" reps"} · ${item.restSeconds}s rest</li>`;
        }).join("");
        return `<li><strong>${escapeHtml(day.day)} · ${escapeHtml(day.title)} (${day.minutes} min)</strong><ul>${exercises}</ul></li>`;
      }).join("");
      preview.innerHTML=`<h4>${escapeHtml(pendingPlan.name)}</h4><p class="muted small-copy">${escapeHtml(pendingPlan.goal)} · Week starting ${escapeHtml(pendingPlan.weekStart)}</p><ol class="coach-plan-days">${rows}</ol><p class="muted small-copy">Seven days validated. ${pendingPlan.days.filter(day=>day.type==="training").length} training days · ${pendingPlan.days.filter(day=>day.type==="active-recovery").length} active-recovery days · ${pendingPlan.days.filter(day=>day.type==="rest").length} rest days.</p>`;
      approve.disabled=false;status.textContent="Plan validated. Review the full week before approving.";
    }catch(error){
      if(revision!==selectionRevision)return;
      preview.innerHTML=`<p class="error-text">${escapeHtml(error.message||"This plan file could not be read.")}</p>`;
      status.textContent="No information was imported. Choose a corrected Coach Plan file.";
    }
  });
  approve.addEventListener("click",async()=>{
    if(!pendingPlan)return;
    approve.disabled=true;
    try{
      const result=await saveApprovedCoachPlan(pendingPlan);
      pendingPlan=null;selectionRevision++;fileInput.value="";
      preview.innerHTML='<p class="muted small-copy">Your approved routine has been saved. Open Workout Centre and My Schedule to review it.</p>';
      status.textContent=`Imported successfully. ${result.createdCount} new plan and schedule records saved for the week starting ${result.weekStart}. Existing records were preserved.`;
    }catch(error){
      status.textContent=error.message||"The plan could not be fully imported. Check Workout Centre and My Schedule before trying again.";
      approve.disabled=false;
    }
  });
}
