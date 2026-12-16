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
    assert.equal(await page.locator("#maleHair option").count(), 7, "hairstyle selector should include Bald plus six styles");
    for (const id of ["#maleBeard", "#maleEyes", "#maleSkinTone"]) assert.equal(await page.locator(id + " option").count(), 6, id + " should offer six presets");
    assert.equal(await page.locator("#maleGenital option").count(), 8, "genital selector should include No Genitalia plus seven selectable options");
    const maleBaselineStats = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    const defaultAppearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(defaultAppearance.baseModel, "procedural-male-v1", "male model must be generated from scratch, not loaded from the legacy GLB");
    assert.equal(defaultAppearance.rigged, true, "the generated male base must be bound to a real skeleton");
    assert.ok(defaultAppearance.boneCount >= 19, "the male rig must include central, arm, hand, leg and foot bones");
    assert.equal(Object.values(defaultAppearance.attachmentGroups).every(Boolean), true, "hair and eyes must mount to the head while anatomy and pubic hair mount to the pelvis");
    assert.equal(await page.evaluate(() => window.OptimumStudioViewer.setPose("a-pose")), true, "A-Pose must be available on the generated rig");
    assert.equal((await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics())).currentPose, "a-pose", "pose changes must be reflected by the rig");
    assert.equal(await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral")), true, "Reset Pose must restore neutral stance");
    assert.equal(defaultAppearance.baseEmbeddedAnatomyCount, 0, "new base must contain no embedded genital or pubic-hair geometry");
    assert.equal(defaultAppearance.legacySourceLoaded, false, "legacy male anatomy source must not be loaded");
    assert.ok(defaultAppearance.baseVertexCount > 1000 && defaultAppearance.baseTriangleCount > 1000, "new male base must be a substantial generated surface");
    assert.equal(defaultAppearance.baseMeshCount, 1, "new male skin must be a single continuous base mesh");
    assert.equal(defaultAppearance.baseHairMeshCount, 0, "the clean male base must contain no hair, eyes, or anatomy attachment meshes");
    assert.equal(defaultAppearance.attachmentsAlignedToBody, true, "male overlays must use the same world coordinate frame as the already-centred base");
    assert.equal(defaultAppearance.genitalVisible, false, "the default appearance must load with No Genitalia selected");
    assert.equal(defaultAppearance.pubicHairVisible, false, "the clean male default must not include pubic hair");
    assert.equal(defaultAppearance.genitalWithinPelvis, false, "the neutral default must not create an anatomy attachment");
    assert.equal(defaultAppearance.eyesAtHead, true, "eye attachments must remain at the head");
    assert.equal(defaultAppearance.genitalContainsEyeMeshes, false, "genital attachment must never contain eye meshes");
    process.stdout.write("MALE_BASE_DIAGNOSTICS=" + JSON.stringify(defaultAppearance) + "\\n");
    for (const [label, view] of [["FRONT","front"],["SIDE","side"],["BACK","back"],["THREE_QUARTER","three"]]) {
      await page.locator('[data-view="' + view + '"]').click();
      await page.waitForTimeout(250);
      const shot = await page.locator("#threeViewport").screenshot();
      process.stdout.write("MALE_VIEW_" + label + "_BASE64=" + shot.toString("base64") + "\\n");
    }
    await page.locator('[data-view="front"]').click();
    assert.equal(defaultAppearance.baseBoundaryEdgeCount, 0, "new male base surface must be closed with no holes or open mesh edges");
    assert.equal(defaultAppearance.parts.includes("male-hair-cap"), false, "the default base must be bald");
    await page.locator("#maleHair").selectOption("curly");
    await page.locator("#maleBeard").selectOption("full-beard");
    await page.locator("#maleEyes").selectOption("amber");
    await page.locator("#maleSkinTone").selectOption("5");
    await page.locator("#maleGenital").selectOption("6");
    await page.locator("#malePubicHair").uncheck();
    let appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.ok(appearance.ready && appearance.parts.includes("male-hair-cap"), "hairstyle should be a separate overlay attached over the new base");
    for (const part of ["hair", "eyes", "facialHair", "genital", "pubic"]) assert.equal(appearance.attachmentGroups[part], true, part + " must be an independent attachment group");
    assert.ok(appearance.parts.includes("eye-white") && appearance.parts.includes("eye-iris") && appearance.parts.includes("eye-pupil"), "eyes must be present as separate fitted meshes");
    assert.notDeepEqual(appearance.genitalSize, defaultAppearance.genitalSize, "genital size/shape presets should change the actual external-anatomy geometry");
    assert.equal(appearance.skinTone, "4d3027", "skin tone preset should recolour the male skin material");
    assert.equal(appearance.attachmentsAlignedToBody, true, "all selectable features must remain aligned with the body coordinate system");
    assert.equal(appearance.genitalWithinPelvis, true, "selected anatomy must remain attached at the pelvis");
    assert.equal(appearance.eyesAtHead, true, "eye overlays must remain attached to the head, never the groin");
    assert.equal(appearance.genitalContainsEyeMeshes, false, "no eye geometry may appear in the genital attachment group");
    assert.equal(appearance.baseHairMeshCount, 0, "hair geometry must stay out of the clean base mesh");
    assert.equal(appearance.pubicHairVisible, false, "pubic-hair toggle should hide pubic hair");
    assert.equal(appearance.pubicHairIndependent, true, "pubic hair must be a sibling mesh group, never part of genitalia geometry");
    assert.equal(appearance.pubicHairMeshCount > 0, true, "pubic hair must be independently generated as its own mesh");
    await page.locator("#bodyWidth").evaluate(el => { el.value = "82"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#resetAll").click();
    const fullyReset = await page.evaluate(() => ({
      state: window.OptimumStudioState(),
      stats: window.OptimumStudioViewer.getStats(),
      appearance: window.OptimumStudioViewer.getMaleAppearanceDiagnostics(),
      clothing: window.OptimumStudioViewer.getClothingState()
    }));
    assert.equal(fullyReset.state.overall.bodyWidth, 50, "Reset all must restore global body proportions");
    assert.equal(fullyReset.state.appearance.hairStyle, "bald", "Reset all must remove selected hairstyle attachments");
    assert.equal(fullyReset.state.appearance.genitalPreset, "none", "Reset all must restore No Genitalia as the default selection");
    assert.equal(fullyReset.state.appearance.pubicHair, true, "Reset all must restore the default pubic-hair preference");
    assert.equal(fullyReset.stats.checksum, maleBaselineStats.checksum, "Reset all must restore the entire base mesh geometry");
    assert.equal(fullyReset.appearance.parts.includes("male-hair-cap"), false, "Reset all must leave the male head bald");
    assert.equal(fullyReset.appearance.genitalVisible, false, "Reset all must restore the neutral no-genitalia appearance");
    assert.equal(fullyReset.appearance.eyesAtHead, true, "Reset all must preserve correct eye placement");
    assert.equal(fullyReset.clothing.visible, false, "Reset all must return the model to Naked Skin mode");
    assert.equal(await page.locator('[data-presentation="skin"]').getAttribute("class"), "active", "Reset all must reset the presentation tab");
    assert.equal(await page.locator('[data-view="front"]').getAttribute("class"), "btn active", "Reset all must reset the camera view control");
    assert.equal(await page.locator("#wire").getAttribute("class"), "btn", "Reset all must disable wireframe mode");
    assert.equal(await page.locator("#maleHair").inputValue(), "bald", "Reset all must update the appearance controls too");
    await page.locator("#malePubicHair").check();
    await page.locator('[data-presentation="clothing"]').click();
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.genitalVisible, false, "genital anatomy should remain covered by boxers");
    await page.locator('[data-presentation="skin"]').click();
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(appearance.genitalVisible, false, "No Genitalia must remain selected after reset when switching presentation modes");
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
    assert.equal(appearance.genitalVisible, true, "Original Average must also be an independent overlay attachment");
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
