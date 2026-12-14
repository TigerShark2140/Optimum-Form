# Six-Layer Anatomy viewer

This route is integrated into Optimum Form Original. It uses the coordinated adult male BodyParts3D reference model from the Human Autonomy project; the separate HER anatomy model remains out of scope.

## Layers
1. Outer body / skin — regional skin meshes from BodyParts3D 4.0, including the external male genital skin.
2. Subcutaneous fat — an illustrative inset copy of the skin surface, scaled slightly inward (about 6 mm at the outer dimensions). This is not a donor-segmented fat dataset.
3. Muscles — the source's deep and superficial skeletal muscle meshes.
4. Tendons & supporting tissues — 43 named structures from Human Atlas 3D plus up to 418 additional connective structures from 15 Z-Anatomy-derived full-body chunks. The supplemental set includes tendons, ligaments, fasciae, aponeuroses, retinacula and membranes; 18 structures cover the pelvis and groin, including the inguinal ligaments. Duplicate structures are skipped, and the added geometry is registered to the existing skeleton using twelve shared bone landmarks. Some original Human Atlas structures are schematic reconstructions; these are identified when selected. This is broad connective-tissue coverage, not a complete tendon-only inventory.
5. Skeleton — bones, cartilage, discs and teeth from the source skeleton layer.

The source contains a neutral groin stand-in as well as separate external genital skin and pubic hair. This viewer hides the neutral stand-in, shows the external genital skin, and hides pubic hair by default so the anatomy remains unobstructed. No internal reproductive organs, other organs, blood vessels, or nervous-system layers are loaded.

## Controls
Drag to rotate, pinch/scroll to zoom, two-finger drag to pan, front/back/side/three-quarter camera presets, auto-rotation, reset, and exploded layer comparison. Tap a visible structure to show its anatomical name.

## Source and licensing
The male skin, muscles and skeleton GLBs and their part metadata are adapted from BodyParts3D 4.0 by Nirmitee-tech's Human Autonomy project. The original connective-tissue layer is adapted from Human Atlas 3D by Zihan Wang, using BodyParts3D source geometry and selected project-generated schematic reconstructions (CC BY 4.0). The supplemental full-body connective meshes are adapted from Z-Anatomy, via the Svitylo 3D Anatomy Atlas data release (CC BY-SA 4.0). The supplemental release is marked preview upstream and remains subject to visual and alignment review. See ATTRIBUTION.md.

## Validation gate
Changes to this route must pass automated asset checks, browser loading checks, and a real iPhone Safari / Home Screen test before release. This anatomy viewer is Original-only; the female HER model is out of scope for this branch.