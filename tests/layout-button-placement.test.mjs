import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("ordinary Start and Begin controls stay in their original widget content", async () => {
  const source = await read("../src/modules/layout.js");
  assert.ok(source.includes(`querySelectorAll("[data-layout-primary-action='true']")`));
  assert.ok(source.includes("actions.append(action)"));
});

test("widgets with Start or Begin controls get a compact Start action", async () => {
  const source = await read("../src/modules/layout.js");
  assert.ok(source.includes(`querySelectorAll("button, a, [role='button']")`));
  assert.ok(source.includes('compactStart.textContent = "Start"'));
  assert.ok(source.includes('compactStart.addEventListener("click", () => originalStart.click())'));
  assert.ok(source.includes('compactStart.hidden = !collapsed.has(entry.id)'));
  assert.ok(source.includes(':scope .progress-area-heading > h3'), "Progress widget titles should use their actual headings");
  assert.ok(source.includes('!control.closest("#progress-photo-form, #progress-camera-panel")'), "Photo camera countdown must not become a widget Start action");
});


test("Edging minimized widget uses Start session, not the earlier Start relaxation control", async () => {
  const layout = await read("../src/modules/layout.js");
  const edging = await read("../src/modules/edging.js");
  assert.ok(layout.includes('node.querySelector("[data-layout-start-action=\'true\']")'), "Explicit widget start actions must take priority");
  assert.ok(edging.includes('id="edging-start" data-layout-start-action="true">Start session</button>'));
});

test("compact Start is styled between the title and collapse control", async () => {
  const css = await read("../styles/app.css");
  assert.ok(css.includes(".layout-widget-header> .layout-widget-start{order:2") || css.includes(".layout-widget-header>.layout-widget-start{order:2"));
  assert.ok(css.includes(".layout-collapse-toggle{order:3"));
  assert.ok(css.includes("background:var(--accent);color:#fff"), "The compact Start control must have a filled blue button face and white label");
  assert.ok(css.includes("min-width:66px") && css.includes("box-shadow:"), "The compact Start control must have a clear button shape and visual separation");
});

test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.ok(worker.includes('const CACHE_NAME = "optimum-form-shell-v253"'));
  assert.ok(worker.includes("styles/app.css?v=112"));
  assert.ok(html.includes("styles/app.css?v=112"));
});


test("Edging content is split into independently arrangeable widgets", async () => {
  const layout = await read("../src/modules/layout.js");
  const edging = await read("../src/modules/edging.js");
  assert.ok(layout.includes('edging: ".edging-centre > [data-layout-id^=\\"edging-\\"]"'));
  for (const id of [
    "edging-ability-challenge", "edging-relaxation", "edging-quick-start",
    "edging-progress", "edging-challenge-history", "edging-session-history",
    "edging-relaxation-history", "edging-training-guide", "edging-audio-settings",
    "edging-privacy", "edging-backup-data"
  ]) assert.ok(edging.includes('data-layout-id="' + id + '"'), "Missing widget: " + id);
  assert.ok(edging.includes('await applyPageLayout(root,"edging")'));
  assert.ok(edging.includes('id="edging-start" data-layout-start-action="true">Start session</button></div>'));
});


test("every Original content page has an independent layout selector", async () => {
  const source = await read("../src/modules/layout.js");
  const mapping = source.slice(source.indexOf("const PAGE_WIDGETS"), source.indexOf("const layoutObservers"));
  for (const page of ["home", "dashboard", "recommendations", "workout", "kegel", "edging", "nutrition", "schedule", "goals", "progress", "settings", "ai-coach", "self-defence", "recovery-readiness"]) {
    const key = page.includes("-") ? '"' + page + '":' : page + ":";
    assert.ok(mapping.includes(key), "Missing page layout selector: " + page);
  }
});

test("layout candidates can come from separate containers and a single meaningful section", async () => {
  const source = await read("../src/modules/layout.js");
  assert.ok(source.includes("matches = matches.filter(node => !matches.some(other => other !== node && other.contains(node)))"));
  assert.ok(source.includes("Selected sections may live in different source containers"));
  assert.ok(source.includes("if (nodes.length < 1)"));
  assert.ok(!source.includes("parentCounts.get(parent) < 2"));
});

test("active workout and Kegel session screens remain fixed", async () => {
  const source = await read("../src/modules/layout.js");
  assert.ok(source.includes('(page === "workout" || page === "kegel") && isSessionScreen(root)'));
});
