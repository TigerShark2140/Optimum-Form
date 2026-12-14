import { getRecord, putRecord } from "../core/database.js";

const RECORD_ID = "recovery-readiness";
const FACTOR_POINTS = Object.freeze({
  fatigue: [20, 16, 11, 5, 0],
  soreness: [15, 12, 8, 4, 0],
  stress: [15, 12, 8, 4, 0],
  energy: [0, 5, 10, 15, 20]
});

export function calculateReadinessScore(input = {}) {
  const sleepHours = Number(input.sleepHours);
  const values = ["fatigue", "soreness", "stress", "energy"].map(key => Number(input[key]));
  if (!Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 16) return null;
  if (values.some(value => !Number.isInteger(value) || value < 1 || value > 5)) return null;

  const sleep = sleepHours >= 8 ? 30 : sleepHours >= 7 ? 25 : sleepHours >= 6 ? 18 : sleepHours >= 5 ? 10 : 4;
  const fatigue = FACTOR_POINTS.fatigue[values[0] - 1];
  const soreness = FACTOR_POINTS.soreness[values[1] - 1];
  const stress = FACTOR_POINTS.stress[values[2] - 1];
  const energy = FACTOR_POINTS.energy[values[3] - 1];
  return { score: sleep + fatigue + soreness + stress + energy, factors: { sleep, fatigue, soreness, stress, energy } };
}

export function getReadinessGuidance(score) {
  if (!Number.isFinite(score) || score < 0 || score > 100) return null;
  if (score >= 80) return {
    level: "ready",
    label: "Ready for your planned training",
    message: "Your check-in suggests a good readiness day. A normal planned session may be reasonable, provided your warm-up and how you feel agree.",
    suggestion: "Follow your plan, start progressively, and adjust if your body tells you otherwise."
  };
  if (score >= 60) return {
    level: "moderate",
    label: "A moderate training day",
    message: "Your check-in suggests some recovery factors deserve attention. You may still train, but consider keeping a little in reserve.",
    suggestion: "Prioritize technique and consider slightly reducing sets or effort instead of chasing personal bests."
  };
  if (score >= 40) return {
    level: "ease",
    label: "Consider easing back",
    message: "Several check-in factors suggest that a demanding session may not be the best fit today.",
    suggestion: "Consider a shorter, lighter technique session or comfortable mobility work. Avoid maximal efforts."
  };
  return {
    level: "recovery",
    label: "Prioritize recovery today",
    message: "Your check-in suggests that rest or very gentle activity may be the more sensible choice today.",
    suggestion: "Consider a rest day, easy walking or comfortable mobility. Do not push through feeling unwell or pain."
  };
}

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const localDateKey = (date = new Date()) => {
  const year = date.getFullYear(), month = String(date.getMonth() + 1).padStart(2, "0"), day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
};
const formatDate = key => {
  const parts = String(key).split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
};
const selected = (value, option) => Number(value) === option ? " selected" : "";
const ratingOptions = (value, labels) => labels.map((label, index) => '<option value="' + (index + 1) + '"' + selected(value, index + 1) + '>' + (index + 1) + " — " + label + "</option>").join("");

function resultMarkup(entry) {
  if (!entry) return '<p class="muted">Complete the optional check-in to see your readiness guidance.</p>';
  const guidance = getReadinessGuidance(entry.score);
  const factors = entry.factors || calculateReadinessScore(entry) ?.factors || {};
  const rows = [
    ["Sleep", factors.sleep, "30"],
    ["Fatigue", factors.fatigue, "20"],
    ["Muscle soreness", factors.soreness, "15"],
    ["Stress", factors.stress, "15"],
    ["Energy", factors.energy, "20"]
  ].map(row => '<div class="readiness-factor"><span>' + row[0] + '</span><strong>' + (row[1] ?? 0) + " / " + row[2] + "</strong></div>").join("");
  return '<div class="readiness-result readiness-' + guidance.level + '">' +
    '<div class="readiness-score"><strong>' + entry.score + '</strong><span>/ 100</span></div>' +
    '<div><p class="eyebrow">TODAY\\'S CHECK-IN</p><h4>' + esc(guidance.label) + '</h4><p class="muted">' + esc(guidance.message) + '</p></div></div>' +
    '<p>' + esc(guidance.suggestion) + '</p>' +
    '<details class="readiness-breakdown"><summary>How this score was calculated</summary><div class="readiness-factors">' + rows + '</div>' +
    '<p class="muted small-copy">Sleep contributes up to 30 points, fatigue 20, soreness 15, stress 15 and energy 20. Higher sleep and energy, and lower fatigue, soreness and stress, contribute more points.</p></details>';
}

function historyMarkup(entries) {
  if (!entries.length) return '<p class="muted">Your saved check-ins will appear here. They stay on this device.</p>';
  return '<div class="readiness-history-list">' + entries.slice(0, 7).map(entry => {
    const guidance = getReadinessGuidance(entry.score);
    return '<article class="readiness-history-item"><div><strong>' + esc(formatDate(entry.date)) + '</strong><small>' + esc(guidance?.label || "Saved check-in") + '</small></div><span class="pill">' + entry.score + " / 100</span></article>";
  }).join("") + "</div>";
}

export async function renderRecoveryReadiness(root) {
  if (!root) return;
  const stored = await getRecord("settings", RECORD_ID);
  let entries = Array.isArray(stored?.value?.entries) ? stored.value.entries.filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(item.score)) : [];
  const today = localDateKey();
  const todayEntry = entries.find(item => item.date === today);
  const value = key => todayEntry?.[key] ?? "";
  root.innerHTML = '<div class="recovery-readiness-screen">' +
    '<section class="recovery-readiness-intro feature-panel"><p class="eyebrow">DAILY SELF-CHECK</p><h3>Recovery &amp; Readiness Centre</h3>' +
    '<p class="muted">A quick, optional check-in to help you decide how to approach today\\'s training. Your answers and history are saved locally on this device.</p>' +
    '<p class="small-copy muted">This is a simple coaching guide, not a medical assessment. It never changes your workout automatically.</p></section>' +
    '<section class="recovery-checkin feature-panel"><h3>How are you feeling today?</h3>' +
    '<form id="readiness-checkin-form" class="readiness-form">' +
    '<label class="field"><span>Hours of sleep</span><input name="sleepHours" type="number" min="0" max="16" step="0.25" inputmode="decimal" placeholder="e.g. 7.5" value="' + esc(value("sleepHours")) + '" required><small class="muted">Enter the total you slept last night.</small></label>' +
    '<label class="field"><span>Fatigue</span><select name="fatigue" required><option value="">Choose a rating</option>' + ratingOptions(value("fatigue"), ["Very fresh", "Slightly tired", "Moderate", "Very tired", "Extremely fatigued"]) + '</select></label>' +
    '<label class="field"><span>Muscle soreness</span><select name="soreness" required><option value="">Choose a rating</option>' + ratingOptions(value("soreness"), ["None", "Mild", "Moderate", "High", "Very high"]) + '</select></label>' +
    '<label class="field"><span>Stress</span><select name="stress" required><option value="">Choose a rating</option>' + ratingOptions(value("stress"), ["Very low", "Low", "Moderate", "High", "Very high"]) + '</select></label>' +
    '<label class="field"><span>Energy</span><select name="energy" required><option value="">Choose a rating</option>' + ratingOptions(value("energy"), ["Very low", "Low", "Moderate", "High", "Very high"]) + '</select></label>' +
    '<button class="button primary" type="submit">Save today\\'s check-in</button><p id="readiness-save-status" class="muted small-copy" role="status" aria-live="polite"></p></form></section>' +
    '<section class="recovery-result feature-panel" aria-live="polite"><h3>Today\\'s readiness guidance</h3><div id="readiness-result-content">' + resultMarkup(todayEntry) + '</div></section>' +
    '<section class="recovery-history feature-panel"><h3>Recent check-ins</h3><div id="readiness-history-content">' + historyMarkup(entries) + '</div>' +
    '<button class="text-button" type="button" id="readiness-delete-history">Delete check-in history</button></section>' +
    '<section class="recovery-readiness-privacy feature-panel"><h3>Your privacy</h3><p class="muted">Your check-ins remain in Optimum Form\\'s on-device storage. They are not uploaded, shared or used for tracking.</p></section></div>';

  const form = root.querySelector("#readiness-checkin-form");
  const status = root.querySelector("#readiness-save-status");
  const result = root.querySelector("#readiness-result-content");
  const history = root.querySelector("#readiness-history-content");
  form?.addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(form);
    const checkin = {
      sleepHours: Number(data.get("sleepHours")),
      fatigue: Number(data.get("fatigue")),
      soreness: Number(data.get("soreness")),
      stress: Number(data.get("stress")),
      energy: Number(data.get("energy"))
    };
    const scored = calculateReadinessScore(checkin);
    if (!scored) {
      if (status) status.textContent = "Please complete each rating and enter sleep between 0 and 16 hours.";
      return;
    }
    const entry = { id: today, date: today, completedAt: new Date().toISOString(), ...checkin, score: scored.score, factors: scored.factors };
    const nextEntries = [entry, ...entries.filter(item => item.date !== today)].sort((a, b) => b.date.localeCompare(a.date));
    try {
      await putRecord("settings", { id: RECORD_ID, value: { entries: nextEntries, updatedAt: entry.completedAt } });
      entries = nextEntries;
      if (result) result.innerHTML = resultMarkup(entry);
      if (history) history.innerHTML = historyMarkup(entries);
      if (status) status.textContent = "Today's check-in is saved on this device.";
    } catch (error) {
      if (status) status.textContent = "The check-in could not be saved. Check available device storage and try again.";
      console.error("Recovery readiness save:", error);
    }
  });

  root.querySelector("#readiness-delete-history")?.addEventListener("click", async () => {
    if (!entries.length) {
      if (status) status.textContent = "There is no saved check-in history to delete.";
      return;
    }
    if (!confirm("Permanently delete all Recovery & Readiness check-ins saved on this device?")) return;
    try {
      await putRecord("settings", { id: RECORD_ID, value: { entries: [], updatedAt: new Date().toISOString() } });
      entries = [];
      if (result) result.innerHTML = resultMarkup(null);
      if (history) history.innerHTML = historyMarkup(entries);
      form?.reset();
      if (status) status.textContent = "Your check-in history has been deleted from this device.";
    } catch (error) {
      if (status) status.textContent = "Your history could not be deleted. Please try again.";
      console.error("Recovery readiness delete:", error);
    }
  });
}
