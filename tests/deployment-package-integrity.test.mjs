import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("GitHub Pages deploys the independent editor from the default branch",async()=>{
 const workflow=await read("../.github/workflows/deploy-pages.yml");
 const editorHtml=await read("../optimum-3d-editor/index.html");
 assert.match(editorHtml,/<div class="view-label" id="view-label">/);
 assert.match(editorHtml,/<div class="view-hint" id="view-hint">/);
 assert.match(workflow,/workflow_run:\s*\n\s*workflows:\s*\["Validate Optimum Form"\]/);
 assert.match(workflow,/types:\s*\[completed\]/);
 assert.match(workflow,/workflow_dispatch:/);
 assert.ok(workflow.includes("github.event.workflow_run.head_branch == 'main'"));
 assert.match(workflow,/uses:\s*actions\/configure-pages@/);
 assert.match(workflow,/enablement:\s*true/);
 assert.match(workflow,/uses:\s*actions\/upload-pages-artifact@/);
 assert.match(workflow,/uses:\s*actions\/deploy-pages@/);
 assert.match(workflow,/ref: \\$\\{\\{ github\\.event\\.workflow_run\\.head_branch \\|\\| github\\.ref_name \\}\\}/);
 assert.match(workflow,/cp -R editor-source\/optimum-3d-editor dist\/optimum-3d-editor/);
 assert.match(workflow,/rm -rf dist\/optimum-model-studio dist\/optimum-model-studio-preview/);
 assert.match(workflow,/test ! -e dist\/optimum-model-studio/);
 assert.match(workflow,/test ! -e dist\/optimum-model-studio-preview/);
 for(const path of ["index.html","manifest.json","service-worker.js"])assert.ok(workflow.includes(path));
 assert.match(workflow,/cp -R assets src styles anatomy-lab anatomy-lab-v2 dist\//);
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
