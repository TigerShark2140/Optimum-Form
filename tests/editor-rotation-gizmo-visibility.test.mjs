import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");
const html = await readFile(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");

test("selected-item rotation rings remain visible and easy to touch on mobile", () => {
  assert.match(main, /new THREE\.TorusGeometry\(\.82,\.065,16,144\)/);
  assert.match(main, /side:THREE\.DoubleSide,depthTest:false,depthWrite:false,transparent:true,opacity:1,toneMapped:false/);
  assert.match(main, /ring\.frustumCulled=false/);
  assert.match(main, /ring\.userData\.rotateAxis=axis/);
  assert.match(main, /new THREE\.TorusGeometry\(\.82,\.16,12,144\)/);
  assert.match(main, /hitTarget\.userData\.rotateHitTarget=true/);
  assert.match(main, /opacity:0,colorWrite:false,toneMapped:false/);
  assert.match(main, /intersectObject\(rotateGizmoRoot,true\)/);
  assert.match(main, /Drag one of the X, Y or Z orientation rings/);
});

test("the deployed Editor entry point refreshes the rotation gizmo module", () => {
  assert.match(html, /src="\.\/src\/main\.js\?v=566"/);
});

test("rotation uses the ring's true world-space pivot instead of a screen-locked edge", () => {
  assert.match(main, /setFromNormalAndCoplanarPoint\(axisWorld,pivotWorld\)/);
  assert.match(main, /ray\.intersectPlane\(drag\.rotationPlane/);
  assert.match(main, /crossVectors\(drag\.startVector,currentVector\)/);
  assert.match(main, /pivotWorld\.clone\(\)\.sub\(currentCenter\)/);
  assert.match(main, /object\.position\.add\(localCorrection\)/);
  assert.doesNotMatch(main, /startAngle:Math\.atan2\(event\.clientY-centerY/);
});
