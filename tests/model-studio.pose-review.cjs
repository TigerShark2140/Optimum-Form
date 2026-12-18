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
    // The revised editor intentionally exposes skin tone only. Ensure all
    // retired appearance controls remain absent rather than testing them.
    assert.equal(await page.locator("#maleSkinTone").count(), 1, "skin-tone selector must remain available");
    for (const selector of ["#maleHair", "#maleFacialHair", "#maleEyeColor", "#maleEyeVisible", "#maleGenitalia", "#malePubicHair"]) {
      assert.equal(await page.locator(selector).count(), 0, selector + " must be removed");
    }
    log("Model connected; appearance controls verified; capturing pose states");
    const capture = async name => {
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
      if (pose === "seated" || pose === "kneeling") {
        await page.locator('[data-view="side"]').click();
        await page.waitForTimeout(200);
        await capture("MALE_POSE_" + pose.toUpperCase() + "_SIDE");
        await page.locator('[data-view="front"]').click();
        await page.waitForTimeout(200);
      }
    }
    await page.evaluate(() => window.OptimumStudioViewer.setPose("neutral"));
    for (const [label, view] of [["FRONT","front"],["SIDE","side"]]) {
      await page.locator('[data-view="' + view + '"]').click();
      await page.waitForTimeout(200);
      await capture("MALE_VIEW_" + label);
    }
    log("Pose review captures complete");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
