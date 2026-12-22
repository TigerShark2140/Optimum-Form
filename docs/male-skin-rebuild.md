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
