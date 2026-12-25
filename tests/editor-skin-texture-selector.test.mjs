// Regression coverage for the offline skin texture selector and named-model persistence.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html=await readFile(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");
const main=await readFile(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
const loader=await readFile(new URL("../optimum-3d-editor/src/posing-body-loader.js",import.meta.url),"utf8");
const library=await readFile(new URL("../optimum-3d-editor/src/skin-texture-library.js",import.meta.url),"utf8");

test("Control Centre exposes the local skin texture selector and live status",()=>{
 assert.match(html,/id="skin-texture-control"/);
 assert.match(html,/id="skin-texture-select"/);
 assert.match(html,/id="skin-texture-status"/);
 assert.match(html,/Original procedural skin/);
});

test("Male and Female use the local CC0 texture library without runtime third-party requests",()=>{
 assert.match(main,/createSkinTextureLibrary/);
 assert.match(main,/female-skin-weight-transfer\\.js\\?v=4/);
 assert.match(main,/skin-texture-library\.js\?v=1/);
 assert.match(main,/new THREE\.TextureLoader\(\)/);
 assert.match(main,/skinTextureLibrary\.list\(sex\)/);
 assert.match(main,/skinTextureLibrary\.apply\(body,sex,id\|\|null\)/);
 assert.match(library,/loader\.loadAsync\(url\)/);
 assert.match(library,/new URL\("\.\.\/"\s*\+\s*item\.path,\s*import\.meta\.url\)/);
});

test("Texture selector is limited to the approved base skin layer and restores selections on load",()=>{
 assert.match(main,/activeLayer==="skin"/);
 assert.match(main,/modelId==="base-female-v1"/);
 assert.match(main,/modelId==="base-male-v1"/);
 assert.match(main,/if\(skinTextureSelections\.male\)await applySkinTextureForSex\("male"/);
 assert.match(main,/if\(skinTextureSelections\.female\)await applySkinTextureForSex\("female"/);
 assert.match(main,/skinTextureSelect\?\.addEventListener\("change"/);
});

test("Named model profiles save and restore the selected skin texture",()=>{
 assert.match(main,/return\{version:4,name,section,pose:/);
 assert.match(main,/skinTextureId:section===/);
 assert.match(main,/if\(profile\.skinTextureId!==undefined\)/);
 assert.match(main,/await applySkinTextureForSex\(target,profile\.skinTextureId\)/);
});

test("Posing body can switch between a local diffuse map and its procedural default",()=>{
 assert.match(loader,/setSkinTexture\(texture\)/);
 assert.match(loader,/skinMaterial\.map\s*=\s*texture/);
 assert.match(loader,/skinMaterial\.map\s*=\s*skinTexture/);
 assert.match(loader,/skinMaterial\.needsUpdate=true/);
});
