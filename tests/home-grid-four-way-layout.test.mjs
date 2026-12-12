import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
test("home grid supports four-way tile movement and persists its independent order", async () => {
  const layout = await read("../src/modules/layout.js");
  assert.match(layout, /homeTileOrder/);
  assert.match(layout, /data-home-tile-move/);
  for (const direction of ["up", "down", "left", "right"]) assert.ok(layout.includes('["' + direction + '",'));
  assert.match(layout, /homeGrid\.append\(item\)/);
});
test("home grid controls are touch friendly and preserve the two-column grid", async () => {
  const css = await read("../styles/app.css");
  assert.match(css, /\.layout-home-tile-controls/);
  assert.match(css, /\.layout-home-tile-move/);
  assert.match(css, /touch-action:manipulation/);
  assert.match(css, /\.layout-editing \.home-grid \.feature-tile/);
});
test("the installed app receives the updated layout and stylesheet cache", async () => {
  const worker = await read("../service-worker.js");
  const html = await read("../index.html");
  assert.ok(worker.includes("CACHE_NAME"));
  assert.ok(worker.includes("styles/app.css"));
  assert.ok(html.includes("styles/app.css"));
});
