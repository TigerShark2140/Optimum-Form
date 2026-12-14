# Five-Layer Anatomy prototype

This isolated route is the first replacement candidate for the failing atlas viewer. It is Original-only and uses the coordinated adult male BodyParts3D reference model from the Human Autonomy project.

## Layers
1. Outer body / skin — regional skin meshes from BodyParts3D 4.0, including the external male genital skin.
2. Subcutaneous fat — an illustrative inset copy of the skin surface, scaled slightly inward (about 6 mm at the outer dimensions). This is not a donor-segmented fat dataset.
3. Muscles — the source's deep and superficial skeletal muscle meshes.
4. Tendons & supporting tissues — 43 named structures from the Human Atlas 3D connective-tissue layer, including tendons, ligaments, fascia, retinacula and interosseous membranes. The source marks some structures as schematic reconstructions; these are identified when selected. This is broader connective-tissue coverage, not a complete tendon-only inventory.
5. Skeleton — bones, cartilage, discs and teeth from the source skeleton layer.

The source contains a neutral groin stand-in as well as separate external genital skin and pubic hair. This viewer hides the neutral stand-in, shows the external genital skin, and hides pubic hair by default so the anatomy remains unobstructed. No internal reproductive organs, other organs, blood vessels, or nervous-system layers are loaded.

## Controls
Drag to rotate, pinch/scroll to zoom, two-finger drag to pan, front/back/side/three-quarter camera presets, auto-rotation, reset, and exploded layer comparison. Tap a visible structure to show its anatomical name.

## Source and licensing
The male skin, muscles and skeleton GLBs and their part metadata are adapted from BodyParts3D 4.0 by Nirmitee-tech's Human Autonomy project. The additional connective-tissue layer is adapted from Human Atlas 3D by Zihan Wang, using BodyParts3D and HuBMAP-derived source data. Both adapted datasets are distributed under CC BY 4.0. See ATTRIBUTION.md.

## Validation gate
This route is a prototype and must pass automated asset checks, browser loading checks, and a real iPhone Safari / Home Screen test before it replaces any existing viewer. The current viewer remains untouched until then. The female HER model is out of scope for this branch.