import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Kegel timer avoids announcing every second but announces phase changes", async () => {
  const source = await readFile(new URL("../src/modules/kegel.js", import.meta.url), "utf8");
  assert.match(source, /<h3 aria-live="polite" aria-atomic="true">/);
  assert.match(source, /class="kegel-countdown" role="timer" aria-live="off"/);
  assert.doesNotMatch(source, /class="kegel-countdown" aria-live="polite"/);
});
