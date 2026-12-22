# Male skin rebuild — implementation checklist

Status: clean rebuild approved; source mesh inspected; implementation pending.

## Source mesh
The supplied male Innerscene GLB is a rigged glTF 2.0 full-body mesh with 163 joints. Its joint names and ordering match the supplied female base mesh exactly. The source declares CC0 1.0. It contains no clothing/underwear objects and no baked animations. Its clay-grey material is a placeholder, not a finished skin appearance.

## Build requirements
- Use the clean rigged male mesh as the new skin foundation; do not keep patching the old skin geometry.
- Retain the existing articulated skeleton/pose controls by mapping them to the matching rig.
- Create a natural skin material with realistic shading and texture, preserving masculine anatomy and muscle definition.
- Keep the scalp smooth and bald.
- Keep optional external anatomy disabled on the default model.
- Keep apparel separate, draggable and independent from the skin mesh.
- Ensure the skeleton is hidden when Male > Skin is selected.
- Validate shoulders/axillae, elbows, wrists, hips, knees, ankles, hands and feet through neutral and articulated poses.
- Review phone-sized screenshots before merge or deployment.

## Safety / release gate
The existing male model remains the fallback until the replacement passes visual review. This checklist is not a claim that the new mesh has been integrated or deployed.

## Integration audit — 2026-12-21

The live Editor entry point currently imports `./male-skin-continuous.js?v=35`; it does not import `male-skin.js`. The current male loader builds the male skin from `../assets/anatomy/body-skin.glb` and binds it to the existing male skin skeleton. Therefore the clean-mesh replacement must update the active continuous-skin loader/integration path, not only the older `male-skin.js` module.

The main Editor already exposes diagnostic state for skin sections, skinned vertices, bone count, deformation probes, and current pose. Use these existing probes for regression checks after integration.

Release blockers:
- The supplied clean male GLB is not yet present at a verified repository asset path.
- No code change has yet switched the active loader to that supplied mesh.
- No build or visual pose-validation result has yet been produced for the replacement.

Keep the current implementation available as fallback until the replacement passes the release gate above.


## Supplied clean mesh inspection — 2026-12-21

The original uploaded GLB files were re-opened from the project Library and their glTF JSON chunks inspected directly.

- Both male and female source files contain a 163-joint skin and the same joint-name ordering.
- Each file has a 63,750-vertex primary body primitive plus five smaller body/detail primitives (457, 2,210, 639, 1,195 and 3,444 vertices), plus a separate 1,076-vertex high-poly detail mesh.
- Every listed primitive has POSITION, NORMAL, TEXCOORD_0, JOINTS_0 and WEIGHTS_0 attributes; the base body is already rig-weighted.
- The source material is a single flat clay-grey PBR material and is not a finished skin texture.
- The rig includes named anatomical joints such as pelvis.L/R, upperleg01.L/R, lowerleg01.L/R, foot.L/R, spine01–05, clavicle.L/R, upperarm01.L/R, lowerarm01/L.R, wrist.L/R, neck01–03 and head. It also contains detailed hand, facial and toe joints.
- The source GLBs contain two skinned mesh nodes named base_male_body and base_male_body.high-poly; the high-poly mesh is a separate rigged detail layer, not clothing.

### Integration implication

The source mesh is already skinned to its own 163-bone rig. It should not be rebuilt as static geometry or rebound blindly to the existing Open Anatomy bone order. The correct route is to load the clean GLB as a rigged skin layer, preserve its own bone hierarchy, and explicitly retarget the Editor's shoulder/elbow/wrist/hip/knee/ankle/spine/neck pose controls to named source bones. Keep the current Open Anatomy skeleton view separate and synchronize only the supported pose channels.

The clean GLB files are still Library assets and are not present at a verified repository asset path. The active Editor loader therefore remains unchanged; no integration or deployment is claimed.

## Browser screenshot audit — 2026-12-22

The latest automated editor preview shows the current male skin in neutral and T-pose. The scalp reads as bald and the main body silhouette is substantially smoother than the earlier broken-shell state. Dark shading remains at the shoulder/axilla transitions in the T-pose and must be reviewed against the replacement mesh before approval.

This screenshot is from the existing body-skin.glb-based active loader, not the supplied clean male GLB. It is evidence for the current fallback only; it does not satisfy the clean-mesh rebuild. The replacement remains blocked until the supplied binary is added at a verified repository asset path and the loader is retargeted to its 163-joint rig.


## Retargeting design — 2026-12-22

The Editor's current pose hierarchy is built from anatomical pivots rather than the supplied GLB's bone names. The replacement must retain the source GLB's own 163-bone hierarchy and retarget these control groups by verified source-bone names:

| Editor control group | Candidate source rig chain | Validation required |
|---|---|---|
| Axial spine / torso | `spine01–05` | Confirm segment order and neutral orientation |
| Neck / head | `neck01–03`, `head` | Confirm head pivot and neck bend axis |
| Left/right shoulder | `clavicle.L/R`, `upperarm01.L/R` | Confirm shoulder rotation and clavicle follow |
| Left/right elbow | `lowerarm01.L/R` | Confirm elbow flexion axis |
| Left/right wrist / hand | `wrist.L/R` plus hand/finger joints | Confirm wrist rotation and finger articulation |
| Left/right hip | `pelvis.L/R`, `upperleg01.L/R` | Confirm hip pivot and leg swing |
| Left/right knee | `lowerleg01.L/R` | Confirm knee flexion axis |
| Left/right ankle / foot | `foot.L/R` plus toe joints | Confirm ankle pivot and toe follow |

This is a retargeting plan, not a verified mapping. Before integration, inspect the source node hierarchy and rest transforms, then test neutral, A/T-pose, shoulder abduction, elbow flexion, hip flexion, knee flexion and ankle movement. The Editor's existing Open Anatomy skeleton remains a separate visual layer; the clean skinned mesh must animate on its own source rig.


## Verified source-rig hierarchy — 2026-12-22

The supplied female GLB was materialized from the project Library and its actual glTF node-parent hierarchy inspected. The male and female source assets were previously confirmed to share the same 163-joint names and ordering, so these names are the common retargeting contract. The hierarchy below is verified in the female file; the male binary still needs to be restored to this working session for an independent hash/hierarchy check.

- Axial chain: `root → spine05 → spine04 → spine03 → spine02 → spine01 → neck01 → neck02 → neck03 → head`.
- Left arm: `clavicle.L → shoulder01.L → upperarm01.L → upperarm02.L → lowerarm01.L → lowerarm02.L → wrist.L`.
- Right arm: matching `.R` chain.
- Left leg: `pelvis.L → upperleg01.L → upperleg02.L → lowerleg01.L → lowerleg02.L → foot.L`.
- Right leg: matching `.R` chain.
- The source also contains `breast.L` and `breast.R`, parented to `spine02`, plus detailed finger and toe chains.

### Control-to-rig mapping to implement

| Editor control | Source rig target |
|---|---|
| Torso / spine bend | `spine05–spine01` distributed by segment |
| Neck bend / head | `neck01–03` / `head` |
| Shoulder raise / rotate | `clavicle.L/R` + `shoulder01.L/R` |
| Upper arm | `upperarm01/02.L/R` |
| Elbow flex | `lowerarm01.L/R` |
| Forearm twist / wrist | `lowerarm02.L/R` / `wrist.L/R` |
| Hip / thigh | `pelvis.L/R` / `upperleg01/02.L/R` |
| Knee flex | `lowerleg01.L/R` |
| Ankle / foot | `lowerleg02.L/R` / `foot.L/R` |

This mapping is now based on real source node names and parent relationships, but the actual rotation axes and angle signs still require pose-by-pose validation. Do not apply the Editor's Euler values directly until each source joint's rest quaternion and local axis have been accounted for.


## Latest editor screenshot check — 2026-12-22

A fresh browser artifact from the latest male branch validation includes neutral, T-pose, elbow-pose and knee-pose skin views. The male body reads smoothly and the bald head is preserved; a small dark shoulder/axilla transition remains visible and is still a review item. The same run passed JavaScript syntax, smoke tests, and the articulated male/female editor browser checks. The separate static release-artifact validation step failed in the broader anatomy release validation, so the workflow as a whole is not green. No clean male GLB integration or deployment is claimed.


## Recovered male source asset verification — 2026-12-22

The original `male-base-mesh-base_male.glb` has been located again in the project Library and materialized for binary inspection. The recovered file is 4,498,248 bytes (SHA-256 `86c7cdfa989924b45e2e5110c131a4a4e6251ceb4e71246be68e468f3a32ca86`), with 166 nodes, one 163-joint skin, and the two expected skinned body nodes (`base_male_body` and `base_male_body.high-poly`). Its ordered joint-name hash exactly matches the inspected female source asset, with zero joint-order mismatches. This removes the missing-source-file blocker for further local inspection. The binary is not yet committed at a repository asset path, and the active loader has not yet been switched; no clean-mesh integration or deployment is claimed.


## Latest complete browser validation — 2026-12-22

The latest male-branch workflow (run 50943992851) completed successfully. JavaScript module syntax, smoke tests, static release-artifact validation, articulated male/female editor browser checks, Parts & Apparel browser checks, and the phone-sized six-layer anatomy browser checks all passed. The workflow uploaded fresh male neutral, elbow-pose and knee-pose screenshots.

Visual review of those screenshots confirms the bald scalp and overall body silhouette remain intact, and the elbow/knee pose checks complete without a browser failure. The remaining visible defect is dark geometry/shading at the shoulder/axilla transition; it is still not acceptable to call the male skin visually finished. The clean supplied male GLB is still not integrated at a repository asset path or wired into the active loader, so this successful workflow validates the current editor/fallback path—not the clean-mesh rebuild. Keep PR #195 draft and do not merge/deploy as the completed replacement.
