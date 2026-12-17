# Male model rebuild — rigged base specification

This branch is a clean, isolated rebuild candidate. It must not be merged into production or deployed until visual and browser validation passes.

## Base body
- Generate a new male body procedurally; do not load the legacy male GLB.
- The base is a complete, closed skin surface with no embedded eyes, hair, genital anatomy, or pubic hair.
- Initial appearance is bald with a neutral, intact pelvic surface and **No Genitalia** selected.
- Removing any optional feature must reveal the intact base surface, never a hole or a deleted section of the body.

## Skeletal attachment architecture
- Eyes and hairstyles attach to dedicated anchors parented to the skull/head bone.
- Optional external anatomy and pubic hair attach to separate anchors parented to the pelvis bone.
- Each attachment has its own group and visibility/state; pubic hair is not part of genital geometry.
- Anchors are defined in bone-local coordinates and must follow the relevant bone during posing.
- Attachment surfaces need fitted transition geometry; simple surface intersections are not accepted as proof of a seamless fit.

## Posing
- Build a hierarchical rig with head/neck, spine, shoulders, upper arms, forearms, hands, pelvis, thighs, shins, and feet.
- Support preset poses first (neutral standing, A-pose, arms raised, seated, kneeling), then manual joint controls.
- The skin must be skinned to the rig; moving a bone must deform the body, not merely move an invisible control or attachment.
- Clothing and all attachment groups must follow the same rig.

## Validation gates
1. Procedural base loads without the legacy male GLB.
2. Neutral pelvic surface remains complete with No Genitalia selected.
3. All selectable features are independent and attached to the correct skull/pelvis anchors.
4. Front, side, and rear views show no floating, clipping, holes, dark seams, or broken silhouettes.
5. Pose changes deform the skin and preserve attachment alignment.
6. Reset Pose restores the neutral stance without changing appearance selections.
7. Run the mobile browser test and visually inspect captured screenshots before requesting a phone test.

## Isolation
- Work only on `rebuild/male-rigged-base-from-scratch`.
- Keep Original production and HER unchanged.
- Keep the candidate draft-only until the user has tested and approved it.
