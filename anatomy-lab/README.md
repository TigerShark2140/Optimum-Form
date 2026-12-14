# Optimum Form Anatomy Atlas prototype

This is a self-contained, offline-capable anatomy viewer prototype embedded in Optimum Form. It is kept separate from the existing anatomy viewer so the current app remains available during evaluation.

## Model source

- Upstream project: https://github.com/wangzh12023/human-atlas-3d
- Pinned source revision: `ac98eee25c9aa04eaebefe737aa7ed72be5c5275`
- Runtime: Three.js WebGL 2, meshoptimizer-compressed geometry
- Inventory: 2,298 selectable structures across 15 systems; approximately 15.3 MiB of model chunks.
- Anatomical data licence: CC BY 4.0. Code licence: MIT. See [ATTRIBUTION.md](./ATTRIBUTION.md) and [DATA-LICENSE.txt](./DATA-LICENSE.txt).

The build downloads the model chunks from the pinned upstream revision into the static release artifact. The model is loaded only when the Anatomy Atlas screen is opened; the service worker caches the chunks after download for later offline use.

## Required interaction

- Opens with the complete body surface and sex-specific external anatomy visible.
- Quick presets: Body surface, Muscles, Skeleton, Organs, and All layers.
- Every model piece can be selected and inspected.
- Systems can be independently shown or hidden.
- Male and female models can be switched for comparison in this prototype.
- Orbit, zoom, pan, region close-ups, search, and exploded views are retained from the upstream viewer.

## Anatomy coverage and known limitations

The source inventory includes male external-genital structures (including penis structures and scrotum), female external-genital structures (mons pubis, clitoris, labia majora/minora, vestibular bulbs and greater vestibular glands), and internal reproductive structures.

Important: the upstream project labels some reconstructed structures as schematic. In particular, the scrotum and several female external-genital structures are procedural/schematic reconstructions rather than direct scan-derived meshes. The female body is a registered/morphed presentation assembled from BodyParts3D and Human Reference Atlas sources; it is not a single unmodified female scan. The inspector's schematic label and this note must remain visible. This prototype is for educational visualization and user testing, not clinical use.

The model is a promising live-test candidate, not yet the final approved anatomy asset. We will compare the visual anatomy, external anatomy visibility, iPhone performance, and layer behaviour before replacing the existing viewer elsewhere in the app.
