# Female skin rebuild — clean rig integration plan

Status: clean source mesh inspected; active loader integration and visual validation pending.

## User requirements
- Average female proportions with A-pose as the starting pose.
- Use the supplied clean rigged female GLB as the skin foundation, not the procedural sphere/Lathe fallback.
- Skin layer contains no underwear or clothing meshes and no pubic hair.
- Include the ears and preserve the face, hands, feet and anatomical proportions.
- Keep the skeleton hidden whenever the Female > Skin view is active.
- Breast size, lift and spacing controls must work independently without distorting the torso or shoulder region.
- Keep the skin model and Parts & Apparel separate.

## Source asset inspection
The supplied female GLB was materialized from the project Library and its glTF JSON inspected:
- glTF 2.0; one 163-joint skin named `base_female_body.rig`.
- Two skinned mesh nodes named `base_female_body` and `base_female_body.high-poly`.
- No clothing/underwear mesh objects and no baked animations.
- Same 163 joint names and ordering as the supplied male base mesh.
- Source material is a single clay-grey PBR placeholder; a skin material/texture treatment is still required.
- The rig includes a detailed head/face hierarchy, finger chains, toe chains and `breast.L/R` joints.

## Verified source-rig hierarchy
- Axial chain: `root → spine05 → spine04 → spine03 → spine02 → spine01 → neck01 → neck02 → neck03 → head`.
- Left arm: `clavicle.L → shoulder01.L → upperarm01.L → upperarm02.L → lowerarm01.L → lowerarm02.L → wrist.L`.
- Right arm: matching `.R` chain.
- Left leg: `pelvis.L → upperleg01.L → upperleg02.L → lowerleg01.L → lowerleg02.L → foot.L`.
- Right leg: matching `.R` chain.
- Breast controls: `breast.L` and `breast.R`, both parented to `spine02`.

## Control-to-rig mapping to implement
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
| Breast size / lift / spacing | `breast.L/R` plus mesh-local scale/offset controls |

This is a verified hierarchy mapping, not a verified rotation-axis mapping. The Editor's pose values must be converted relative to the source joints' rest quaternions and local axes before they are applied.

## Active-code audit
The current active builder in `src/female-skin.js` is still procedural (generated texture, LatheGeometry, spheres and a torso metaball shell). The supplied GLB is not yet used by the active builder. The latest correction limits the fused shell to the torso and shows separate articulated head/limb shells, but it is only an interim fallback and has not passed a fresh screenshot run.

## Release gate
1. Add the supplied GLB at a verified repository asset path.
2. Load both skinned mesh nodes and preserve their original 163-bone skeleton.
3. Retarget Editor pose controls using rest-quaternion-aware conversion.
4. Apply a natural skin material and verify that both base and high-poly layers render without z-fighting.
5. Verify A-pose, neutral, shoulder abduction, elbow flexion, wrist rotation, hip flexion, knee flexion and ankle movement.
6. Confirm no clothing/underwear mesh is rendered in Skin view, no pubic hair is present, and the skeleton is hidden.
7. Validate breast size/lift/spacing controls independently.
8. Review desktop and iPhone-sized screenshots before merge/deployment.

The current procedural model remains the fallback until the clean-mesh integration passes this release gate. No merge or deployment is claimed.


## Source geometry silhouette audit — 2026-12-22

A neutral clay-material front/side/back projection was generated directly from the supplied GLB's largest skinned body primitive. It confirms a full-body, feminine-proportioned mesh in an A-pose-like rest stance, with no garment silhouette. The base primitive contains 63,750 vertices and 96,224 triangles; the separate high-poly node is a small 1,076-vertex / 2,040-triangle detail layer. The GLB contains only the two skinned body nodes and one rig node—no separate clothing or hair nodes—and no embedded texture maps. This supports the requested unclothed skin foundation, but the final skin material and detailed visual review still need to happen in the Editor renderer.


## Procedural fallback screenshot correction — 2026-12-22

The latest browser artifact exposed obvious round bulges at the shoulders/hips and spherical joint caps in the procedural skin fallback. The next isolated correction densifies torso metaball sampling, reduces the shoulder/hip crossbar radii, removes separate elbow/wrist/hip/knee/ankle spheres (the segment shells already overlap at those pivots), and scales down the oversized eye/ear landmarks. The female module cache was advanced through `v33` and then `v34` for the follow-up breast-position refinement. This is a targeted visual correction to the fallback only; it does not replace the clean GLB integration and must be checked in a fresh screenshot before merge.


A second refinement lowers the default breast center and reduces the default volume slightly so the chest details do not crowd the shoulder/neck region. The independent size, lift and spacing controls remain intact. Cache version advanced to `v34`; this still awaits a fresh screenshot.


## Latest screenshot review and v35 geometry refinement — 2026-12-22

The successful browser artifact for the preceding v34 build still showed a visibly segmented/lumpy silhouette: sharp LatheGeometry profile transitions around the arms and legs, an over-wide hip shell, and facial landmarks that read as oversized protrusions. The A-pose/T-pose browser checks and the overall validation workflow completed successfully, but visual quality did not meet the user's target and the change was not considered ready to merge.

The v35 refinement now:
- Interpolates the torso, pelvis, and limb cross-section profiles with THREE.SplineCurve before creating LatheGeometry, reducing hard profile bands.
- Narrows the pelvis shell and reduces limb radii to bring the silhouette closer to average proportions.
- Lowers the default breast group slightly to separate it from the shoulder/neck region.
- Reduces eye, nose, and ear landmark sizes to limit protruding facial details.

A new browser validation run is queued for the v35 code and cache refresh. The previous successful workflow was for v34 and does not validate these latest changes. Do not merge or deploy until fresh front/side/back and articulated-pose screenshots are reviewed; no underwear or clothing geometry is permitted in Skin view.
