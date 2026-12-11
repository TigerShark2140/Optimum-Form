import { getRecord, putRecord } from "../core/database.js";
import { createAiPrivacyController, AI_DATA_SCOPES, AI_PROTECTED_AREAS } from "./ai-privacy.js";

const privacyController = createAiPrivacyController();

const SCOPE_LABELS = Object.freeze({
  profile: ["Personal profile", "Age range, measurements and selected fitness goals."],
  workouts: ["Workout history", "Completed sessions, exercises, sets and training performance."],
  schedule: ["Schedule", "Availability, planned workouts and recovery days."],
  nutrition: ["Nutrition", "Logged meals and nutrient totals you choose to track."],
  "progress-summary": ["Progress summaries", "Non-sensitive progress trends and summaries only — never progress photos."]
});

const PROTECTED_LABELS = Object.freeze([
  ["photo-library", "Photo Library"],
  ["private-training", "Personal Training (Kegel and Edging)"],
  ["private-files", "Private files"],
  ["backups", "Backups"],
  ["credentials", "PINs, passwords and credentials"]
]);

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

export async function renderAiCoach(root) {
  if (!root) return;
  let savedScopes = [];
  try {
    const saved = await getRecord("settings", "ai-consent");
    savedScopes = Array.isArray(saved?.value?.scopes)
      ? saved.value.scopes.filter(scope => AI_DATA_SCOPES.includes(scope))
      : [];
    privacyController.setConsent(savedScopes);
  } catch (error) {
    console.warn("AI sharing preferences could not be loaded:", error);
  }

  root.innerHTML = `
    <section class="screen-content ai-coach-screen">
      <section class="ai-coach-panel feature-panel">
        <p class="eyebrow">OPTIONAL COACHING</p>
        <h2>AI Personal Coach</h2>
        <p class="muted">A future coaching companion for training plans, recovery, nutrition and progress. Optimum Form's normal features continue to work without AI.</p>
        <div class="ai-connection-status" role="status"><span class="ai-status-dot" aria-hidden="true"></span><span><strong>Not connected</strong><small>No AI provider is configured. Nothing is being sent.</small></span></div>
      </section>

      <section class="ai-coach-panel settings-group" aria-labelledby="ai-sharing-title">
        <h3 id="ai-sharing-title">Choose what AI may use</h3>
        <p class="muted small-copy">Everything is off by default. These choices are saved on this device for a future connection. They do not send information or connect an AI service in this phase.</p>
        <div class="ai-consent-list">
          ${AI_DATA_SCOPES.map(scope => {
            const [label, description] = SCOPE_LABELS[scope];
            return `<label class="ai-consent-option"><input type="checkbox" data-ai-scope="${escapeHtml(scope)}" ${savedScopes.includes(scope) ? "checked" : ""}><span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(description)}</small></span></label>`;
          }).join("")}
        </div>
        <p class="muted small-copy" id="ai-consent-status" role="status" aria-live="polite">No information is shared until a supported connection is configured and you choose to use it.</p>
        <button class="button secondary" type="button" data-ai-clear-consent>Clear all sharing choices</button>
      </section>

      <section class="ai-coach-panel settings-group" aria-labelledby="ai-protected-title">
        <h3 id="ai-protected-title">Always protected</h3>
        <p class="muted small-copy">These areas are excluded from ordinary AI sharing. Their existing PIN or password protections remain separate and cannot be bypassed by AI.</p>
        <ul class="ai-protected-list">${PROTECTED_LABELS.map(([key, label]) => `<li><span>${escapeHtml(label)}</span><strong>Locked</strong></li>`).join("")}</ul>
      </section>

      <section class="ai-coach-panel settings-group ai-chat-placeholder" aria-labelledby="ai-chat-title">
        <h3 id="ai-chat-title">Coach chat</h3>
        <div class="ai-chat-empty">
          <span class="ai-chat-mark" aria-hidden="true">✦</span>
          <strong>Your Coach will be here</strong>
          <p class="muted">The in-app chat and optional ChatGPT connection are the next build phase. We will only enable them after a secure, supported connection is ready.</p>
          <small>No messages have been sent. No account or connection is required to use Optimum Form.</small>
        </div>
        <label class="ai-chat-disabled-label" for="ai-chat-message">Message your Coach</label>
        <textarea id="ai-chat-message" rows="3" placeholder="Chat will be available after connection setup…" disabled></textarea>
        <button class="button primary" type="button" disabled>Chat unavailable until connected</button>
      </section>
    </section>`;

  const status = root.querySelector("#ai-consent-status");
  const checkboxes = [...root.querySelectorAll("[data-ai-scope]")];
  const saveScopes = async scopes => {
    const validScopes = scopes.filter(scope => AI_DATA_SCOPES.includes(scope));
    try {
      await putRecord("settings", {
        id: "ai-consent",
        value: { scopes: validScopes },
        updatedAt: new Date().toISOString()
      });
      privacyController.setConsent(validScopes);
      if (status) status.textContent = validScopes.length
        ? "Your choices are saved on this device. No information is being sent."
        : "All sharing choices are off. No information is being sent.";
      return true;
    } catch (error) {
      if (status) status.textContent = "Your choices could not be saved. Nothing has been shared; please try again.";
      console.error("AI sharing preferences:", error);
      return false;
    }
  };

  checkboxes.forEach(input => input.addEventListener("change", async () => {
    const previous = savedScopes;
    const next = checkboxes.filter(item => item.checked).map(item => item.dataset.aiScope);
    if (await saveScopes(next)) savedScopes = next;
    else {
      input.checked = previous.includes(input.dataset.aiScope);
    }
  }));

  root.querySelector("[data-ai-clear-consent]")?.addEventListener("click", async () => {
    checkboxes.forEach(input => { input.checked = false; });
    if (await saveScopes([])) savedScopes = [];
    else checkboxes.forEach(input => { input.checked = savedScopes.includes(input.dataset.aiScope); });
  });
}
