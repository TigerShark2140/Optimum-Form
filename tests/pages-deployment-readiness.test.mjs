import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const workflow=await readFile(new URL("../.github/workflows/deploy-pages.yml",import.meta.url),"utf8");
const validation=await readFile(new URL("../.github/workflows/validate.yml",import.meta.url),"utf8");
test("release deployment is restricted to main and packages only runtime app files",()=>{
 assert.match(workflow,/branches: \[main\]/);
 assert.match(workflow,/workflow_dispatch:/);
 assert.match(workflow,/if: github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/pages: write/);
 assert.match(workflow,/id-token: write/);
 assert.match(workflow,/actions\/configure-pages@v5/);
 assert.match(workflow,/actions\/upload-pages-artifact@v3/);
 assert.match(workflow,/actions\/deploy-pages@v4/);
 assert.match(workflow,/path: \.\/dist/);
 assert.match(workflow,/cp -R assets src styles anatomy-lab anatomy-lab-v2 dist\//);
 assert.match(validation,/Validate static release artifact/);
 assert.match(validation,/test -f dist\/assets\/apple-touch-icon\.png/);
});
