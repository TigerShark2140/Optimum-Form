import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));

test("every local JavaScript dependency reachable from app startup is pre-cached for offline use",async()=>{
 const worker=await readFile(path.join(root,"service-worker.js"),"utf8");
 const cached=new Set([...worker.matchAll(/"\.\/([^"]+)"/g)].map(match=>match[1].split("?")[0]));
 const visited=new Set();
 async function visit(relative){
  relative=path.posix.normalize(relative);
  if(visited.has(relative))return;
  visited.add(relative);
  const source=await readFile(path.join(root,relative),"utf8");
  for(const match of source.matchAll(/(?:from\s*|import\s*\()\s*["'](\.\/?[^"']+)["']/g)){
   const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(relative),match[1]));
   assert.ok(dependency.endsWith(".js"),"Expected a JavaScript module dependency: "+dependency);
   await visit(dependency);
  }
 }
 await visit("src/app.js");
 for(const dependency of visited)assert.ok(cached.has(dependency),"Offline shell is missing "+dependency);
});

test("every asset listed in the offline app shell exists in the repository",async()=>{
 const worker=await readFile(path.join(root,"service-worker.js"),"utf8");
 const download=await readFile(path.join(root,"scripts/download-anatomy-assets.sh"),"utf8");
 const modelStudioBuild=await readFile(path.join(root,"scripts/build-model-studio-assets.sh"),"utf8");
 const assetProducers=download+"\\n"+modelStudioBuild;
 const match=worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
 assert.ok(match,"Service worker must declare its offline app shell");
 const assets=JSON.parse("["+match[1]+"]");
 assert.ok(assets.length>0);
 for(const asset of assets){
  assert.equal(typeof asset,"string");
  assert.ok(asset.startsWith("./"),"Offline asset must stay inside the app scope: "+asset);
  const relative=asset.slice(2).split("?")[0]||"index.html";
  if(relative.startsWith("assets/vendor/three/")){
   assert.ok(assetProducers.includes(path.posix.basename(relative)),"Deployment asset build scripts must provide "+asset);
   continue;
  }
  if(relative.startsWith("assets/vendor/meshoptimizer/")){
   assert.ok(download.includes("meshoptimizer@1.2.0/meshopt_decoder.mjs"),"Deployment download script must provide "+asset);
   continue;
  }
  if(relative==="assets/anatomy/anatomy-male.glb" || relative==="assets/anatomy/anatomy-female.glb"){
   assert.ok(assetProducers.includes("anatomy-male.glb") || assetProducers.includes("anatomy-female.glb"),"Deployment asset build scripts must provide "+asset);
   continue;
  }
  if(relative.startsWith("assets/anatomy/body-") && relative.endsWith(".glb")){
   assert.ok(download.includes('body-$layer.glb'),"Deployment download script must generate "+asset);
   assert.ok(download.includes('for layer in skin muscles skeleton'),"Deployment download script must generate every body layer");
   continue;
  }
  if(relative==="assets/anatomy/catalog.json"){
   assert.ok(download.includes("build-anatomy-catalog.mjs"),"Deployment download script must generate "+asset);
   continue;
  }
  if(relative.startsWith("assets/anatomy-atlas/data/")){
   assert.ok(download.includes("ATLAS_BASE")&&download.includes("02_ligaments"),"Deployment download script must provide "+asset);
   continue;
  }
  if(relative.startsWith("assets/anatomy-atlas/z-anatomy/")){
   if(relative.endsWith(".glb"))assert.ok(download.includes("ZANATOMY_BASE")&&download.includes(path.posix.basename(relative)),"Deployment download script must provide "+asset);
   else await assert.doesNotReject(()=>access(path.join(root,relative)),"Offline shell catalogue is missing: "+asset);
   continue;
  }
  await assert.doesNotReject(()=>access(path.join(root,relative)),"Offline shell asset is missing: "+asset);
 }
});
