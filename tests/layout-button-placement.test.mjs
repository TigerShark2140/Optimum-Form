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
});

test("compact Start is styled between the title and collapse control", async () => {
  const css = await read("../styles/app.css");
  assert.ok(css.includes(".layout-widget-header> .layout-widget-start{order:2") || css.includes(".layout-widget-header>.layout-widget-start{order:2"));
  assert.ok(css.includes(".layout-collapse-toggle{order:3"));
});

test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.ok(worker.includes('const CACHE_NAME = "optimum-form-shell-v168"'));
  assert.ok(worker.includes("styles/app.css?v=104"));
  assert.ok(html.includes("styles/app.css?v=104"));
});
