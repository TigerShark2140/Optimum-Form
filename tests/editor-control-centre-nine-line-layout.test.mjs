import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

function rowIds(row) {
  const start = html.indexOf(`data-control-row="${row}"`);
  assert.notEqual(start, -1, `Control Centre row ${row} exists`);
  const closingTag = ["5", "8", "9"].includes(String(row)) ? "</label>" : "</div>";
  const sectionEnd = html.indexOf(closingTag, start);
  const block = html.slice(start, sectionEnd + closingTag.length);
  return [...block.matchAll(/id="(control-[^"]+)"/g)].map(match => match[1]).filter(id => !/-label$|-value$/.test(id));
}

test("shared Editor Control Centre follows the requested nine-row order", () => {
  const expected = {
    1: ["control-undo", "control-redo", "control-zoom-in", "control-zoom-out"],
    2: ["control-select-move", "control-rotate-object", "control-rotate-view"],
    3: ["control-remove-item", "control-reset-erased", "control-delete-triangle", "control-eraser-toggle"],
    4: ["control-paint-colour", "control-reset-paint", "control-paint-triangle", "control-paint-toggle"],
    5: ["control-centre-brush"],
    6: ["control-weld-mesh", "control-extract-surface"],
    7: ["control-save-changes", "control-save-new"],
    8: ["control-save-category"],
    9: ["control-save-name"]
  };
  for (const [row, ids] of Object.entries(expected)) {
    assert.deepEqual(rowIds(row), ids, `row ${row} has the expected controls in order`);
  }
  assert.equal((html.match(/id="control-centre"/g) || []).length, 1, "one shared Control Centre serves all Editor tabs");
});

test("all existing Control Centre control IDs remain available for their handlers", () => {
  const ids = [
    "control-undo", "control-redo", "control-zoom-in", "control-zoom-out",
    "control-select-move", "control-rotate-object", "control-rotate-view",
    "control-remove-item", "control-reset-erased", "control-delete-triangle", "control-eraser-toggle",
    "control-paint-colour", "control-reset-paint", "control-paint-triangle",
    "control-paint-toggle", "control-centre-brush", "control-weld-mesh",
    "control-extract-surface", "control-save-changes", "control-save-new",
    "control-save-category", "control-save-name"
  ];
  for (const id of ids) assert.equal((html.match(new RegExp(`id="${id}"`, "g")) || []).length, 1, `${id} appears once`);
});
