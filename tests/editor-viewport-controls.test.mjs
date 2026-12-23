import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("all editor tabs allow close zoom and expose shared viewport zoom controls", () => {
  assert.match(main, /controls\.minDistance=\.035/);
  assert.match(main, /const zoomParts=\(factor\)=>\{if\(activeSection!=="parts"\)return;controls\.minDistance=\.035/);
  assert.match(main, /function zoomView\(factor\)/);
  assert.match(main, /\$\("#viewport-zoom-in"\)\?\.addEventListener/);
  assert.match(main, /\$\("#viewport-zoom-out"\)\?\.addEventListener/);
  assert.match(html, /id="viewport-bottom-controls"/);
});

test("rotate view toggle is fixed in the bottom control strip for every viewing tab", () => {
  assert.match(main, /\$\("#viewport-bottom-controls"\)\?\.append\(eraserRotateToggle\)/);
  assert.doesNotMatch(main, /\$\("#eraser-status"\)\?\.before\(eraserRotateToggle\)/);
  assert.match(html, /\.viewport-bottom-controls\{position:absolute;left:50%;bottom:10px/);
  assert.match(html, /\.view-hint\{position:absolute;left:14px;bottom:66px/);
  assert.match(html, /@media\(max-width:420px\)\{\.viewport-bottom-controls/);
});
