import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("ordinary Start and Begin buttons are not moved into the widget header", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\\("\\[data-layout-primary-action='true'\\]"\\)/);
  assert.doesNotMatch(source, /for \\(const action of \\[\\.\\.\\.node\\.querySelectorAll\\("button, a/);
});

test("minimized widgets expose a compact Start control only while collapsed", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\("button, a, \[role='button'\]"\)/);
  assert.match(source, /compactStart\.textContent = "Start"/);
  assert.match(source, /compactStart\.addEventListener\("click", \(\) => originalStart\.click\(\)\)/);
  assert.match(source, /compactStart\.hidden = !collapsed\.has\(entry\.id\)/);
});

test("widget headers keep title, compact Start, and Minimize in one responsive row", async () => {
  const css = await read("../styles/app.css");
  assert.match(css, /\.layout-widget-header\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.layout-widget-header>\.layout-widget-start\{order:2/);
  assert.match(css, /\.layout-collapse-toggle\{order:3/);
});

test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.match(worker, /const CACHE_NAME = "optimum-form-shell-v168"/);
  assert.match(worker, new RegExp("styles/app\\.css\\?v=104"));
  assert.match(html, new RegExp("styles/app\\.css\\?v=104"));
});test("ordinary Start and Begin buttons remain in their own section cards", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\("\[data-layout-primary-action='true'\]"\)/);
  assert.match(source, /actions\.append\(action\)/);
  assert.doesNotMatch(source, /for\s*\(const action of \[\.\.\.node\.querySelectorAll\("button, a/);
});

test("ordinary Start and Begin buttons are not moved into the widget header", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\\("\\[data-layout-primary-action='true'\\]"\\)/);
  assert.doesNotMatch(source, /for \\(const action of \\[\\.\\.\\.node\\.querySelectorAll\\("button, a/);
});

test("minimized widgets expose a compact Start control only while collapsed", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\("button, a, \[role='button'\]"\)/);
  assert.match(source, /compactStart\.textContent = "Start"/);
  assert.match(source, /compactStart\.addEventListener\("click", \(\) => originalStart\.click\(\)\)/);
  assert.match(source, /compactStart\.hidden = !collapsed\.has\(entry\.id\)/);
});

test("widget headers keep title, compact Start, and Minimize in one responsive row", async () => {
  const css = await read("../styles/app.css");
  assert.match(css, /\.layout-widget-header\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.layout-widget-header>\.layout-widget-start\{order:2/);
  assert.match(css, /\.layout-collapse-toggle\{order:3/);
});

test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.match(worker, /const CACHE_NAME = "optimum-form-shell-v168"/);
  assert.match(worker, new RegExp("styles/app\\.css\\?v=104"));
  assert.match(html, new RegExp("styles/app\\.css\\?v=104"));
});
