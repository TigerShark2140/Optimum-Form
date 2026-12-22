import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("weld targets the assembly containing the selected component", () => {
  assert.match(main, /combinedPartGroups\.find\(item=>item\.parent===root&&item\.userData\.isCombinedPart&&selectedPartMesh&&item\.getObjectById\(selectedPartMesh\.id\)===selectedPartMesh\)/);
});

test("save targets the same selected assembly that was welded", () => {
  assert.match(main, /combinedPartGroups\.find\(g=>g\.parent===root&&g\.userData\.isCombinedPart&&selectedPartMesh&&g\.getObjectById\(selectedPartMesh\.id\)===selectedPartMesh\)/);
});
