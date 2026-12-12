import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));

test("PWA manifest is valid for standalone installation and all declared icons are cached",async()=>{
 const manifest=JSON.parse(await readFile(path.join(root,"manifest.json"),"utf8"));
 assert.equal(manifest.display,"standalone");
 assert.equal(manifest.start_url,"./");
 assert.equal(manifest.scope,"./");
 assert.ok(manifest.name&&manifest.short_name);
 assert.ok(Array.isArray(manifest.icons)&&manifest.icons.length>=2);
 const worker=await readFile(path.join(root,"service-worker.js"),"utf8");
 const match=worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
 assert.ok(match,"Service worker must declare an app shell");
 const shell=new Set(JSON.parse("["+match[1]+"]"));
 for(const icon of manifest.icons){
  assert.ok(icon.src.startsWith("./"),"Manifest icon must stay inside app scope");
  assert.ok(shell.has(icon.src),"Manifest icon must be included in offline app shell: "+icon.src);
  await assert.doesNotReject(()=>access(path.join(root,icon.src.slice(2))),"Manifest icon file is missing: "+icon.src);
 }
});

test("PWA identity and cache namespace are isolated from the other app",async()=>{
 const manifest=JSON.parse(await readFile(path.join(root,"manifest.json"),"utf8"));
 const worker=await readFile(path.join(root,"service-worker.js"),"utf8");
 const expected=manifest.name==="Optimum Form HER"?"optimum-form-her-":"optimum-form-shell-";
 const cacheName=worker.match(/const CACHE_NAME = "([^"]+)";/)?.[1]||"";
 assert.ok(cacheName.startsWith(expected),"Cache name must be unique to this app");
 assert.ok(worker.includes('key.startsWith("'+expected+'")'),"Activation must only delete this app's older caches");
});
