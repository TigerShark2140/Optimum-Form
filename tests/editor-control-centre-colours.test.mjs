import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("colour controls are moved into the bottom of the actual Control Centre", async () => {
 const script = await read("../optimum-3d-editor/src/control-centre-colours.js");
 const html = await read("../optimum-3d-editor/index.html");
 assert.match(script, /querySelector\("#control-centre"\)/);
 assert.match(script, /centre\.append\(section\)/);
 assert.match(script, /group\.dataset\.appearanceHost = host/);
 assert.match(script, /group\.dataset\.appearancePanel = panel/);
 assert.match(script, /select\[data-appearance-kind="skinTone"\]/);
 assert.match(script, /input\[data-appearance-detail-kind\]/);
 assert.match(script, /input\[data-appearance-color\]/);
 assert.match(html, /control-centre-colours\.js\?v=2/);
});

test("colour groups preserve active model and Parts visibility context", async () => {
 const script = await read("../optimum-3d-editor/src/control-centre-colours.js");
 const options = await read("../optimum-3d-editor/src/appearance-options.js");
 assert.match(script, /const syncVisibility = \(\) =>/);
 assert.match(script, /group\.hidden = group\.dataset\.appearanceHost/);
 assert.match(script, /viewer-parts-sex/);
 assert.match(options, /document\.querySelectorAll\('\[data-appearance-host="model"\]'\)/);
 assert.match(options, /document\.querySelectorAll\('\[data-appearance-host="parts"\]'\)/);
});
