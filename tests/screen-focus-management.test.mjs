import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("screen changes move keyboard focus into the newly rendered main content", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(html, /<main id="main-content" tabindex="-1">/);
  assert.match(app, /main\.focus\(\{preventScroll:true\}\)/);
});
