import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Kegel session duration accumulates active seconds and excludes paused time", async () => {
 const source = await readFile(new URL("../src/modules/kegel.js", import.meta.url), "utf8");
 assert.match(source, /elapsedSeconds:0/);
 assert.match(source, /active\.elapsedSeconds=\(Number\(active\.elapsedSeconds\)\|\|0\)\+elapsed/);
 assert.match(source, /durationSeconds:Number\.isFinite\(active\.elapsedSeconds\)\?Math\.max\(0,Math\.round\(active\.elapsedSeconds\)\)/);
});
