import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../optimum-3d-editor/index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../optimum-3d-editor/src/main.js", import.meta.url), "utf8");

test("created parts can be filtered by category and model without changing saved record indices", () => {
  assert.match(html, /id="parts-created-category-filter"/);
  assert.match(html, /id="parts-created-sex-filter"/);
  assert.match(main, /const partsCreatedCategoryFilter=\$\("#parts-created-category-filter"\),partsCreatedSexFilter=\$\("#parts-created-sex-filter"\)/);
  assert.match(main, /parts\.map\(\(part,index\)=>\(\{part,index\}\)\)/);
  assert.match(main, /option\.value=String\(index\)/);
  assert.match(main, /partCategory===category/);
  assert.match(main, /partSex===sex/);
  assert.match(main, /part\.target==="male-body"\|\|part\.target==="legacy-1"\?"male":part\.target==="female-body"\?"female":"other"/);
});

test("newly saved parts retain their sex and category metadata for filtering", () => {
  assert.match(main, /const target=partsTargetSelect\.value,sex=target==="male-body"\|\|target==="legacy-1"\?"male":target==="female-body"\?"female":"other"/);
  assert.match(main, /version:5,name,category,sex,target/);
  assert.match(main, /partsCreatedCategoryFilter\?\.addEventListener\("change",refreshSavedPartFilters\)/);
  assert.match(main, /partsCreatedSexFilter\?\.addEventListener\("change",refreshSavedPartFilters\)/);
});

test("saved-part filters remain backward compatible with older local records", () => {
  assert.match(main, /part\.category\|\|"body-parts"/);
  assert.match(main, /part\.sex\|\|\(part\.target===/);
  assert.match(main, /part\.category\|\|"Body Parts"/);
});

test("body components require a category and are filtered by category and model", () => {
  assert.match(html, /id="parts-body-component-category" required/);
  assert.match(main, /category=\$\("#parts-body-component-category"\)\?\.value\|\|""/);
  assert.match(main, /Choose a category before saving this body component/);
  assert.match(main, /version:5,encoding:"gzip-binary-base64",payload:compressed,rawByteLength:packed\.byteLength,name,category,sex,target/);
  assert.match(main, /recordCategory===category/);
  assert.match(main, /recordSex===sex/);
  assert.match(main, /refreshSavedPartFilters=\(\)=>\{populateCreatedParts\(\);populateBodyComponents\(\);\}/);
});

test("created parts require an explicit category and do not collide across targets",()=>{
  assert.match(html,/id="parts-new-part-category" required><option value="" selected disabled>Choose a category<\/option>/);
  assert.match(main,/const category=partsNewPartCategory\?\.value\|\|""/);
  assert.match(main,/Choose a category before saving this part/);
  assert.match(main,/p\.target===target/);
  assert.match(main,/p\.name\.toLowerCase\(\)===name\.toLowerCase\(\)&&\(p\.category\|\|"body-parts"\)===category&&p\.target===partsTargetSelect\.value/);
});


test("Parts & Apparel centers each static part pivot while preserving its world placement", () => {
  assert.match(main, /function centerPartsMeshPivot\(mesh\)/);
  assert.match(main, /pivotSource=mesh\.userData\.partsBaseGeometry\|\|geometry/);
  assert.match(main, /mesh\.geometry=geometry\.clone\(\);mesh\.geometry\.translate\(-center\.x,-center\.y,-center\.z\)/);
  assert.match(main, /mesh\.position\.add\(center\.clone\(\)\.multiply\(mesh\.scale\)\.applyQuaternion\(mesh\.quaternion\)\)/);
  assert.match(main, /if\(mesh\.userData\.partsBaseGeometry\)\{mesh\.userData\.partsBaseGeometry=mesh\.userData\.partsBaseGeometry\.clone\(\)/);
  assert.match(main, /if\(activeSection==="parts"&&mesh\)centerPartsMeshPivot\(mesh\)/);
  assert.match(main, /mesh\.userData\.partsPivotCentered=true/);
});

test("body alignment bounds exclude already attached combined parts", () => {
  assert.match(main, /const excluded=new Set\(\)/);
  assert.match(main, /group\.traverse\(object=>excluded\.add\(object\)\)/);
  assert.match(main, /if\(excluded\.has\(object\)\|\|!object\.isMesh\|\|!object\.geometry\)return/);
  assert.match(main, /for\(let parent=object;parent;parent=parent\.parent\)\{if\(!parent\.visible&&\(!includeHidden\|\|parent===object\)\)return;if\(parent===root\)break;\}/);
  assert.match(main, /targetBounds=crossBodyTarget&&!sameTarget\?getPartsLocalBounds\(root,true\):null/);
});

test("welded saved parts preserve their placement and align when restored to the other body rig", () => {
  assert.match(main, /sourceBounds:\{min:sourceBounds\.min\.toArray\(\),max:sourceBounds\.max\.toArray\(\)\}/);
  assert.match(main, /groupPosition:group\.position\.toArray\(\),groupRotation:group\.quaternion\.toArray\(\),groupScale:group\.scale\.toArray\(\)/);
  assert.match(main, /meshPosition:welded\.position\.toArray\(\),meshRotation:welded\.quaternion\.toArray\(\),meshScale:welded\.scale\.toArray\(\)/);
  assert.match(main, /crossBodyTarget=\["male-body","female-body"\]\.includes\(record\.target\)&&\["male-body","female-body"\]\.includes\(target\)/);
  assert.match(main, /align\.multiply\(group\.matrix\)\.decompose\(group\.position,group\.quaternion,group\.scale\)/);
});

test("saved component library exposes created parts with their categories", () => {
  assert.match(main, /readPartsSaves\(\)\.map\(\(row,index\)=>\(\{kind:"saved",index,row\}\)\)/);
  assert.match(main, /readCreatedParts\(\)\.map\(\(row,index\)=>\(\{kind:"created",index,row\}\)\)/);
  assert.match(main, /optimum-parts-library-change/);
  assert.match(main, /loadCreatedPart\(\)/);
  assert.doesNotMatch(main, /if\(kind==="body"\)/);
});


test("saved part placement refuses missing source or destination body bounds", () => {
  assert.match(main, /if\(sourceBounds\.isEmpty\(\)\|\|!\[sourceBounds\.min\.x,sourceBounds\.min\.y,sourceBounds\.min\.z,sourceBounds\.max\.x,sourceBounds\.max\.y,sourceBounds\.max\.z\]\.every\(Number\.isFinite\)\)/);
  assert.match(main, /sourceBoundsValid=record\.sourceBounds&&Array\.isArray\(record\.sourceBounds\.min\)&&Array\.isArray\(record\.sourceBounds\.max\)/);
  assert.match(main, /if\(crossBodyTarget&&!sameTarget&&\(!sourceBoundsValid\|\|record\.version<5\)\)/);
  assert.match(main, /if\(crossBodyTarget&&!sameTarget&&targetBounds\.isEmpty\(\)\)/);
});


test("each saved-part category is available from Male, Female and Parts selectors", () => {
  for (const category of ["body-parts", "breasts", "other"]) assert.match(html, new RegExp('data-viewer-saved-category="'+category+'"'));
  for (const category of ["genitalia", "clothing", "hair", "eyes"]) assert.match(html, new RegExp('data-viewer-part-kind="'+category+'"'));
  assert.match(main, /refreshSavedPartCategoryOptions/);
  assert.match(main, /window\.__refreshSavedPartCategoryOptions=refreshSavedPartCategoryOptions/);
  assert.match(main, /attachSavedPartFromDropdown\(select\.value,sex\)/);
  assert.match(main, /window\.addEventListener\("optimum-parts-library-change",\(\)=>\{refreshComponentLibrary\(\);refreshSavedPartCategoryOptions/);
});


test("saved external and Legacy 1 category parts only appear in the Male selectors", () => {
  assert.match(main, /record\.target==="legacy-1"\|\|record\.target==="external"\?"male":record\.sex/);
});

test("model-tab saved part dropdowns hide targets that cannot be attached to either body", () => {
  assert.match(main, /supportedTarget=\["external","legacy-1","male-body","female-body"\]\.includes\(record\.target\)/);
  assert.match(main, /return supportedTarget&&\(record\.category\|\|"body-parts"\)===category/);
  assert.match(main, /sameSex=recordSex===sex/);
});


test("saved clothing options preserve simultaneous built-in multi-selections", () => {
  assert.match(main, /const builtInValues=select\.multiple\?\[\.\.\.select\.selectedOptions\]\.map\(option=>option\.value\)\.filter\(value=>value!=="none"&&!\/\^\(saved\|created\):\/\.test\(value\)\):\[\]/);
  assert.match(main, /if\(select\.multiple&&source\?\.multiple\)/);
  assert.match(main, /const selected=new Set\(builtInValues\)/);
});

test("newly saved body parts appear in both Male and Female category dropdowns", () => {
  assert.match(main, /crossSafe=item\.kind==="created"&&\["male-body","female-body"\]\.includes\(record\.target\)&&record\.version>=5&&!!record\.sourceBounds/);
  assert.match(main, /maleOnly\?sex==="male":sameSex\|\|crossSafe/);
  assert.match(main, /recordSex==="male"\?"Male":"Female"/);
});


test("clothing selector can attach more than one saved clothing part in a single selection", () => {
  assert.match(main, /const savedOptions=select\.multiple\?\[\.\.\.select\.selectedOptions\]\.filter\(option=>\/\^\(saved\|created\):\/\.test\(option\.value\)\)/);
  assert.match(main, /for\(const option of savedOptions\)await attachSavedPartFromDropdown\(option\.value,sex\)/);
});
