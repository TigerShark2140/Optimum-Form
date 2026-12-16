const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("/tmp/oms-browser/node_modules/playwright");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const pageErrors = [], consoleErrors = [], failedRequests = [], downloads = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("requestfailed", request => failedRequests.push(request.url() + " :: " + request.failure()?.errorText));
  page.on("download", download => downloads.push(download));
  try {
    await page.goto("http://127.0.0.1:4173/optimum-model-studio/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.OptimumStudioViewer, null, { timeout: 20000 });
    await page.waitForFunction(() => ["MODEL CONNECTED", "MODEL LOAD FAILED"].includes(document.querySelector(".status")?.textContent), null, { timeout: 120000 });
    assert.equal(await page.locator(".status").textContent(), "MODEL CONNECTED", "Original model must load successfully");
    assert.ok(await page.locator("#threeViewport canvas").count(), "3D canvas should be mounted");
    await page.locator('[data-presentation="clothing"]').click();
    assert.equal((await page.evaluate(() => window.OptimumStudioViewer.getClothingState())).maleMeshVisible, true, "Original clothing tab should show the fitted boxers mesh");
    await page.locator('[data-presentation="skin"]').click();
    assert.equal((await page.evaluate(() => window.OptimumStudioViewer.getClothingState())).maleMeshVisible, false, "Original Naked Skin tab should hide the boxers mesh");
    assert.equal(await page.locator("#maleAppearance").isVisible(), true, "Male appearance panel should be visible for Original");
    for (const id of ["#maleHair", "#maleBeard", "#maleEyes", "#maleSkinTone"]) {
      assert.equal(await page.locator(id + " option").count(), 6, id + " should offer six presets");
    }
    assert.equal(await page.locator("#maleGenital option").count(), 7, "genital selector should include the preserved original plus six replacement options");
    const defaultAppearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    process.stdout.write("MALE_SOURCE_DIAGNOSTICS=" + JSON.stringify(defaultAppearance.sourceGenitalDebug) + "\\n");
    assert.ok(defaultAppearance.sourceGenitalSeparated && defaultAppearance.sourceGenitalFaces > 0, "source external anatomy must be separated from the base skin mesh");
    assert.equal(defaultAppearance.sourceGenitalDebug.cleanBase, true, "new male base must contain no embedded external anatomy or pubic-hair triangles");
    assert.equal(defaultAppearance.sourceGenitalDebug.remainingGenitalFacesInBase, 0, "all external-genital triangles must be removed from the base mesh");
    assert.ok(defaultAppearance.sourceGenitalDebug.removedPubicHairFaces > 0, "embedded pubic-hair triangles must be removed from the base mesh");
    assert.equal(defaultAppearance.sourceGenitalDebug.remainingPubicHairFacesInBase, 0, "no pubic-hair triangles may remain in the clean base mesh");
    await page.locator("#maleHair").selectOption("curly");
    await page.locator("#maleBeard").selectOption("full-beard");
    await page.locator("#maleEyes").selectOption("amber");
    await page.locator("#maleSkinTone").selectOption("5");
    await page.locator("#maleGenital").selectOption("6");
    await page.locator("#malePubicHair").uncheck();
    let appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.ok(appearance.ready && appearance.parts.includes("male-hair-cap"), "male appearance geometry should be generated");
    for (const part of ["hair", "eyes", "facialHair", "genital", "pubic"]) assert.equal(appearance.attachmentGroups[part], true, part + " must be an independent attachment group");
    assert.ok(appearance.parts.includes("eye-white") && appearance.parts.includes("eye-iris") && appearance.parts.includes("eye-pupil"), "eyes must be present as separate fitted meshes");
    assert.notDeepEqual(appearance.genitalSize, defaultAppearance.genitalSize, "genital size/shape presets should change the actual external-anatomy geometry");
    assert.equal(appearance.sourceGenitalVisible, false, "the preserved original anatomy must be hidden when an alternative is selected");
    assert.equal(appearance.skinTone, "4d3027", "skin tone preset should recolour the male skin material");
    assert.equal(appearance.pubicHairVisible, false, "pubic-hair toggle should hide pubic hair");
    assert.equal(appearance.pubicHairIndependent, true, "pubic hair must be a sibling mesh group, never part of genitalia geometry");
    assert.equal(appearance.pubicHairMeshCount > 0, true, "pubic hair must be independently generated as its own mesh");
    await page.locator("#malePubicHair").check();
    await page.locator('[data-presentation="clothing"]').click();
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.genitalVisible, false, "genital anatomy should remain covered by boxers");
    await page.locator('[data-presentation="skin"]').click();
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.genitalVisible, true, "the selected generated replacement should appear in Naked Skin mode");
    assert.equal(appearance.sourceGenitalVisible, false, "the preserved source anatomy must stay hidden when a replacement is selected");
    assert.equal(appearance.pubicHairVisible, true, "pubic hair should appear when enabled in Naked Skin mode");
    await page.locator("#malePubicHair").uncheck();
    await page.locator('[data-presentation="clothing"]').click();
    await page.locator('[data-presentation="skin"]').click();
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.pubicHairVisible, false, "pubic-hair preference should remain off after changing clothing modes");
    await page.locator("#malePubicHair").check();
    await page.locator("#maleHair").selectOption("crew");
    await page.locator("#maleBeard").selectOption("clean");
    await page.locator("#maleEyes").selectOption("blue");
    await page.locator("#maleSkinTone").selectOption("0");
    await page.locator("#maleGenital").selectOption("2");
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.genitalVisible, false, "generated replacement must be hidden for the preserved Original Average option");
    assert.equal(appearance.sourceGenitalVisible, true, "the exact source anatomy must appear as Original Average");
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
    await page.context().setOffline(true);
    await page.locator('[data-model="her"]').click();
    await page.waitForFunction(() => document.querySelector(".status")?.textContent === "MODEL CONNECTED", null, { timeout: 120000 });
    await page.locator('[data-model="original"]').click();
    await page.waitForFunction(() => document.querySelector(".status")?.textContent === "MODEL CONNECTED", null, { timeout: 120000 });
    await page.context().setOffline(false);

    const originalStart = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.ok(originalStart.meshCount >= 3, "Original should load skin, muscle and skeleton layer meshes");
    assert.ok(originalStart.vertexCount > 500000, "Original should load all three detailed body layers");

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
    for (const name of ["body-skin-approved.glb", "body-muscles-approved.glb", "body-skeleton-approved.glb", "male-appearance-approved.glb", "manifest.json"]) {
      assert.ok(maleZip.includes(Buffer.from(name)), "Original ZIP should contain " + name);
    }

    await page.locator('[data-model="her"]').click();
    await page.waitForFunction(() => ["MODEL CONNECTED", "MODEL LOAD FAILED"].includes(document.querySelector(".status")?.textContent), null, { timeout: 120000 });
    assert.equal(await page.locator(".status").textContent(), "MODEL CONNECTED", "HER model must load successfully");
    const herShot = await page.screenshot({ type: "jpeg", quality: 55, fullPage: false });
    process.stdout.write("HER_SCREENSHOT_BASE64=" + herShot.toString("base64") + "\\n");
    const herRender = await page.evaluate(() => window.OptimumStudioViewer.getRenderDiagnostics());
    assert.ok(herRender.ready, "HER viewer must be initialized");
    assert.ok(herRender.visibleMeshCount > 0, "HER female skin must contain visible renderable meshes");
    assert.ok(herRender.visibleVertexCount > 10000, "HER female skin must contain substantial visible geometry");
    assert.ok(herRender.inView, "HER female model bounds must intersect the active camera frustum");
    assert.ok(herRender.drawCalls > 0, "HER female model must produce actual WebGL draw calls");
    assert.ok(herRender.renderedPixelCount > 1000, "HER female model must visibly occupy the rendered viewport, not merely have loaded geometry");
    assert.ok(herRender.canvasWidth > 0 && herRender.canvasHeight > 0, "HER WebGL canvas must have a real drawing buffer");
    await page.locator('[data-presentation="clothing"]').click();
    const herClothing = await page.evaluate(() => window.OptimumStudioViewer.getClothingState());
    assert.ok(herClothing.femaleUniforms.length > 0 && herClothing.femaleUniforms.every(value => value === 1), "HER clothing tab should enable the bra and panties preview");
    await page.locator('[data-presentation="skin"]').click();
    const herSkin = await page.evaluate(() => window.OptimumStudioViewer.getClothingState());
    assert.ok(herSkin.femaleUniforms.every(value => value === 0), "HER Naked Skin tab should hide the clothing overlay");
    await page.locator('[data-group="detail"]').click();
    assert.ok(await page.locator("#breastVolume").count(), "HER should expose breast proportion controls");
    const femaleStart = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    await page.locator("#breastVolume").evaluate(el => { el.value = "85"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    const femaleEdited = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    assert.notEqual(femaleEdited.checksum, femaleStart.checksum, "HER breast control must deform actual skin mesh vertices");

    await page.locator('[data-panel="export"]').click();
    const downloadsBeforeHer = downloads.length;
    await page.locator("#approveExport").check();
    const herDownloadPromise = page.waitForEvent("download", { timeout: 120000 });
    await page.locator("#exportMesh").click();
    await page.waitForFunction(() => { const text = document.querySelector("#exportStatus")?.textContent || ""; return text.includes("Validated and exported") || text.includes("Export validation failed"); }, null, { timeout: 120000 });
    assert.ok((await page.locator("#exportStatus").textContent()).includes("Validated and exported"), "HER export must pass structure and geometry validation");
    const download = await herDownloadPromise;
    assert.equal(downloads.length - downloadsBeforeHer, 1, "HER export should produce one combined female GLB");
    const filePath = await download.path();
    const bytes = fs.readFileSync(filePath);
    assert.equal(bytes.toString("ascii", 0, 4), "glTF", "approved export must be a binary GLB");
    assert.ok(bytes.length > 1000000, "exported anatomy GLB should contain the full model");
    await page.waitForFunction(() => document.querySelector("#exportStatus")?.textContent.includes("Validated and exported"), null, { timeout: 120000 });
    assert.deepEqual(pageErrors, [], "browser should not report uncaught JavaScript errors");
    assert.doesNotMatch(consoleErrors.join("\n"), /Shader Error|GLSL|fragment shader|vertex shader/i, "female presentation shaders must compile without WebGL errors");
    process.stdout.write("Studio browser smoke test passed: both real models loaded, geometry edits and A/B comparison worked, local versions saved, and approved Original/HER GLB exports validated.\n");
  } catch (error) {
    const statusText = await page.locator(".status").textContent().catch(() => "missing status");
    const bodyText = await page.locator("body").innerText().catch(() => "missing body");
    console.error(JSON.stringify({ statusText, pageErrors, consoleErrors, failedRequests, bodyText: bodyText.slice(0, 2500) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
