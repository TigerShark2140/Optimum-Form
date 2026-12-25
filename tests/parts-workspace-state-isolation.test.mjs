import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Parts & Apparel controls keep independent state and do not persist model appearance", async () => {
  const options = await read("../optimum-3d-editor/src/appearance-options.js");
  assert.match(options, /const partsSelections=structuredClone\(selections\)/);
  assert.match(options, /const partsOverrides=\{male:\{\},female:\{\}\}/);
  assert.match(options, /const parts=isPartsControl\(control\),store=parts\?partsSelections:selections/);
  assert.match(options, /if\(!parts\)save\(\)/);
  assert.match(options, /host:parts\?"parts":"model"/);
});

test("Parts preview events are isolated from model appearance application", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /if\(detail\.host==="parts"\)\{/);
  assert.match(main, /if\(detail\.sex&&\["hair","eyes","clothing","clothingColor"\]\.includes\(detail\.kind\)\)updatePartsAppearancePreview\(detail\)/);
  assert.match(main, /if\(detail\.sex&&detail\.kind&&detail\.kind!=="genitalia"\)applyAppearanceSelection\(detail\.sex,\{\[detail\.kind\]:detail\.value\}\)/);
  assert.ok(main.indexOf('if(detail.host==="parts")') < main.indexOf('applyAppearanceSelection(detail.sex'));
});

test("leaving Parts restores the saved Male and Female appearance selections", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /if\(activeSection==="parts"&&section!=="parts"\)\{const saved=window\.__optimumAppearance\?\.state\?\.\(\)/);
  assert.match(main, /if\(saved\?\.male\)applyAppearanceSelection\("male",saved\.male\)/);
  assert.match(main, /if\(saved\?\.female\)applyAppearanceSelection\("female",saved\.female\)/);
  assert.match(main, /partsPreviewSelection=\{sex:null,kind:null,value:null\}/);
});

test("Parts preview keeps the main body meshes hidden and exposes only the chosen item", async () => {
  const main = await read("../optimum-3d-editor/src/main.js");
  assert.match(main, /for\(const modelRoot of \[maleRoot,femaleRoot\]\)modelRoot\.traverse\(object=>\{if\(object\.isMesh\)object\.visible=false;\}\)/);
  assert.match(main, /roots\.hair\.visible=kind==="hair";roots\.eyes\.visible=kind==="eyes"/);
  assert.match(main, /appearance\?\.setClothingVisible\?\.\(kind==="clothing"\)/);
});
