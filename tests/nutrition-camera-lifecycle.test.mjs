import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("nutrition barcode camera stops when leaving its section or backgrounding the app", async () => {
  const source = await readFile(new URL("../src/modules/nutrition.js", import.meta.url), "utf8");
  assert.ok(source.includes('event.detail?.previous === "nutrition" && event.detail?.screen !== "nutrition"'));
  assert.ok(source.includes('document.addEventListener("visibilitychange"'));
  assert.ok(source.includes('if (document.hidden)'));
  assert.ok(source.includes('stopActiveBarcodeCamera?.()'));
  assert.ok(source.includes('stopActiveBarcodeCamera=stopBarcodeCamera'));
  assert.ok(source.includes("let barcodeGeneration=0"));
  assert.ok(source.includes("const requestId=++barcodeGeneration"));
  assert.ok(source.includes("requestId!==barcodeGeneration||!root.isConnected"));
  assert.ok(source.includes('barcodeVideo.srcObject.getTracks().forEach(track=>track.stop())'));
});
