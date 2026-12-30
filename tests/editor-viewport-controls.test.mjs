import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const deploy = await readFile(new URL("../.github/workflows/deploy-pages.yml", import.meta.url), "utf8");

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

test("one universal colour wheel sits in row four beside the other paint tools", () => {
  const rowStart = html.indexOf('data-control-row="4"');
  const rowEnd = html.indexOf("</div>", rowStart);
  const paintRow = html.slice(rowStart, rowEnd);
  assert.ok(rowStart >= 0 && rowEnd > rowStart);
  assert.ok(paintRow.indexOf('id="control-paint-colour"') < paintRow.indexOf('id="control-reset-paint"'));
  assert.ok(paintRow.indexOf('id="control-reset-paint"') < paintRow.indexOf('id="control-paint-triangle"'));
  assert.ok(paintRow.indexOf('id="control-paint-triangle"') < paintRow.indexOf('id="control-paint-toggle"'));
  assert.match(html, /Universal Colour Wheel/);
  assert.doesNotMatch(html, /id="control-centre-colours"/);
  assert.doesNotMatch(html, /data-appearance-detail-kind="(?:nippleColor|penisHeadColor|vaginalSlitColor)"/);
  assert.doesNotMatch(html, /data-appearance-color=/);
});
test("the editor loads MeshoptDecoder from the bundled Three.js examples module", () => {
  assert.match(main, /import \{ MeshoptDecoder \} from "\.\.\/\.\.\/assets\/vendor\/three\/examples\/jsm\/libs\/meshopt_decoder\.module\.js"/);
});

test("object rotation follows the pointer angle around the selected object for all three local axes", () => {
  assert.match(main, /startAngle:Math\.atan2\(event\.clientY-centerY,event\.clientX-centerX\)/);
  assert.match(main, /let delta=angle-drag\.startAngle;while\(delta>Math\.PI\)delta-=Math\.PI\*2;while\(delta<-Math\.PI\)delta\+=Math\.PI\*2/);
  assert.match(main, /drag\.axis==="x"\?1:0,drag\.axis==="y"\?1:0,drag\.axis==="z"\?1:0/);
  assert.match(main, /object\.quaternion\.copy\(drag\.quaternion\)\.multiply\(new THREE\.Quaternion\(\)\.setFromAxisAngle\(axis,delta\)\)/);
  assert.doesNotMatch(main, /axis==="y"\?\(event\.clientX-rotateObjectDrag\.x\)/);
});

test("isolated Editor validation is the production deployment gate for the Editor release", () => {
  assert.match(deploy, /workflows: \["Validate Optimum 3D Editor"\]/);
  assert.match(deploy, /branches: \[main\]/);
  assert.match(deploy, /github\.event\.workflow_run\.head_sha/);
});
