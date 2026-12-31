import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {readFileSync} from "node:fs";
import {MODEL_CREATOR_BODY_COMPONENTS,classifyBodyBoneComponent,classifySkinnedBodyComponents,buildSkinnedBodyComponentGeometry} from "../optimum-3d-editor/src/model-creator-body-components.js";
const main=readFileSync(new URL("../optimum-3d-editor/src/main.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../optimum-3d-editor/index.html",import.meta.url),"utf8");

test("bone names resolve to all nine requested body components",()=>{
 const names=["head","spine_thoracic","pelvis","humerus_l","humerus_r","femur_l","femur_r","foot_l","foot_r"];
 assert.deepEqual(names.map(classifyBodyBoneComponent),MODEL_CREATOR_BODY_COMPONENTS);
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftArm"),"left-arm");
 assert.equal(classifyBodyBoneComponent("mixamorig:RightForeArm"),"right-arm");
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftUpLeg"),"left-leg");
 assert.equal(classifyBodyBoneComponent("mixamorig:RightToeBase"),"right-foot");
 assert.equal(classifyBodyBoneComponent("spine_cervical"),"head-neck");
 assert.equal(classifyBodyBoneComponent("spine_lumbar"),"lower-torso");
 assert.equal(classifyBodyBoneComponent("hip"),"lower-torso");
 assert.equal(classifyBodyBoneComponent("pelvis"),"lower-torso");
});

function fixture(){
 const boneNames=["head","spine_thoracic","pelvis","humerus_l","humerus_r","femur_l","femur_r","foot_l","foot_r"];
 const geometry=new THREE.BufferGeometry(),positions=[],skinIndices=[],skinWeights=[],uv=[];
 boneNames.forEach((_,face)=>{
  positions.push(face,0,0,face+1,0,0,face,1,0);
  for(let vertex=0;vertex<3;vertex++){skinIndices.push(face,0,0,0);skinWeights.push(1,0,0,0);uv.push(vertex/2,face/8);}
  geometry.addGroup(face*3,3,face%2);
 });
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(Array.from({length:27},(_,i)=>i));
 return{geometry,boneNames};
}

test("actual anatomy skeleton mesh names map to the correct clickable Model Creator regions",()=>{
 const names=[
  ["skull","head-neck"],["mandible","head-neck"],["spine_cervical","head-neck"],
  ["spine_thoracic","upper-torso"],["ribs_01","upper-torso"],["sternum","upper-torso"],
  ["clavicle_l","upper-torso"],["scapula_r","upper-torso"],["spine_lumbar","lower-torso"],["pelvis","lower-torso"],
  ["humerus_l","left-arm"],["forearm_r","right-arm"],["hand_l","left-arm"],
  ["femur_r","right-leg"],["lower_leg_l","left-leg"],["patella_r","right-leg"],
  ["foot_l","left-foot"],["foot_r","right-foot"]
 ];
 for(const [meshName,component] of names)assert.equal(classifyBodyBoneComponent(meshName),component,meshName);
});

test("compact skin rig, fingers, toes and facial muscle names map to body sections",()=>{
 const names=[
  ["Male skin rig · l shoulders","left-arm"],
  ["Male skin rig · r elbows","right-arm"],
  ["Male skin rig · l hips","lower-torso"],
  ["Male skin rig · r knees","right-leg"],
  ["Male skin rig · l ankles","left-foot"],
  ["Male skin rig · r ankles","right-foot"],
  ["finger1-1L","left-arm"],
  ["toe1-1R","right-foot"],
  ["breastL","upper-torso"],
  ["levator02L","head-neck"],
  ["oris02","head-neck"]
 ];
 for(const [name,component] of names)assert.equal(classifyBodyBoneComponent(name),component,name);
});

test("every triangle is assigned once to its strongest anatomical component",()=>{
 const {geometry,boneNames}=fixture();
 const result=classifySkinnedBodyComponents({boneNames,skinIndices:geometry.getAttribute("skinIndex").array,skinWeights:geometry.getAttribute("skinWeight").array,vertexCount:27,triangleIndices:geometry.index.array});
 assert.equal(result.totalFaces,9);
 assert.deepEqual(result.faceCounts,Object.fromEntries(MODEL_CREATOR_BODY_COMPONENTS.map(name=>[name,1])));
 const all=Object.values(result.faceGroups).flat().sort((a,b)=>a-b);
 assert.deepEqual(all,[0,1,2,3,4,5,6,7,8]);
 assert.equal(result.mappedWeightRatio,1);
});

test("each component geometry is independent and preserves skinning, UVs and material groups",()=>{
 const {geometry,boneNames}=fixture(),original=geometry.index.array.slice();
 const split=buildSkinnedBodyComponentGeometry(geometry,boneNames,"left-arm");
 assert.equal(split.faceCount,1);
 assert.equal(split.vertexCount,3);
 assert.equal(split.geometry.getAttribute("skinIndex").count,3);
 assert.equal(split.geometry.getAttribute("skinWeight").count,3);
 assert.equal(split.geometry.getAttribute("uv").count,3);
 assert.equal(split.geometry.groups[0].materialIndex,1);
 assert.deepEqual(Array.from(geometry.index.array),Array.from(original));
 assert.equal(split.geometry.boundingBox.min.x,3);
 assert.equal(split.geometry.boundingBox.max.x,4);
 assert.equal(split.geometry.userData.modelCreatorComponent,"left-arm");
});

test("unsupported rig mappings and invalid regions fail safely",()=>{
 const {geometry,boneNames}=fixture();
 assert.throws(()=>buildSkinnedBodyComponentGeometry(geometry,boneNames,"arms"),/Unknown Model Creator body component/);
 const unknown=Array(27).fill("unmapped_bone");
 assert.throws(()=>classifySkinnedBodyComponents({boneNames:unknown,skinIndices:geometry.getAttribute("skinIndex").array,skinWeights:geometry.getAttribute("skinWeight").array,vertexCount:27}),/not expose enough recognized/);
 assert.throws(()=>classifySkinnedBodyComponents({boneNames,skinIndices:new Uint16Array(8),skinWeights:new Float32Array(8),vertexCount:27}),/four skin indices/);
});

test("Model Creator lists only complete body skins and excludes the eye-only Male Muscle Detail asset",()=>{
 assert.doesNotMatch(html,/male-muscle-detail-v1/);
 assert.doesNotMatch(html,/male:male-muscle-detail-v1/);
 assert.match(html,/value="male:male-by-william-v1"/);
});

test("Model Creator exposes the model and component selectors above the shared viewer and Control Centre",()=>{
 assert.match(html,/id="model-creator-tab"[^>]*data-section="model-creator"/);
 assert.match(html,/id="model-creator-selector"/);
 assert.match(html,/id="creator-model-select"/);
 assert.match(html,/id="creator-split-model"/);
 assert.match(html,/id="creator-component-select"/);
 assert.ok(html.indexOf('id="model-creator-selector"')<html.indexOf('id="editor-panel"'));
 assert.ok(html.indexOf('id="model-canvas"')<html.indexOf('id="control-centre"'));
 assert.match(main,/buildSkinnedBodyComponentGeometry/);
 assert.match(main,/function buildModelCreatorComponents\(\)/);
 assert.match(main,/part\.bind\(source\.skeleton,source\.bindMatrix\.clone\(\)\)/);
 assert.match(main,/modelCreatorComponentMeshes\.get\(component\)\.push\(part\)/);
 assert.match(main,/source\.visible=false/);
});

test("each Model Creator body component has an independent width control with reset",()=>{
 assert.match(html,/id="creator-component-width" type="range" min="50" max="150"/);
 assert.match(html,/id="creator-component-width-reset"/);
 assert.match(main,/function applyModelCreatorComponentWidth\(component,factor\)/);
 assert.match(main,/modelCreatorComponentWidths\.set\(component,factor\)/);
 assert.match(main,/modelCreatorBasePositions/);
 assert.match(main,/modelCreatorWidthCenter/);
 assert.match(main,/position\.needsUpdate=true/);
 assert.match(main,/computeVertexNormals\(\)/);
 assert.match(main,/width set to /);
 assert.match(main,/width reset to 100%/);
});

test("Model Creator removes the separate Skeleton and Skin tabs and keeps the skeleton visible",()=>{
 assert.doesNotMatch(html,/id="skeleton-layer-tab"|id="skin-layer-tab"/);
 assert.doesNotMatch(html,/id="creator-skeleton-select"|id="creator-skin-select"/);
 assert.match(main,/document\.querySelector\("\.layer-tabs"\)\.hidden=true/);
 assert.match(main,/modelCreator\?true:!\(male&&activeLayer==="skin"\)/);
 assert.match(main,/modelCreator\?true:!\(female&&activeLayer==="skin"\)/);
});

test("Model Creator removes obsolete separate skin and skeleton selector handlers",()=>{
 assert.doesNotMatch(main,/creator-skeleton-select|creator-skin-select|skeleton-layer-tab|skin-layer-tab/);
 assert.match(main,/const creatorModelSelect=\$\("#creator-model-select"\)/);
 assert.match(main,/if\(document\.querySelector\("#model-creator-tab"\)\?\.getAttribute\("aria-selected"\)==="true"\)buildModelCreatorComponents\(\)/);
});

test("Model Creator prevents model-family changes during a skin-library build",()=>{
 assert.match(main,/const finishBuild=\(\)=>\{modelCreatorBuildInProgress=false;if\(selector\)selector\.disabled=false;if\(rebuildButton\)rebuildButton\.disabled=false;tabs\.forEach\(tab=>tab\.disabled=false\);\}/);
 assert.match(main,/if\(selector\)selector\.disabled=true;if\(rebuildButton\)rebuildButton\.disabled=true;tabs\.forEach\(tab=>tab\.disabled=true\)/);
 assert.match(main,/modelCreatorBuildInProgress\)return;\s*const roots=activeSection/);
 assert.match(main,/finishBuild\(\);return true/);
 assert.match(main,/finishBuild\(\);\s*if\(status&&!status\.textContent\.startsWith/);
});

test("Model Creator automatically uses the integrated skin assembly layer",()=>{
 assert.match(main,/if\(modelCreator\).*activeLayer="skin"/);
 assert.match(main,/if\(modelCreator&&!suppressModelCreatorAutoBuild\)/);
});

test("Model Creator uses one integrated skeleton and skin assembly view",()=>{
 assert.match(html,/matching skeleton appears automatically/);
 assert.match(html,/all four Male or all three Female skins/);
 assert.match(main,/const roots=activeSection==="female"\?femaleRoot:maleRoot/);
 assert.match(main,/modelCreatorSourceModel/);
 assert.match(main,/creatorSkinModelLabels/);
 assert.match(main,/modelCreatorPlacedComponents\.set\(component,selected\)/);
 assert.match(main,/all-approved-skins/);
 assert.match(main,/for\(const \[modelIndex,id\] of catalogIds\.entries\(\)\)/);
});

test("static decorative overlays are excluded from Model Creator skin rig validation",()=>{
 assert.match(main,/return meshes\.filter\(mesh=>mesh\?\.isSkinnedMesh&&mesh\.skeleton\)/);
 assert.match(main,/Decorative surface overlays[\s\S]*?are intentionally static/);
 assert.match(main,/function validateModelCreatorSkinCompatibility\(\)/);
});

test("all selected skins are checked against the matching sex-specific master skeleton",()=>{
 assert.match(main,/function validateModelCreatorSkinCompatibility\(\)/);
 assert.match(main,/masterBody=sex==="female"\?femalePosingBody:malePosingBody/);
 assert.match(main,/mesh\.skeleton!==masterSkeleton/);
 assert.match(main,/approved "\+sex\+" skeleton/);
 assert.match(main,/function getModelCreatorSelectedSkinMeshes\(\)/);
 assert.match(main,/maleStaticModels\.get\(maleBodyModelId\)\?\.visibleMeshes/);
 assert.match(main,/femaleStaticModels\.get\(femaleBodyModelId\)\?\.visibleMeshes/);
 assert.match(main,/bindAlternateMaleSkin\(root,visibleMeshes,id\)/);
 assert.match(main,/bindAlternateFemaleSkin\(root,visibleMeshes\)/);
 assert.match(main,/const fitScale=masterSize\.y\/initialAlternateSize\.y/);
 assert.match(main,/root\.scale\.multiplyScalar\(fitScale\)/);
 assert.match(main,/root\.userData\.masterSkinFit/);
 assert.match(main,/for\(const \[modelIndex,id\] of catalogIds\.entries\(\)\)/);
});

test("forearm bones are not mistaken for ear or head bones",()=>{
 assert.equal(classifyBodyBoneComponent("mixamorig:RightForeArm"),"right-arm");
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftForeArm"),"left-arm");
});

test("Model Creator also lists and loads saved device-local model profiles",()=>{
 assert.match(main,/group\.dataset\.savedModels="true"/);
 assert.match(main,/option\.value="saved:"\+\(row\.section/);
 assert.match(main,/creatorModelSelect\.querySelector\('optgroup\[data-saved-models="true"\]'\)/);
 assert.match(main,/if\(choice\.startsWith\("saved:"\)\)/);
 assert.match(main,/\$\("#model-load"\)\?\.click\(\)/);
 assert.match(main,/if\(document\.querySelector\("#model-creator-tab"\)\?\.getAttribute\("aria-selected"\)==="true"\)buildModelCreatorComponents\(\)/);
 assert.match(main,/choice=String\(selector\?\.value\|\|"male:base-male-v1"\)/);
});

test("component width changes are retained in saved model profiles and restored on load",()=>{
 assert.match(main,/bodyComponentWidths:creatorActive\?Object\.fromEntries\(modelCreatorComponentWidths\)/);
 assert.match(main,/modelCreatorComponentWidths\.set\(component,factor\)/);
 assert.match(main,/profile\.bodyComponentWidths\|\|\{\}/);
 assert.match(main,/applyModelCreatorComponentWidth\(component,Number\(width\)\|\|1\)/);
});

test("Model Creator can save width-adjusted models locally without opening the hidden side panel",()=>{
 assert.match(html,/id="control-save-name"/);
 assert.match(html,/id="control-save-new"/);
 assert.doesNotMatch(html,/id="creator-save-name"|id="creator-save-model"/);
 assert.doesNotMatch(main,/creator-save-model/);
 assert.match(main,/\$\("#model-save"\)\?\.click\(\)/);
 assert.match(main,/bodyComponentWidths:creatorActive\?Object\.fromEntries\(modelCreatorComponentWidths\)/);
 assert.match(main,/creatorStatus\.textContent="Saved /);
});

test("common Mixamo left/right leg and arm names map to the correct body sections",()=>{
 assert.equal(classifyBodyBoneComponent("mixamorig:LeftLeg"),"left-leg");
 assert.equal(classifyBodyBoneComponent("mixamorig:RightLeg"),"right-leg");
 assert.equal(classifyBodyBoneComponent("arm_l"),"left-arm");
 assert.equal(classifyBodyBoneComponent("leg_r"),"right-leg");
});

test("component and width controls stay disabled until a skeleton region is chosen",()=>{
 assert.match(main,/activeLayer==="skin"&&modelCreatorComponentMeshes\.has\(selectedModelCreatorComponent\)/);
 assert.match(main,/if\(select\)select\.disabled=true/);
 assert.match(main,/select\.disabled=!meshes\.length/);
 assert.match(main,/showModelCreatorRegion\(component\)/);
});

test("component splitting preserves interleaved GLTF vertex and skin attributes",()=>{
 const {geometry,boneNames}=fixture();
 const position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight"),uv=geometry.getAttribute("uv");
 geometry.setAttribute("position",new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Float32Array(position.array),3),3,0,false));
 geometry.setAttribute("skinIndex",new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(skinIndex.array),4),4,0,false));
 geometry.setAttribute("skinWeight",new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Float32Array(skinWeight.array),4),4,0,false));
 geometry.setAttribute("uv",new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Float32Array(uv.array),2),2,0,false));
 const split=buildSkinnedBodyComponentGeometry(geometry,boneNames,"right-arm");
 assert.equal(split.faceCount,1);
 assert.equal(split.geometry.getAttribute("position").count,3);
 assert.equal(split.geometry.getAttribute("skinIndex").count,3);
 assert.equal(split.geometry.getAttribute("skinWeight").count,3);
 assert.equal(split.geometry.getAttribute("uv").count,3);
 assert.equal(split.geometry.getAttribute("position").isBufferAttribute,true);
});

test("phone navigation keeps all five editor tabs on one row",()=>{
 const mobile=html.slice(html.indexOf("@media(max-width:760px)"),html.indexOf("</style>"));
 assert.match(mobile,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(mobile,/font-size:9px;line-height:1\.12/);
});

test("the approved root/pelvis bone belongs to the lower torso",()=>{
 assert.equal(classifyBodyBoneComponent("root"),"lower-torso");
});

test("compatibility accepts separate skeleton wrappers only when their ordered bones are identical",()=>{
 assert.match(main,/sharesMasterBones=.*mesh\.skeleton\.bones\.every\(\(bone,index\)=>bone===masterSkeleton\.bones\[index\]\)/);
});

test("Model Creator selector panel is hidden outside its tab",()=>{
 assert.match(html,/\.model-creator-selector\[hidden\]\{display:none\}/);
});

test("entering Model Creator from Male or Female preserves the active model unless a matching saved profile is selected",()=>{
 assert.match(main,/if\(modelCreator&&!wasModelCreator&&\(activeSection==="male"\|\|activeSection==="female"\)\)/);
 assert.match(main,/savedSex!==activeSection/);
});

test("entering Model Creator with a saved model selected reloads that device-local profile",()=>{
 assert.match(main,/if\(creatorChoice\.startsWith\("saved:"\)\)/);
 assert.match(main,/savedList\.value=indexText;document\.querySelector\("#model-load"\)\?\.click\(\)/);
});

test("component geometry reports its source vertex mapping",()=>{
 const {geometry,boneNames}=fixture();const split=buildSkinnedBodyComponentGeometry(geometry,boneNames,"left-arm");
 assert.deepEqual(split.sourceVertexIndices,[9,10,11]);split.geometry.dispose();geometry.dispose();
});

test("Model Creator applies width factors to the underlying source skin mesh",()=>{
 assert.match(main,/modelCreatorPartSourceInfo\.set\(part,\{source,sourceVertexIndices:split\.sourceVertexIndices,uniqueSourceVertexIndices:\[\]\}\)/);
 assert.match(main,/info\.uniqueSourceVertexIndices=indices\.filter/);
 assert.match(main,/source\.userData\.modelCreatorComponentWidths\[component\]=factor/);
});

test("saved model width factors are restored outside the Model Creator tab",()=>{
 assert.match(main,/function applySavedModelCreatorWidthsToSourceMeshes\(profile\)/);
 assert.match(main,/else\{clearModelCreatorComponentMeshes\(true\);applySavedModelCreatorWidthsToSourceMeshes\(profile\);/);
 assert.match(main,/Object\.assign\(\{\},\.\.\.getCurrentEditableMeshes\(\)\.map\(mesh=>mesh\.userData\.modelCreatorComponentWidths\|\|\{\}\)\)/);
});

test("reloading a saved profile clears stale component meshes before loading",()=>{
 assert.match(main,/if\(creatorChoice\.startsWith\("saved:"\)\)\{[\s\S]*?clearModelCreatorComponentMeshes\(true\);[\s\S]*?model-load/);
});

test("loading a saved profile synchronizes the Model Creator model selector",()=>{
 assert.match(main,/savedChoice="saved:"\+target\+":"\+String\(modelList\?\.value\?\?""\)/);
 assert.match(main,/creatorSelector\.value=savedChoice/);
});


test("unweighted pelvis geometry is split from the lower central torso band",()=>{
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute([
  -.01,.46,0, .01,.46,0, 0,.46,.01,
  -.01,.80,0, .01,.80,0, 0,.80,.01,
  0,0,0, 0,1,0
 ],3));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(Array(8).fill(0).flatMap(()=>[0,0,0,0]),4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(Array(8).fill(0).flatMap(()=>[1,0,0,0]),4));
 geometry.setIndex([0,1,2,3,4,5]);
 const lower=buildSkinnedBodyComponentGeometry(geometry,["spine_thoracic"],"lower-torso");
 const upper=buildSkinnedBodyComponentGeometry(geometry,["spine_thoracic"],"upper-torso");
 assert.equal(lower.faceCount,1);
 assert.equal(upper.faceCount,1);
 assert.deepEqual([...lower.geometry.index.array],[0,1,2]);
 assert.deepEqual([...upper.geometry.index.array],[0,1,2]);
 lower.geometry.dispose();upper.geometry.dispose();geometry.dispose();
});

test("skin compatibility validates per-vertex skin indices, weights and attribute counts",()=>{
 assert.match(main,/skinIndex\.itemSize<4\|\|skinWeight\.itemSize<4/);
 assert.match(main,/skinIndex\.count!==position\.count\|\|skinWeight\.count!==position\.count/);
 assert.match(main,/index>=boneCount/);
 assert.match(main,/!Number\.isFinite\(weight\)\|\|weight<0/);
 assert.match(main,/totalWeight>1e-8/);
 assert.match(main,/outside its skeleton/);
 assert.match(main,/no usable skin weights/);
});

test("Task 30 keeps the skeleton visible in Model Creator and supports region-filtered skin overlays",()=>{
 assert.match(main,/classifyBodyBoneComponent, buildSkinnedBodyComponentGeometry/);
 assert.match(main,/canvas\.addEventListener\("click",event=>/);
 assert.match(main,/intersectObjects\(skeletonMeshes,false\)/);
 assert.match(main,/showModelCreatorRegion\(component\)/);
 assert.ok(main.includes('option.value=component+"|"+modelId'));
 assert.match(main,/modelCreatorPlacedComponents\.set\(component,selected\)/);
 assert.match(main,/modelCreator\?true:!\(male&&activeLayer==="skin"\)/);
 assert.match(main,/modelCreator\?true:!\(female&&activeLayer==="skin"\)/);
 assert.match(html,/id="creator-region-instructions"/);
 assert.match(html,/Tap a skeleton region/);
});

test("Task 30 prevents overlapping skin-library builds and restores the prior model after a failure",()=>{
 assert.match(main,/let modelCreatorBuildInProgress=false/);
 assert.match(main,/const panel=document\.querySelector\("#model-creator-selector"\);if\(!panel\|\|panel\.hidden\)return false;\s*if\(modelCreatorBuildInProgress\)return false/);
 assert.match(main,/finishBuild\(\);return true/);
 assert.match(main,/catch\(restoreError\)/);
 assert.match(main,/if\(maleBodyModelId!==restoreId\)await setMaleBodyModel\(restoreId\)/);
 assert.match(main,/if\(femaleBodyModelId!==restoreId\)await setFemaleBodyModel\(restoreId\)/);
});

test("Task 30 restores a clean skeleton-only assembly view when reusing the cached component library",()=>{
 assert.match(main,/Re-entering Model Creator reuses the cached split meshes/);
 assert.match(main,/for\(const source of modelCreatorComponentSources\)if\(source\?\.parent\)source\.visible=false/);
 assert.match(main,/for\(const meshes of modelCreatorComponentMeshes\.values\(\)\)for\(const mesh of meshes\)mesh\.visible=false/);
 assert.match(main,/modelCreatorPlacedComponents\.clear\(\);modelCreatorSelectedMesh=null/);
 assert.match(main,/if\(femalePosingBody\)femalePosingBody\.scene\.visible=true/);
 assert.match(main,/if\(malePosingBody\)malePosingBody\.scene\.visible=true/);
 assert.match(main,/cachedSelect\.disabled=true/);
 assert.match(main,/malePosingBody\.scene\.visible=skinVisible&&\(baseOrOverlay\|\|creatorActive\)/);
 assert.match(main,/femalePosingBody\.scene\.visible=skinVisible&&\(baseOrOverlay\|\|creatorActive\)/);
 assert.match(main,/if\(creatorActive\)for\(const mesh of malePosingBody\.visibleMeshes\|\|\[\]\)mesh\.visible=false/);
 assert.match(main,/if\(creatorActive\)for\(const mesh of femalePosingBody\.visibleMeshes\|\|\[\]\)mesh\.visible=false/);
});

test("Task 30 reports progress as each compatible skin is prepared",()=>{
 assert.match(main,/for\(const \[modelIndex,id\] of catalogIds\.entries\(\)\)/);
 assert.ok(main.includes('status.textContent="Preparing "+(creatorSkinModelLabels[id]||id)'));
 assert.match(main,/catalogIds\.entries\(\)/);
 assert.match(main,/modelIndex\+1/);
});

test("Task 30 exposes all compatible skin models as region-specific component options",()=>{
 assert.match(html,/all four Male or all three Female skins/);
 assert.match(html,/Rebuild Skin Component Library/);
 for(const id of ["male:base-male-v1","male:male-figure-study-v1","male:male-anatomy-figure-v1","male:male-by-william-v1","female:base-female-v1","female:free-base-female-v1","female:realistic-female-v1"])assert.ok(html.includes('value="'+id+'"'));
 assert.match(main,/const catalogIds=isFemale\?\["base-female-v1",\.\.\.Object\.keys\(femaleStaticModelSources\)\]/);
 assert.match(main,/modelCreatorSourceModel:id/);
 assert.ok(main.includes('option.value=component+"|"+modelId'));
 assert.match(main,/modelCreatorPlacedComponents\.set\(component,selected\)/);
});


test("Task 30 saves and restores the selected skin model for each assembled body region",()=>{
 assert.match(main,/bodyComponentChoices/);
 assert.match(main,/Object\.fromEntries\(\[\.\.\.modelCreatorPlacedComponents\.entries\(\)\]/);
 assert.match(main,/function applyModelCreatorComponentChoices\(choices\)/);
 assert.match(main,/applyModelCreatorComponentChoices\(profile\.bodyComponentChoices\)/);
 assert.match(main,/modelCreatorComponentKey===desiredKey/);
});

test("Task 30 hides original skin meshes while keeping split component parents renderable",()=>{
 for(const family of ["male","female"]){
  const visible="for(const model of "+family+"StaticModels.values()){model.scene.visible=true;for(const mesh of model.visibleMeshes||[])mesh.visible=false;}";
  assert.equal(main.split(visible).length-1,2,family+" component parent scenes must stay renderable in both startup paths");
 }
 assert.match(main,/part\.visible=false;source\.parent\?\.add\(part\)/);
});
test("Task 30 never restores original source skin meshes over the skeleton when Model Creator cleanup fails",()=>{
 assert.match(main,/function hideModelCreatorSourceSkinMeshes\(\)/);
 assert.match(main,/hide\(malePosingBody\);hide\(femalePosingBody\)/);
 assert.match(main,/for\(const model of maleStaticModels\.values\(\)\)hide\(model\)/);
 assert.match(main,/for\(const model of femaleStaticModels\.values\(\)\)hide\(model\)/);
 assert.match(main,/source\.visible=document\.querySelector\("#model-creator-tab"\)\?\.getAttribute\("aria-selected"\)!=="true"/);
 assert.match(main,/if\(creatorActive\)\{hideModelCreatorSourceSkinMeshes\(\);setStatus\("Model Creator skin library stopped",false\);\}/);
});
test("Task 30 reports the actual failed male skin load without the Male tab's red error state",()=>{
 assert.match(main,/const creatorActive=document\.querySelector\("#model-creator-tab"\)\?\.getAttribute\("aria-selected"\)==="true";\s*setStatus\(creatorActive\?"Model Creator skin library stopped":"Male model failed to load",!creatorActive\)/);
 assert.match(main,/const detail=window\.__optimum3DMale\?\.lastLoadError/);
});
test("Task 30 restores normal Male and Female visibility only after leaving Model Creator",()=>{
 assert.match(main,/syncMaleBodyVisibility\(\);syncFemaleBodyVisibility\(\);\s*\}/);
});


test("Task 30 skips an incompatible skin asset without discarding other successfully split models",()=>{
 const start=main.indexOf("for(const [modelIndex,id] of catalogIds.entries())");
 const end=main.indexOf("const sourceOwners=new Map()",start);
 const build=main.slice(start,end);
 assert.ok(start>=0&&end>start,"The per-model skin build loop must be present.");
 assert.match(build,/try\{/);
 assert.match(build,/failedModels\.push\(\{id,label,reason\}\)/);
 assert.match(build,/modelCreatorComponentMeshes\.delete\(component\)/);
 assert.match(build,/modelCreatorComponentSources=modelCreatorComponentSources/);
 assert.match(build,/Continuing with the other /);
 assert.match(main,/Skipped incompatible skin models:/);
 assert.match(main,/failedModels\.map\(item=>item\.label\+": "\+item\.reason\)/);
});
