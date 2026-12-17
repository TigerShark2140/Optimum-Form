const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("/tmp/oms-browser/node_modules/playwright");

(async () => {
  const output = "/tmp/oms-visual-review";
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  });
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const log = message => process.stdout.write("[POSE-REVIEW] " + message + "\n");
  try {
    log("Opening Original Model Studio");
    await page.goto("http://127.0.0.1:4173/optimum-model-studio/", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(() => !!window.OptimumStudioViewer, null, { timeout: 20000 });
    await page.waitForFunction(() => ["MODEL CONNECTED", "MODEL LOAD FAILED"].includes(document.querySelector(".status")?.textContent), null, { timeout: 120000 });
    assert.equal(await page.locator(".status").textContent(), "MODEL CONNECTED", "Original model must connect before pose review");
    const diag = await page.evaluate(() => window.OptimumStudioViewer.getMaleAppearanceDiagnostics());
    assert.equal(diag.rigged, true, "male base must be rigged");
    log("Model connected; capturing neutral and four pose states");
    const capture = async name => {
      // Read the WebGL drawing buffer directly. Playwright's element screenshot
      // can stall on SwiftShader canvases even after the model has rendered.
      const image = await page.locator("#threeViewport canvas").evaluate(canvas => {
        if (!canvas.width || !canvas.height) throw new Error("WebGL canvas has no drawing buffer");
        return canvas.toDataURL("image/png");
      });
      const encoded = image.slice(image.indexOf(",") + 1);
      fs.writeFileSync(path.join(output, name + ".png"), Buffer.from(encoded, "base64"));
      log("Saved " + name + ".png");
    };
    await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral"));
    await capture("MALE_POSE_NEUTRAL");
    for (const pose of ["a-pose", "arms-raised", "seated", "kneeling"]) {
      assert.equal(await page.evaluate(p => window.OptimumStudioViewer.setPose(p), pose), true, pose + " pose must apply");
      await capture("MALE_POSE_" + pose.toUpperCase().replace(/-/g, "_"));
      // Side profiles are essential for checking hip, knee and ankle bends:
      // a front-only capture can hide sagittal-plane leg articulation.
      if (pose === "seated" || pose === "kneeling") {
        await page.locator('[data-view="side"]').click();
        await page.waitForTimeout(200);
        await capture("MALE_POSE_" + pose.toUpperCase() + "_SIDE");
        await page.locator('[data-view="front"]').click();
        await page.waitForTimeout(200);
      }
    }
    // Capture both reference views from the neutral pose so the side
    // profile is not accidentally recorded from the final kneeling pose.
    await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral"));
    for (const [label, view] of [["FRONT","front"],["SIDE","side"]]) {
      await page.locator('[data-view="' + view + '"]').click();
      await page.waitForTimeout(200);
      await capture("MALE_VIEW_" + label);
    }
    // Review each hairstyle visually at phone scale. Automated geometry counts
    // cannot catch a floating fringe, scalp gap, or poor side silhouette.
    await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral"));
    // The phone-scale full-body captures are useful for proportions, but too
    // small to judge the face or hairline. Capture dedicated front and side
    // head inspections for every hairstyle at a consistent close-up scale.
    for (const style of ["buzz","crew","side-part","swept-back","curly","long"]) {
      await page.locator("#maleHair").selectOption(style);
      await page.evaluate(() => window.OptimumStudioViewer.setInspectionView("front"));
      await page.waitForTimeout(180);
      await capture("MALE_HEAD_" + style.toUpperCase().replace(/-/g,"_") + "_FRONT");
      if (["side-part","swept-back","curly","long"].includes(style)) {
        await page.evaluate(() => window.OptimumStudioViewer.setInspectionView("side"));
        await page.waitForTimeout(180);
        await capture("MALE_HEAD_" + style.toUpperCase().replace(/-/g,"_") + "_SIDE");
      }
    }
    await page.evaluate(() => window.OptimumStudioViewer.setInspectionView("front"));
    await page.waitForTimeout(180);
    await capture("MALE_HEAD_NEUTRAL_CLOSEUP");
    await page.locator("#maleHair").selectOption("bald");
    await page.waitForTimeout(180);
    log("Pose and hairstyle review captures complete");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
