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
    assert.equal(await page.locator("#maleHair option").count(), 7, "hairstyle selector should include Bald plus six styles");
    for (const id of ["#maleBeard", "#maleEyes", "#maleSkinTone"]) assert.equal(await page.locator(id + " option").count(), 6, id + " should offer six presets");
    assert.equal(await page.locator("#maleGenital option").count(), 8, "genital selector should include No Genitalia plus seven selectable options");
    const maleBaselineStats = await page.evaluate(() => window.OptimumStudioViewer.getStats());
    const defaultAppearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(defaultAppearance.baseModel, "procedural-male-v1", "male model must be generated from scratch, not loaded from the legacy GLB");
    assert.equal(defaultAppearance.rigged, true, "the generated male base must be bound to a real skeleton");
    assert.ok(defaultAppearance.boneCount >= 19, "the male rig must include central, arm, hand, leg and foot bones");
    assert.ok(defaultAppearance.pelvisInfluencedVertexCount > 0, "the pelvis root bone must influence vertices around the hips and lower torso");
    assert.equal(Object.values(defaultAppearance.attachmentGroups).every(Boolean), true, "hair and eyes must mount to the head while anatomy and pubic hair mount to the pelvis");
    for (const section of ["skull", "pelvis"]) {
      const system = defaultAppearance.connectionSystems[section];
      assert.equal(system.present, true, section + " must have one internal connection node");
      assert.equal(system.followsBone, true, section + " node and scaffold must follow the moving bone");
      assert.equal(system.hasConnectionNode, true, section + " node must exist independently of removable parts");
      assert.equal(system.scaffoldCount, 3, section + " node must have its internal three-strut support");
      assert.equal(system.scaffoldAnchors.length, 3, section + " scaffold must terminate at three structural anchor points");
      assert.ok(system.scaffoldAnchors.every(point => point.length === 3 && point.every(Number.isFinite)), section + " scaffold anchors must be valid bone-local coordinates");
      assert.ok(system.scaffoldAnchors.every(point => Math.hypot(...point.map((value,index)=>value-system.nodeLocalPosition[index])) > .01), section + " scaffold struts must extend from the node toward the body structure");
      assert.ok(system.nodeLocalPosition.length === 3 && system.nodeLocalPosition.every(Number.isFinite), section + " node must have a valid bone-local position");
    }
    assert.ok(Math.abs(defaultAppearance.connectionSystems.skull.nodeLocalPosition[1] - .125) < 1e-6, "skull node must sit inside the cranium, not at the neck pivot");
    assert.ok(Math.abs(defaultAppearance.connectionSystems.pelvis.nodeLocalPosition[1] - .006) < 1e-6, "pelvis node must sit inside the pelvic structure");
    assert.equal(defaultAppearance.poseRotationMagnitude, 0, "the model must initially load in a true neutral rig pose");
    const crypto = require("node:crypto");
    const poseFrameHashes = [crypto.createHash("sha256").update(await captureCanvas()).digest("hex")];
    for (const pose of ["a-pose", "arms-raised", "seated", "kneeling"]) {
      assert.equal(await page.evaluate(p => window.OptimumStudioViewer.setPose(p), pose), true, pose + " must be available on the generated rig");
      const posed = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
      assert.equal(posed.currentPose, pose, pose + " must be reflected by the rig state");
      assert.ok(posed.poseRotationMagnitude > 0, pose + " must apply actual bone rotations, not only change a label");
      const frame = await captureCanvas();
      process.stdout.write("MALE_POSE_" + pose.toUpperCase().replace(/-/g,"_") + "_BASE64=" + frame.toString("base64") + "\n");
      poseFrameHashes.push(crypto.createHash("sha256").update(frame).digest("hex"));
    }
    assert.ok(new Set(poseFrameHashes).size >= 4, "the neutral and posed camera renders must visibly differ, proving the rig deforms the rendered model");
    assert.equal(await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral")), true, "Reset Pose must restore neutral stance");
    const neutralAgain = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(neutralAgain.currentPose, "neutral", "Reset Pose must confirm the neutral rig state");
    assert.equal(neutralAgain.poseRotationMagnitude, 0, "Reset Pose must return every bone rotation to neutral");
    assert.equal(defaultAppearance.baseEmbeddedAnatomyCount, 0, "new base must contain no embedded genital or pubic-hair geometry");
    assert.equal(defaultAppearance.legacySourceLoaded, false, "legacy male anatomy source must not be loaded");
    assert.ok(defaultAppearance.baseVertexCount > 1000 && defaultAppearance.baseTriangleCount > 1000, "new male base must be a substantial generated surface");
    assert.equal(defaultAppearance.baseMeshCount, 1, "new male skin must be a single continuous base mesh");
    assert.equal(defaultAppearance.baseHairMeshCount, 0, "the clean male base must contain no hair, eyes, or anatomy attachment meshes");
    assert.equal(defaultAppearance.attachmentsAlignedToBody, true, "male overlays must use the same world coordinate frame as the already-centred base");
    assert.equal(defaultAppearance.genitalVisible, false, "the default appearance must load with No Genitalia selected");
    assert.equal(defaultAppearance.pubicHairVisible, false, "the clean male default must not include pubic hair");
    assert.equal(await page.locator("#malePubicHair").isChecked(), false, "the visible pubic-hair control must match the clean no-pubic-hair default");
    assert.equal(defaultAppearance.genitalWithinPelvis, false, "the neutral default must not create an anatomy attachment");
    assert.equal(defaultAppearance.eyesAtHead, true, "eye attachments must remain at the head when enabled");
    assert.equal(defaultAppearance.eyesVisible, true, "the male default must show correctly mounted eyes on the face");
    assert.equal(defaultAppearance.genitalContainsEyeMeshes, false, "genital attachment must never contain eye meshes");
    process.stdout.write("MALE_BASE_DIAGNOSTICS=" + JSON.stringify(defaultAppearance) + "\n");
    for (const [label, view] of [["FRONT","front"],["SIDE","side"],["BACK","back"],["THREE_QUARTER","three"]]) {
      await page.locator('[data-view="' + view + '"]').click();
      await page.waitForTimeout(250);
      const shot = await captureCanvas();
      process.stdout.write("MALE_VIEW_" + label + "_BASE64=" + shot.toString("base64") + "\n");
    }
    await page.locator('[data-view="front"]').click();
    assert.equal(defaultAppearance.baseBoundaryEdgeCount, 0, "new male base surface must be closed with no holes or open mesh edges");
    assert.equal(defaultAppearance.parts.includes("male-hair-cap"), false, "the default base must be bald");
    await page.locator("#maleHair").selectOption("curly");
    await page.locator("#maleBeard").selectOption("full-beard");
    await page.locator("#maleEyes").selectOption("amber");
    await page.locator("#maleEyesVisible").check();
    await page.locator("#maleSkinTone").selectOption("5");
    const deepestTone = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(deepestTone.skinTone, "4d3027", "Deepest skin tone option should apply the darkest male skin material");
    await page.locator("#maleSkinTone").selectOption("0");
    await page.locator("#maleGenital").selectOption("6");
    await page.locator("#malePubicHair").uncheck();
    let appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.ok(appearance.ready && appearance.parts.includes("male-hair-cap"), "hairstyle should be a separate overlay attached over the new base");
    for (const part of ["hair", "eyes", "facialHair", "genital", "pubic"]) assert.equal(appearance.attachmentGroups[part], true, part + " must be an independent attachment group");
    assert.ok(appearance.parts.includes("eye-white") && appearance.parts.includes("eye-iris") && appearance.parts.includes("eye-pupil"), "eyes must be present as separate fitted meshes");
    // Capture every non-bald silhouette at the same close-up scale. This
    // prevents a single successful curly screenshot from masking defects in
    // the other selectable hairstyles.
    let sharedHairConnectorLength = null;
    for (const style of ["buzz","crew","side-part","swept-back","curly","long"]) {
      await page.locator("#maleHair").selectOption(style);
      await page.evaluate(() => window.OptimumStudioViewer.setInspectionView("front"));
      await page.waitForTimeout(180);
      const hairFit = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
      assert.ok(hairFit.hairBounds.length === 2 && hairFit.hairBounds[1] < hairFit.baseBounds[1] + 0.08, style + " hair must remain close to the scalp rather than floating above the head: " + JSON.stringify(hairFit.hairBounds));
      const shot = await captureCanvas();
      process.stdout.write("MALE_HAIR_" + style.toUpperCase().replace(/-/g,"_") + "_BASE64=" + shot.toString("base64") + "\n");
      process.stdout.write("MALE_HAIR_DIAGNOSTICS_" + style.toUpperCase().replace(/-/g,"_") + "=" + JSON.stringify(hairFit) + "\n");
      assert.ok(hairFit.hairMeshCount > 0, style + " must generate visible hair geometry: " + JSON.stringify(hairFit));
      const hairConnector = hairFit.connectionSystems.skull.connectors.hair;
      assert.equal(hairConnector?.present, true, style + " must connect through its adjustable skull connector");
      assert.equal(hairConnector?.adjustable, true, style + " connector length must be adjustable");
      assert.equal(hairConnector?.categoryKey, "hair", style + " must use the shared hair calibration category");
      if (sharedHairConnectorLength === null) sharedHairConnectorLength = hairConnector.length;
      assert.ok(Math.abs(hairConnector.length - sharedHairConnectorLength) < 1e-6, style + " must reuse the same calibrated connector length as every other hairstyle");
      const initialConnectorLength = hairConnector.length;
      const adjustedConnectorLength = await page.evaluate(length =>
        window.OptimumStudioViewer.setAttachmentConnectorLength("skull", "hair", length + .002),
        initialConnectorLength
      );
      assert.ok(Math.abs(adjustedConnectorLength - (initialConnectorLength + .002)) < 1e-6, style + " connector must extend independently");
      const restoredConnectorLength = await page.evaluate(length =>
        window.OptimumStudioViewer.setAttachmentConnectorLength("skull", "hair", length),
        initialConnectorLength
      );
      assert.ok(Math.abs(restoredConnectorLength - initialConnectorLength) < 1e-6, style + " connector must return to its calibrated length");
      assert.equal(hairFit.hairAboveScalp, true, style + " must rise visibly above the scalp instead of being hidden inside the head: " + JSON.stringify(hairFit));
    }
    // All facial-hair variants share one skull connector calibration.
    let sharedFacialHairConnectorLength = null;
    for (const style of ["stubble","moustache","goatee","short-beard","full-beard"]) {
      await page.locator("#maleBeard").selectOption(style);
      const beardFit = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
      const connector = beardFit.connectionSystems.skull.connectors["facial-hair"];
      assert.equal(connector?.present, true, style + " must have a facial-hair connector");
      assert.equal(connector?.categoryKey, "facialHair", style + " must use the shared facial-hair category");
      if (sharedFacialHairConnectorLength === null) sharedFacialHairConnectorLength = connector.length;
      assert.ok(Math.abs(connector.length - sharedFacialHairConnectorLength) < 1e-6, style + " must reuse the shared facial-hair connector length");
    }
    // Eye-colour variants retain one shared eye attachment length.
    let sharedEyeConnectorLength = null;
    for (const colour of ["blue","green","brown","hazel","grey","amber"]) {
      await page.locator("#maleEyes").selectOption(colour);
      const eyeFit = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
      const connector = eyeFit.connectionSystems.skull.connectors.eyes;
      assert.equal(connector?.present, true, colour + " eyes must have a connector");
      assert.equal(connector?.categoryKey, "eyes", colour + " eyes must use the shared eye category");
      if (sharedEyeConnectorLength === null) sharedEyeConnectorLength = connector.length;
      assert.ok(Math.abs(connector.length - sharedEyeConnectorLength) < 1e-6, colour + " eyes must reuse the shared eye connector length");
    }
    await page.locator("#maleHair").selectOption("curly");
    let sharedExternalAnatomyConnectorLength = null;
    for (const preset of ["0","1","2","3","4","5","6"]) {
      await page.locator("#maleGenital").selectOption(preset);
      const selected = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
      process.stdout.write("MALE_GENITAL_DIAGNOSTICS_" + preset + "=" + JSON.stringify(selected) + "\n");
      assert.equal(selected.genitalVisible, true, "genital preset " + preset + " must produce a visible independent attachment");
      assert.equal(selected.genitalWithinPelvis, true, "genital preset " + preset + " must remain anchored within the pelvic region");
      assert.ok(selected.genitalPelvicHeightRatio > 0.35 && selected.genitalPelvicHeightRatio < 0.46, "genital preset " + preset + " must sit at the actual groin/pelvic attachment height");
      assert.ok(selected.genitalFrontDepthRatio > 0.5 && selected.genitalFrontDepthRatio < 0.85, "genital preset " + preset + " must be mounted on the front pelvic surface");
      assert.ok(selected.genitalWidthRatio > 0.005 && selected.genitalWidthRatio < 0.12, "genital preset " + preset + " must remain a localized attachment rather than spanning the pelvis");
      assert.ok(selected.genitalDepthRatio > 0.005 && selected.genitalDepthRatio < 0.14, "genital preset " + preset + " must remain a localized attachment in depth");
      assert.ok(selected.genitalRootSurfaceInset > 0.0005 && selected.genitalRootSurfaceInset < 0.003, "genital preset " + preset + " surface inset was " + selected.genitalRootSurfaceInset + "; expected 0.0005–0.003");
      assert.ok(selected.genitalSize.length === 3 && selected.genitalSize.every(value => Number.isFinite(value) && value > 0), "genital preset " + preset + " must have valid non-degenerate geometry");
      assert.equal(selected.attachmentGroups.genital, true, "genital preset " + preset + " must remain attached to the pelvis mount");
      const pelvisConnector = selected.connectionSystems.pelvis.connectors["external-anatomy"];
      assert.equal(pelvisConnector?.present, true, "genital preset " + preset + " must use the shared adjustable pelvis node");
      assert.equal(pelvisConnector?.adjustable, true, "genital preset " + preset + " pelvis connector must be length-adjustable");
      assert.equal(pelvisConnector?.categoryKey, "externalAnatomy", "genital preset " + preset + " must use the shared external-anatomy calibration category");
      if (sharedExternalAnatomyConnectorLength === null) sharedExternalAnatomyConnectorLength = pelvisConnector.length;
      assert.ok(Math.abs(pelvisConnector.length - sharedExternalAnatomyConnectorLength) < 1e-6, "genital preset " + preset + " must reuse the same calibrated connector length as every other preset");
      assert.equal(selected.genitalContainsEyeMeshes, false, "genital preset " + preset + " must not include eye geometry");
      await page.evaluate(() => window.OptimumStudioViewer.setPelvisInspectionView("front"));
      await page.waitForTimeout(160);
      const attachmentShot = await captureCanvas();
      process.stdout.write("MALE_ATTACHMENT_PRESET_" + preset + "_BASE64=" + attachmentShot.toString("base64") + "\n");
    }
    await page.locator("#maleGenital").selectOption("6");
    appearance = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    await page.locator("#maleEyesVisible").uncheck();
    const eyesDetached = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(eyesDetached.eyesVisible, false, "disabling Eyes attached must remove the eye overlays");
    await page.locator("#maleEyesVisible").check();
    const eyesReattached = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(eyesReattached.eyesVisible, true, "re-enabling Eyes attached must restore the eye overlays");
    assert.ok(eyesReattached.eyesHeightRatio > 0.92 && eyesReattached.eyesHeightRatio < 0.96, "enabled eyes must sit on the natural upper-face eye line, not near the crown; normalized height was " + eyesReattached.eyesHeightRatio);
    assert.notDeepEqual(appearance.genitalSize, defaultAppearance.genitalSize, "genital size/shape presets should change the actual external-anatomy geometry");
    assert.equal(appearance.skinTone, "f6dfc9", "Porcelain skin tone preset should recolour the male skin material");
    assert.equal(appearance.attachmentsAlignedToBody, true, "all selectable features must remain aligned with the body coordinate system");
    assert.equal(appearance.genitalWithinPelvis, true, "selected anatomy must remain attached at the pelvis");
    assert.equal(appearance.eyesAtHead, true, "eye overlays must remain attached to the head, never the groin");
    assert.equal(appearance.genitalContainsEyeMeshes, false, "no eye geometry may appear in the genital attachment group");
    assert.equal(appearance.baseHairMeshCount, 0, "hair geometry must stay out of the clean base mesh");
    assert.equal(appearance.pubicHairVisible, false, "pubic-hair toggle should hide pubic hair");
    assert.equal(appearance.pubicHairIndependent, true, "pubic hair must be a sibling mesh group, never part of genitalia geometry");
    assert.equal(appearance.pubicHairMeshCount > 0, true, "pubic hair must be independently generated as its own mesh");
    const pubicConnector = appearance.connectionSystems.pelvis.connectors["pubic-hair"];
    assert.equal(pubicConnector?.present, true, "pubic hair must use its own pelvis connector");
    assert.equal(pubicConnector?.adjustable, true, "pubic-hair connector length must be adjustable");
    assert.equal(pubicConnector?.categoryKey, "pubicHair", "pubic hair must use its shared calibration category");
    const originalPubicConnectorLength = pubicConnector.length;
    const extendedPubicConnectorLength = await page.evaluate(length => window.OptimumStudioViewer.setAttachmentConnectorLength("pelvis", "pubic-hair", length + .002), originalPubicConnectorLength);
    assert.ok(Math.abs(extendedPubicConnectorLength - originalPubicConnectorLength - .002) < 1e-6, "pubic-hair connector must extend independently");
    const restoredPubicConnectorLength = await page.evaluate(length => window.OptimumStudioViewer.setAttachmentConnectorLength("pelvis", "pubic-hair", length), originalPubicConnectorLength);
    assert.ok(Math.abs(restoredPubicConnectorLength - originalPubicConnectorLength) < 1e-6, "pubic-hair connector must return to its calibrated length");
    // Use a dedicated pelvis camera; the head inspection camera would make
    // these screenshots appear to validate attachments while showing only hair.
    for (const [label, view] of [["FRONT","front"],["SIDE","side"]]) {
      await page.evaluate(view => window.OptimumStudioViewer.setPelvisInspectionView(view), view);
      await page.waitForTimeout(250);
      const shot = await captureCanvas();
      process.stdout.write("MALE_ATTACHMENT_" + label + "_BASE64=" + shot.toString("base64") + "\n");
    }
    await page.locator("#maleHair").selectOption("curly");
    await page.locator("#malePubicHair").check();
    await page.waitForTimeout(200);
    await page.evaluate(() => window.OptimumStudioViewer.setPelvisInspectionView("front"));
    await page.waitForTimeout(200);
    const pubicShot = await captureCanvas();
    process.stdout.write("MALE_PUBIC_ATTACHMENT_BASE64=" + pubicShot.toString("base64") + "\n");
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
    assert.equal(fullyReset.state.appearance.pubicHair, false, "Reset all must restore the clean no-pubic-hair default");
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
