import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("GitHub Pages deployment is restricted to main and publishes the complete static app",async()=>{
 const workflow=await read("../.github/workflows/deploy-pages.yml");
 assert.match(workflow,/push:\s*\n\s*branches:\s*\[main\]/);
 assert.match(workflow,/if:\s*github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/uses:\s*actions\/configure-pages@/);
 assert.match(workflow,/enablement:\s*true/,"The deployment workflow should enable Pages when permitted");
 assert.match(workflow,/uses:\s*actions\/upload-pages-artifact@/);
 assert.match(workflow,/uses:\s*actions\/deploy-pages@/);
 for(const path of ["index.html","manifest.json","service-worker.js"])assert.ok(workflow.includes(path),"Deployment must include "+path);
 assert.match(workflow,/cp -R assets src styles anatomy-lab anatomy-lab-v2 dist\//,"Deployment must copy all static directories into the artifact");
});

test("validation packaging and Pages deployment use the same app entry and static asset set",async()=>{
 const validation=await read("../.github/workflows/validate.yml");
 const deployment=await read("../.github/workflows/deploy-pages.yml");
 for(const path of ["index.html","manifest.json","service-worker.js","assets","src","styles","anatomy-lab-v2"]){
  assert.ok(validation.includes(path),"CI package must include "+path);
  assert.ok(deployment.includes(path),"Pages package must include "+path);
 }
});

test("the Three.js runtime package includes the core module required by three.module.js",async()=>{
 const download=await read("../scripts/download-anatomy-assets.sh");
 const validation=await read("../.github/workflows/validate.yml");
 assert.match(download,/build\/three\.core\.js/);
 assert.ok(validation.includes("dist/assets/vendor/three/three.core.js"));
});
