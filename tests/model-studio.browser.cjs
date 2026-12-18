const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("/tmp/oms-browser/node_modules/playwright");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  });
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, acceptDownloads: true });
  const pageErrors = [], consoleErrors = [], failedRequests = [], downloads = [];
  const log = message => process.stdout.write("[MODEL-TEST] " + message + "\n");
  const captureCanvas = async () => {
    const dataUrl = await page.locator("#threeViewport canvas").evaluate(canvas => {
      if (!canvas.width || !canvas.height) throw new Error("WebGL canvas has no drawing buffer");
      return canvas.toDataURL("image/png");
    });
    return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  };
  log("Chromium launched; creating iPhone-sized page");
  page.on("pageerror", error => { pageErrors.push(error.message); log("PAGE ERROR: " + error.message); });
  page.on("console", message => { if (message.type() === "error") { consoleErrors.push(message.text()); log("CONSOLE ERROR: " + message.text()); } });
  page.on("requestfailed", request => failedRequests.push(request.url() + " :: " + request.failure()?.errorText));
  page.on("download", download => downloads.push(download));
  try {
    log("Navigating to Model Studio");
    await page.goto("http://127.0.0.1:4173/optimum-model-studio/", { waitUntil: "domcontentloaded", timeout: 30000 });
    log("Document DOM loaded");
    await page.waitForFunction(() => !!window.OptimumStudioViewer, null, { timeout: 20000 });
    log("Viewer API available");
    log("Waiting for model status; current status: " + await page.locator(".status").textContent().catch(() => "missing"));
    await page.waitForFunction(() => ["MODEL CONNECTED", "MODEL LOAD FAILED"].includes(document.querySelector(".status")?.textContent), null, { timeout: 120000 });
    log("Model status resolved: " + await page.locator(".status").textContent());
    assert.equal(await page.locator(".status").textContent(), "MODEL CONNECTED", "Original model must load successfully");
    const phoneLayout = await page.evaluate(() => {
      const rect = selector => {
        const element = document.querySelector(selector);
        const box = element.getBoundingClientRect();
        return {top:box.top,bottom:box.bottom,height:box.height,width:box.width,scrollWidth:element.scrollWidth,clientWidth:element.clientWidth};
      };
      return {width:innerWidth,height:innerHeight,stage:rect(".stage"),views:rect(".viewtools"),poses:rect(".pose-tools"),workspace:rect(".workspace")};
    });
    assert.equal(phoneLayout.width, 375, "Model Studio must be checked at the iPhone 12 mini CSS width");
    assert.ok(phoneLayout.stage.height >= 320, "the model stage must remain tall enough on the phone");
    assert.ok(phoneLayout.stage.bottom <= phoneLayout.views.top + 1, "camera controls must sit below the model stage without overlap");
    assert.ok(phoneLayout.views.bottom <= phoneLayout.poses.top + 1, "pose controls must sit below camera controls without overlap");
    assert.ok(phoneLayout.poses.bottom <= phoneLayout.workspace.top + 1, "all pose controls must remain above the editing workspace");
    assert.ok(await page.locator("#threeViewport canvas").count(), "3D canvas should be mounted");
    await page.locator('[data-presentation="clothing"]').click();
    assert.equal((await page.evaluate(() => window.OptimumStudioViewer.getClothingState())).maleMeshVisible, true, "Original clothing tab should show the fitted boxers mesh");
    await page.locator('[data-presentation="skin"]').click();
    assert.equal((await page.evaluate(() => window.OptimumStudioViewer.getClothingState())).maleMeshVisible, false, "Original Naked Skin tab should hide the boxers mesh");
    assert.equal(await page.locator("#maleAppearance").isVisible(), true, "Male appearance panel should be visible for Original");
    assert.equal(await page.locator("#maleSkinTone option").count(), 6, "skin-tone selector should offer six presets");
    for (const id of ["#maleHair", "#maleBeard", "#maleEyes", "#maleGenital", "#malePubicHair", "#maleEyesVisible"]) {
      assert.equal(await page.locator(id).count(), 0, id + " must be removed from the editor");
    }
    const maleBaselineStats = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    const defaultAppearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(defaultAppearance.baseModel, "procedural-male-v1", "male model must be generated from scratch, not loaded from the legacy GLB");
    assert.equal(defaultAppearance.rigged, true, "the generated male base must be bound to a real skeleton");
    assert.ok(defaultAppearance.boneCount >= 19, "the male rig must include central, arm, hand, leg and foot bones");
    assert.equal(defaultAppearance.poseRotationMagnitude, 0, "the model must initially load in a true neutral rig pose");
    assert.equal(defaultAppearance.baseEmbeddedAnatomyCount, 0, "new base must contain no embedded genital or pubic-hair geometry");
    assert.equal(defaultAppearance.legacySourceLoaded, false, "legacy male anatomy source must not be loaded");
    assert.ok(defaultAppearance.baseVertexCount > 1000 && defaultAppearance.baseTriangleCount > 1000, "new male base must be a substantial generated surface");
    assert.equal(defaultAppearance.baseMeshCount, 1, "new male skin must be a single continuous base mesh");
    assert.equal(defaultAppearance.baseHairMeshCount, 0, "the clean male base must contain no hair or optional attachment meshes");
    assert.equal(defaultAppearance.genitalVisible, false, "the neutral default must not create an anatomy attachment");
    assert.equal(defaultAppearance.pubicHairVisible, false, "the clean male default must not include pubic hair");
    await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) throw new Error("Service workers are unavailable");
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(async () => {
          const registrations = await navigator.serviceWorker.getRegistrations().catch(() => []);
          reject(new Error("Timed out waiting for service worker installation; registrations=" + JSON.stringify(registrations.map(reg => ({ scope: reg.scope, active: !!reg.active, installing: !!reg.installing, waiting: !!reg.waiting }))) + "; controller=" + !!navigator.serviceWorker.controller));
        }, 60000))
      ]);
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector(".status")?.textContent === "MODEL CONNECTED", null, { timeout: 120000 });
    await page.evaluate(() => { if (!navigator.serviceWorker.controller) throw new Error("Studio page is not controlled by the offline app shell"); });

    const originalStart = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.ok(originalStart.meshCount > 0, "new male model should load generated mesh geometry");
    assert.ok(originalStart.vertexCount > 1000, "new male base should contain substantial geometry");

    await page.locator("#bodyWidth").evaluate(el => { el.value = "82"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    const originalEdited = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.notEqual(originalEdited.checksum, originalStart.checksum, "body width slider must deform real mesh vertices");
    assert.equal(await page.evaluate(() => window.OptimumStudioState().overall.bodyWidth), 82);

    await page.locator('[data-panel="compare"]').click();
    await page.locator("#compareSource").click();
    const sourceAgain = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.equal(sourceAgain.checksum, originalStart.checksum, "source comparison must restore baseline vertices");
    await page.locator("#compareEdited").click();
    const editedAgain = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.equal(editedAgain.checksum, originalEdited.checksum, "edited comparison must restore current draft vertices");

    await page.locator('[data-panel="edit"]').click();
    await page.locator("#resetGroup").click();
    assert.equal(await page.locator("#bodyWidth").inputValue(), "50", "Reset group should restore the active group controls to defaults");
    const resetGroupStats = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.equal(resetGroupStats.checksum, originalStart.checksum, "Reset group should restore the original mesh geometry");

    await page.locator('[data-panel="versions"]').click();
    await page.locator("#versionName").fill("Browser QA Original");
    await page.locator("#saveVersion").click();
    assert.ok((await page.locator("#savedList").innerText()).includes("Browser QA Original"));

    await page.locator('[data-panel="export"]').click();
    await page.locator("#approveExport").check();
    const maleDownloadPromise = page.waitForEvent("download", { timeout: 120000 });
    await page.locator("#exportMesh").click();
    await page.waitForFunction(() => { const text = document.querySelector("#exportStatus")?.textContent || ""; return text.includes("Validated and exported") || text.includes("Export validation failed"); }, null, { timeout: 120000 });
    assert.ok((await page.locator("#exportStatus").textContent()).includes("Validated and exported"), "Original export must pass metadata and part-index validation");
    const maleDownload = await maleDownloadPromise;
    assert.equal(maleDownload.suggestedFilename(), "optimum-model-studio-original-approved.zip");
    const maleZipPath = await maleDownload.path(), maleZip = fs.readFileSync(maleZipPath);
    assert.equal(maleZip.toString("ascii", 0, 4), "PK\x03\x04", "Original export should be a ZIP archive");
    for (const name of ["body-skin-approved.glb", "male-appearance-approved.glb", "manifest.json"]) {
      assert.ok(maleZip.includes(Buffer.from(name)), "Original ZIP should contain " + name);
    }

    assert.deepEqual(pageErrors, [], "browser should not report uncaught JavaScript errors");
    assert.doesNotMatch(consoleErrors.join("\n"), /Shader Error|GLSL|fragment shader|vertex shader/i, "model presentation shaders must compile without WebGL errors");
    process.stdout.write("Studio browser smoke test passed: the Original male model loaded, geometry edits and A/B comparison worked, local versions saved, and approved male GLB exports validated.\n");
  } catch (error) {
    const statusText = await page.locator(".status").textContent().catch(() => "missing status");
    const bodyText = await page.locator("body").innerText().catch(() => "missing body");
    console.error(JSON.stringify({ statusText, pageErrors, consoleErrors, failedRequests, bodyText: bodyText.slice(0, 2500) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
