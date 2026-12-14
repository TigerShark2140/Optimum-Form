import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("progress photo export preserves the stored image MIME type and file extension", async () => {
  const source = await readFile(new URL("../src/modules/progress.js", import.meta.url), "utf8");
  assert.match(source, /const mime=item\.dataUrl\.slice\(5,item\.dataUrl\.indexOf\(";"\)\)/);
  assert.match(source, /"image\/jpeg":"jpg","image\/png":"png","image\/webp":"webp"/);
  assert.match(source, /item\.photoDate\+"\."\+extension,\{type:mime\}/);
  assert.doesNotMatch(source, /new File\(\[bytes\],"optimum-form-progress-"\+item\.photoDate\+"\.jpg",\{type:"image\/jpeg"\}\)/);
});
