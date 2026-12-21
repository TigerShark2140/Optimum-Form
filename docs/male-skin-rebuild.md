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
