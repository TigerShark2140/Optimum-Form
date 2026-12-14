import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("encrypted backup export gives mobile browsers time to consume the download and does not claim it was saved", async () => {
  const source = await readFile(new URL("../src/modules/backup.js", import.meta.url), "utf8");
  assert.match(source, /setTimeout\(\(\)=>URL\.revokeObjectURL\(url\),60000\)/);
  assert.match(source, /Encrypted backup download requested/);
  assert.match(source, /Files on iPhone\/iPad/);
  assert.doesNotMatch(source, /Encrypted backup created\. Save the file/);
});
