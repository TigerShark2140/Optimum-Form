# Independent Phased Skin Architecture

## Purpose

Replace joint-edge-to-joint-edge skin joins with independently deforming, deliberately overlength skin shells. Each shell follows only its assigned skeletal segment. At a joint, its hidden end extends past the nominal joint plane and into the neighbouring shell's volume. The two shells may geometrically intersect; neither shell may deform, translate, or change weights because of the other shell.

This is a geometric overlap strategy, not a physics simulation and not literal time/space phasing.

## Required shell ownership

- torso/head: axial torso, neck, and head bones only
- upper arm: that side's shoulder and elbow bones only
- forearm: that side's elbow and wrist bones only
- hand: that side's wrist/hand bones only
- thigh: that side's hip and knee bones only
- lower leg: that side's knee and ankle bones only
- foot: that side's ankle/foot bones only

Keep the existing sensitive-part exclusions and the complete neutral pelvic skin base. The skeleton must remain entirely inside the skin in neutral pose.

## Joint overlap construction

1. Keep the imported anatomical skin section as the visible outer shell.
2. At each open segment boundary, identify the paired inner/outer contour loops that describe the shell wall thickness.
3. Extend the segment boundary into the adjacent joint volume along the segment's own bone axis. Use a tunable overlap length per joint, initially 8–12% of the segment length, with a small absolute minimum to prevent a zero-length extension.
4. Bridge the original contour pair to the translated contour pair, creating a short annular sleeve wall. Do not cap across the centre of the limb: the neighbouring segment must be able to pass through the sleeve opening.
5. Bind every generated sleeve vertex exclusively to the owning segment's permitted endpoint bone(s). Do not copy weights from or blend toward the neighbouring shell.
6. Keep the overlap hidden inside the neighbouring shell at neutral pose. At extreme poses, the extended sleeve supplies additional skin coverage without pulling on the neighbouring shell.
7. Disable/avoid inter-shell collision response. Normal depth testing remains enabled; use geometry placement and overlap to avoid visible z-fighting, not a global depth-write workaround.

## Important distinction

The current male skin builder already separates sections and rejects cross-section bone influences, but its current paired-loop closure creates closed end caps at the segment boundaries. Closed caps alone are not the requested surplus overlap. Replace limb endpoint caps with open-centre, overlength annular sleeves. Keep the torso's curved pelvic-base closure because it is a different broad opening, not a limb joint.

## Acceptance tests

- Every required skin section remains independently toggleable.
- Every section uses only its explicitly assigned bones.
- Every articulated limb endpoint reports a positive measured overlap length in the direction of the adjacent joint.
- The overlap sleeve remains open through its centre and has no flat disk occluding the neighbouring segment.
- No shell reads or modifies another shell's transforms, geometry, normals, or skin weights.
- Inspect neutral, T-pose, arms-forward, arms-raised, bent elbows, hip flexion, knee flexion, and ankle articulation.
- At every tested pose: no exposed bone, no visible hole, no detached-looking limb, no protruding pelvis bone, and no obvious z-fighting or dark seam.
- Test the published phone-sized editor after the automated browser tests pass. Do not mark the editor ready merely because the deployment workflow succeeds.
