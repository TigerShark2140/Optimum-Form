import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
import { calculateMuscleRecovery, getExerciseMuscleRegions, getMuscleRegionForStructure, recoveryStatusForProgress } from "../src/modules/muscle-recovery.js";

test("exercise metadata maps common training targets to distinct recovery groups",()=>{
 const groups=getExerciseMuscleRegions("Chest, triceps, shoulders, core");
 for(const id of ["chest","triceps","shoulders","core"])assert.ok(groups.includes(id),id);
 const legs=getExerciseMuscleRegions("Quadriceps, glutes, trunk");
 assert.ok(legs.includes("quadriceps"));
 assert.ok(legs.includes("glutes"));
 assert.ok(legs.includes("core"));
});

test("expanded exercise library entries are included in recovery tracking",()=>{
 const now=Date.parse("2026-12-14T12:00:00Z");
 const session={kind:"session",completedAt:new Date(now-3600000).toISOString(),entries:[{exerciseId:"underhand-inverted-row",sets:[{reps:8},{reps:8}]}]};
 const regions=calculateMuscleRecovery([session],now);
 assert.equal(regions.find(item=>item.id==="upper-back").status,"red");
 assert.equal(regions.find(item=>item.id==="biceps").status,"red");
});

test("anatomy structure names map to their tracked muscle region",()=>{
 assert.equal(getMuscleRegionForStructure("pectoralis_major_l"),"chest");
 assert.equal(getMuscleRegionForStructure("triceps_brachii_r"),"triceps");
 assert.equal(getMuscleRegionForStructure("gluteus_maximus_l"),"glutes");
 assert.equal(getMuscleRegionForStructure("vastus_lateralis_r"),"quadriceps");
});

test("recovery colours progress from red to yellow to green using elapsed time and training load",()=>{
 const now=Date.parse("2026-12-14T12:00:00Z");
 const session={id:"s1",kind:"session",completedAt:new Date(now-3600000).toISOString(),effortRating:8,entries:[{exerciseId:"push-up",sets:[{reps:10},{reps:10},{reps:8}]}]};
 const red=calculateMuscleRecovery([session],now).find(item=>item.id==="chest");
 const yellow=calculateMuscleRecovery([session],now-0+30*3600000).find(item=>item.id==="chest");
 const green=calculateMuscleRecovery([session],now-0+60*3600000).find(item=>item.id==="chest");
 assert.equal(red.status,"red");
 assert.equal(yellow.status,"yellow");
 assert.equal(green.status,"green");
 assert.ok(red.recoveryHours>0);
 assert.equal(red.recentSets,3);
});

test("no training history is shown as no data, not as a measured recovery result",()=>{
 const item=calculateMuscleRecovery([],Date.now()).find(region=>region.id==="chest");
 assert.equal(item.status,"unknown");
 assert.equal(item.lastTrainedAt,null);
 assert.equal(item.statusLabel,"No training data");
});

test("manual muscle corrections override the estimate without changing workout history",()=>{
 const now=Date.now();
 const session={id:"s2",kind:"session",completedAt:new Date(now-3600000).toISOString(),entries:[{exerciseId:"push-up",sets:[{reps:10}]}]};
 const item=calculateMuscleRecovery([session],now,{chest:{status:"green"}}).find(region=>region.id==="chest");
 assert.equal(item.status,"green");
 assert.equal(item.manual,true);
});

test("status thresholds are stable and bounded",()=>{
 assert.equal(recoveryStatusForProgress(-10),"red");
 assert.equal(recoveryStatusForProgress(49),"red");
 assert.equal(recoveryStatusForProgress(50),"yellow");
 assert.equal(recoveryStatusForProgress(89),"yellow");
 assert.equal(recoveryStatusForProgress(90),"green");
 assert.equal(recoveryStatusForProgress(140),"green");
});


test("the recovery tools are available inside the unified Anatomy Centre",async()=>{
 const html=await read("../index.html");
 const app=await read("../src/app.js");
 const centre=await read("../src/modules/anatomy-centre.js");
 assert.ok(html.includes('data-go="anatomy-atlas"'));
 assert.ok(html.includes('data-template="anatomy-centre"'));
 assert.ok(html.includes('<span>Anatomy Centre</span>'));
 assert.ok(!html.includes('data-go="muscle-recovery"'));
 assert.ok(!html.includes('data-go="rehabilitation"'));
 assert.ok(app.includes('renderAnatomyCentre'));
 assert.ok(app.includes('initialTab: options.initialTab'));
 assert.ok(centre.includes('data-anatomy-tab="recovery"'));
 assert.ok(centre.includes('renderMuscleRecovery(panelRoots.recovery, { sharedViewer: true })'));
 assert.ok(centre.includes('renderRehabilitationCentre(panelRoots.rehabilitation, { sharedViewer: true })'));
 assert.ok(centre.includes('renderMuscleTrainingFinder(panelRoots.training, { sharedViewer: true })'));
 assert.ok(html.includes('class="home-panel home-muscle-recovery-widget"'));
 assert.ok(html.includes('id="home-muscle-recovery-widget-root"'));
 const layout=await read("../src/modules/layout.js");
 assert.ok(layout.includes(".home-grid, .home-section, .home-panel"));
});
test("the 3D anatomy viewer supports orbit, zoom, named muscle selection and a highlight switch",async()=>{
 const html=await read("../index.html");
 const module=await read("../src/modules/muscle-recovery.js");
 assert.ok(html.includes('type="importmap"'));
 assert.ok(module.includes("OrbitControls"));
 assert.ok(module.includes("minPolarAngle"));
 assert.ok(module.includes("maxPolarAngle"));
 assert.ok(module.includes("raycaster.intersectObjects"));
 assert.ok(module.includes("optimum-muscle-highlights-change"));
 assert.ok(module.includes("loadStage=\"loading Three.js modules\""));
 assert.ok(module.includes("Please send Aiden a screenshot of this message."));
 assert.ok(module.includes('id="muscle-highlights-toggle"'));
});

test("the anatomical model is cached from its pinned source for later offline use and includes required credit",async()=>{
 const worker=await read("../service-worker.js");
 const module=await read("../src/modules/muscle-recovery.js");
 assert.ok(worker.includes("if (requestUrl.origin !== self.location.origin) return;"));
 assert.ok(!worker.includes("cdn.jsdelivr.net"));
 assert.ok(worker.includes("optimum-form-shell-v253"));
 assert.ok(module.includes("getAnatomyModelUrl()"));
 const model=await read("../src/modules/anatomy-model.js");
 assert.ok(model.includes("anatomy-"));
 const html=await read("../index.html");
 assert.ok(html.includes('data-anatomy-sex="male"'));
 const downloadScript=await read("../scripts/download-anatomy-assets.sh");
 assert.ok(downloadScript.includes("anatomy-female.glb"));
 assert.ok(module.includes("../../assets/vendor/three/examples/jsm/loaders/GLTFLoader.js"));
 const deploy=await read("../.github/workflows/deploy-pages.yml");
 const validate=await read("../.github/workflows/validate.yml");
 assert.ok(deploy.includes("download-anatomy-assets.sh"));
 assert.ok(validate.includes("download-anatomy-assets.sh"));
 assert.ok(downloadScript.includes("anatomy-male.glb"));
 assert.ok(module.includes("BodyParts3D"));
 assert.ok(module.includes("CC BY 4.0"));
});

test("the 3D map derives estimates from completed workouts and allows manual correction without soreness-only inference",async()=>{
 const module=await read("../src/modules/muscle-recovery.js");
 assert.ok(module.includes('session?.kind === "session"'));
 assert.ok(module.includes("entry.sets"));
 assert.ok(module.includes("effortRating"));
 assert.ok(module.includes("OVERRIDES_ID"));
 assert.doesNotMatch(module,/soreness\s*\?\s*["']green["']/i);
});
