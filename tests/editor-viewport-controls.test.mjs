import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("all editor tabs use the shared compact Control Centre for viewport zoom", () => {
  assert.match(main, /controls\.minDistance=\.035/);
  assert.match(main, /function zoomView\(factor\)/);
  assert.match(main, /\$\("#control-zoom-in"\)\?\.addEventListener/);
  assert.match(main, /\$\("#control-zoom-out"\)\?\.addEventListener/);
  assert.match(html, /id="control-centre"/);
  assert.match(html, /id="control-zoom-in"/);
  assert.match(html, /id="control-zoom-out"/);
  assert.match(html, /\.control-centre\{grid-column:1/);
});

test("Control Centre owns the rotate-view toggle and stays compact below the shared viewer", () => {
  assert.match(main, /\$\("#control-rotate-view"\)/);
  assert.match(main, /controls\.enableRotate=eraserRotateView&&!rotateObjectMode/);
  assert.match(html, /id="control-rotate-view"/);
  assert.match(html, /id="control-rotate-object"/);
  assert.match(html, /id="control-undo"/);
  assert.match(html, /id="control-redo"/);
  assert.match(html, /id="control-reset-erased"/);
  assert.match(html, /\.control-centre \.action\{min-height:31px/);
  assert.match(html, /id="control-centre-status"/);
  assert.doesNotMatch(html, /id="viewport-bottom-controls"/);
});

test("legacy viewport and eraser history buttons are removed from their old locations", () => {
  for (const id of ["viewport-zoom-in", "viewport-zoom-out", "parts-zoom-in", "parts-zoom-out", "eraser-undo", "eraser-redo", "eraser-reset", "model-eraser-undo", "model-eraser-redo", "model-eraser-reset"]) {
    assert.doesNotMatch(html, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(main, /\$\("#eraser-undo"\)\?\.addEventListener/);
  assert.doesNotMatch(main, /\$\("#model-eraser-undo"\)\?\.addEventListener/);
});
