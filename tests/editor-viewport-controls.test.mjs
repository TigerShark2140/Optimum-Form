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

test("Control Centre exposes working item-move and eraser toggles", () => {
  assert.match(html, /id="control-select-move"/);
  assert.match(html, /id="control-eraser-toggle"/);
  assert.match(main, /function setControlCentreTool\(tool\)/);
  assert.match(main, /partsToolSelect\.value=tool/);
  assert.match(main, /\$\("#model-eraser-activate"\)\?\.click\(\)/);
  assert.match(main, /eraserRotateView=false;controls\.enableRotate=false/);
});

test("viewer part selector is above the 3D window and offers model appearance categories", () => {
  const selectorIndex = html.indexOf('id="viewer-part-selector"');
  const viewerIndex = html.indexOf('class="viewport"');
  assert.ok(selectorIndex >= 0 && selectorIndex < viewerIndex);
  for (const id of ["viewer-part-eyes", "viewer-part-hair", "viewer-part-genitalia", "viewer-part-clothing", "viewer-part-skin-tone"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(main, /function refreshViewerPartSelectors\(/);
  assert.match(main, /optimum-appearance-change/);
});

test("colour controls sit at the top of the Control Centre as compact non-scrolling swatches", () => {
  const headingIndex = html.indexOf("<h3>CONTROL CENTRE</h3>");
  const coloursIndex = html.indexOf('id="control-centre-colours"');
  const viewControlsIndex = html.indexOf('aria-label="View controls"');
  assert.ok(headingIndex >= 0 && coloursIndex > headingIndex && coloursIndex < viewControlsIndex,
    "colour controls must appear immediately below the Control Centre heading and before its action rows");
  assert.match(html, /\.control-centre-colour-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:4px;max-height:none;overflow:visible\}/);
  assert.match(html, /\.control-centre-colour-item input\[type=color\]\{width:29px;height:23px;min-height:23px/);
  assert.match(html, /\.control-centre-colour-item\{display:grid;grid-template-columns:minmax\(0,1fr\) 32px/);
  assert.match(html, /\.control-centre-colour-item input\[type=color\]\{width:26px;height:22px;min-height:22px/);
});


test("landscape phones keep the viewer left and move every widget into a scrolling right column", () => {
  assert.match(html, /@media \(orientation:landscape\) and \(max-height:600px\)/);
  assert.match(html, /id="landscape-widget-stack"/);
  assert.match(html, /\.workspace\{height:100%;min-height:0;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);grid-template-rows:minmax\(0,1fr\)/);
  assert.match(html, /\.workspace>\.viewport\{grid-column:1;grid-row:1;height:100%;min-height:0/);
  assert.match(html, /\.workspace>#landscape-widget-stack\{display:flex;grid-column:2;grid-row:1/);
  assert.match(html, /overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y/);
  assert.match(html, /#model-canvas\{height:100%;min-height:0\}/);
  assert.match(main, /function syncLandscapeWidgetStack\(\)/);
  assert.match(main, /landscapeWidgetStack\.appendChild\(node\)/);
  assert.match(main, /parent\.insertBefore\(node,next&&next\.parentNode===parent\?next:null\)/);
  assert.match(main, /window\.addEventListener\("orientationchange",syncLandscapeWidgetStack/);
});

test("the editor loads MeshoptDecoder from the bundled Three.js examples module", () => {
  assert.match(main, /import \{ MeshoptDecoder \} from "\.\.\/\.\.\/assets\/vendor\/three\/examples\/jsm\/libs\/meshopt_decoder\.module\.js"/);
});
