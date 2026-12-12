import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("backup replacement validates first and restores all stores in one atomic transaction", async () => {
  const database = await read("../src/core/database.js");
  const restore = database.slice(database.indexOf("export async function restoreRecords"));
  assert.match(restore, /const normalized = validateRestoreRecords\(recordsByStore\)/);
  assert.match(restore, /const transaction = db\.transaction\(STORES, "readwrite"\)/);
  assert.match(restore, /if \(mode === "replace"\) \{[\s\S]*?store\.clear\(\)/);
  assert.match(restore, /for \(const record of records\) \{ store\.put\(record\); inserted\+\+; \}/);
});

test("replace restore preserves only the current device's private lock records", async () => {
  const database = await read("../src/core/database.js");
  const backup = await read("../src/modules/backup.js");
  const restore = database.slice(database.indexOf("export async function restoreRecords"));
  assert.match(restore, /mode === "replace" \? await Promise\.all\(\[.*?\]\.map\(id => getRecord\("settings", id\)\)\)/);
  assert.match(restore, /if \(storeName === "settings"\) for \(const credential of devicePrivacy\) if \(credential\) store\.put\(credential\)/);
  assert.match(backup, /records\.settings=records\.settings\.filter\(record=>!\[.*?privacy.*?\]\.includes\(record\.id\)\)/);
});

test("merge restore skips existing IDs and does not overwrite local records", async () => {
  const database = await read("../src/core/database.js");
  const restore = database.slice(database.indexOf("export async function restoreRecords"));
  assert.match(restore, /const request = store\.getAllKeys\(\)/);
  assert.match(restore, /if \(existing\.has\(record\.id\)\) \{ skipped\+\+; continue; \}/);
  assert.match(restore, /existing\.add\(record\.id\); store\.put\(record\); inserted\+\+/);
});

test("replace restore requires a clear confirmation after the encrypted backup is verified", async () => {
  const backup = await read("../src/modules/backup.js");
  assert.match(backup, /await decryptAppBackup\(JSON\.parse\(await file\.text\(\)\),passphrase\.value\)/);
  assert.match(backup, /if\(mode==="replace"&&!window\.confirm\(/);
  assert.match(backup, /await restoreRecords\(payload\.records,mode\)/);
});
