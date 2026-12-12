import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("ordinary Start and Begin buttons stay in their own section cards", async () => {
  const source = await read("../src/modules/layout.js");
  assert.match(source, /querySelectorAll\("\[data-layout-primary-action='true'\]"\)/);
  assert.doesNotMatch(source, /querySelectorAll\("button, a, \[role='button'\]"\)/);
  assert.doesNotMatch(source, /\bif\s*\([^)]*\bstart\|begin\b/);
});

test("widget headers wrap without covering the title or Minimize control", async () => {
  const css = await read("../styles/app.css");
  assert.match(css, /\.layout-widget-header\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.layout-widget-primary-actions\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.layout-collapse-toggle\{[^}]*flex:0 0 38px/);
});

test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.match(worker, /const CACHE_NAME = "[^"]+-v(?:167|53)"/);
  assert.match(worker, new RegExp("styles/app\\.css\\?v=103"));
  assert.match(html, new RegExp("styles/app\\.css\\?v=103"));
});
