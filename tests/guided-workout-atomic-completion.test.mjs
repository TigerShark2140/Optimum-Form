import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("guided routine and linked schedule completions are committed atomically", async () => {
  const source = await readFile(new URL("../src/modules/workout.js", import.meta.url), "utf8");
  assert.match(source, /import \{[^}]*putRecords[^}]*\} from "\.\.\/core\/database\.js"/);
  const start = source.indexOf("async function saveGuidedRoutine()");
  const end = source.indexOf("\nasync function persistGuidedProgress", start);
  const save = source.slice(start, end);
  assert.match(save, /const changes=\[\]/);
  assert.match(save, /Array\.isArray\(record\.completedDates\)/);
  assert.match(save, /changes\.push\(\{storeName:"schedule",record:/);
  assert.match(save, /changes\.push\(\{storeName:"workouts",record:completed\}\)/);
  assert.match(save, /await putRecords\(changes\)/);
  assert.doesNotMatch(save, /await putRecord\("(?:schedule|workouts)"/);
});
