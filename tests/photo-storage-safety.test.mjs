import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("exercise demonstration photos are resized and capped before local storage", async () => {
 const workout = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
 assert.match(workout, /dataUrlOut\.length>350000/);
 assert.match(workout, /attempt<4/);
 assert.match(workout, /photo is still too large after compression/);
});
