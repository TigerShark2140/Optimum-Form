import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getRehabRecommendations, getRecoveryRecommendations } from "../src/modules/anatomy-recommendations.js";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("rehab suggestions are mapped to selected muscle groups and include gentle instructions", () => {
  for (const region of ["chest","shoulders","triceps","biceps","forearms","lats","upper-back","lower-back","core","glutes","quadriceps","hamstrings","adductors","calves"]) {
    const items = getRehabRecommendations(region);
    assert.ok(items.length >= 2, region + " should have multiple rehab ideas");
    assert.ok(items.every(item => item.length === 3 && typeof item[0] === "string" && item[0].length > 8 && typeof item[1] === "string" && item[1].length > 0 && typeof item[2] === "string" && item[2].length > 8));
  }
  assert.deepEqual(getRehabRecommendations("unknown"), []);
});

test("recovery suggestions adapt to estimated recovery status and selected region", () => {
  const red = getRecoveryRecommendations("chest", "red");
  const yellow = getRecoveryRecommendations("chest", "yellow");
  const green = getRecoveryRecommendations("chest", "green");
  assert.match(red[0], /prioritize rest/i);
  assert.match(yellow[0], /partial/i);
  assert.match(green[0], /recovery window/i);
  assert.ok(red.some(item => /pressing|fly/i.test(item)));
  assert.ok(red.some(item => /sleep|fluids|meals/i.test(item)));
});

test("training, rehab and recovery panels consume the shared highlighted-muscle selection", async () => {
  const training = await read("../src/modules/muscle-training-finder.js");
  const rehab = await read("../src/modules/rehabilitation-centre.js");
  const recovery = await read("../src/modules/muscle-recovery.js");
  assert.match(training, /RECOMMENDED FOR SELECTED MUSCLE/);
  assert.match(training, /optimum-anatomy-selection/);
  assert.match(rehab, /getRehabRecommendations\(regionId\)/);
  assert.match(rehab, /selectedAnatomyRegionId=event\.detail\?\.regionId/);
  assert.match(recovery, /getRecoveryRecommendations\(regionId,region\.status\)/);
  assert.match(recovery, /optimum-anatomy-selection/);
});
