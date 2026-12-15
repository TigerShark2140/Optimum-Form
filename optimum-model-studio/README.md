# Optimum Model Studio

Standalone, phone-first editor for the actual Original male and HER female body models.

## Current implementation

- Original loads the same three pinned Human Autonomy body layers used by the Original anatomy centre: skin, muscles and skeleton.
- HER loads the same pinned Open Anatomy female GLB used by the HER anatomy viewer, including the current female skin-smoothing and breast-shape treatment.
- The Original model receives the app's blue athletic-brief geometry. HER uses the existing blue briefs skin shader by default, so external anatomy is covered in the editor.
- Uses a locally bundled Three.js runtime, GLTFLoader, OrbitControls, GLTFExporter and the matching Meshopt decoders. The build downloads pinned runtime/model files into the Pages artifact; the app does not depend on a runtime CDN.
- Interactive 3D preview with orbit, zoom, pan, front/side/back/three-quarter views and wireframe.
- Proportion controls deform the actual in-memory vertices across all source layers, not a CSS overlay or whole-object preview scale. Source GLB files remain untouched.
- Includes overall width and height, torso-to-leg ratio, shoulder/chest/waist/hip dimensions, arm and leg length/circumference controls, glute volume, and HER-specific breast volume/projection/spacing/shape controls.
- Local draft persistence, undo/redo, reset group/all, named local versions, source-versus-edited A/B comparison and JSON settings export.
- Explicit approval-gated GLB export. Original exports one ZIP containing separate skin, muscles and skeleton GLBs plus a manifest; HER exports the complete female anatomy GLB. Exports are reloaded and checked before download.
- The model selector keeps Original and HER drafts separate. No model is automatically written into either app.

## Source model audit

| App model | Source | Geometry |
|---|---|---|
| Original skin | Human Autonomy, pinned commit 27581152ce55ea8eec81400953961650d62e21b3 | 1 mesh, 54,438 vertices |
| Original muscles | Same Human Autonomy commit | 1 mesh, 307,419 vertices, 5 primitives |
| Original skeleton | Same Human Autonomy commit | 1 mesh, 190,910 vertices, 3 primitives |
| HER female | open-anatomy-3d version 0.1.0 | 139 nodes, 133 meshes |

The male layers have no morph targets or skin rig; Studio applies consistent vertex-space deformation to all three layers and recalculates normals. The female GLB also has no morph targets or skin rig; Studio converts quantized positions to Float32 before editing, applies the current HER surface treatment, and deforms the aligned anatomy layers together.

HER's female source contains separate breast and internal anatomy meshes. The editor keeps the briefs presentation active; breast controls adjust the visible skin contour. The current HER app reapplies its own briefs material when the edited GLB is integrated.

## Build and validation

From the repository root:

    bash scripts/build-model-studio-assets.sh dist
    node scripts/inspect-studio-glb.mjs dist/assets/anatomy/body-skin.glb dist/assets/anatomy/body-muscles.glb dist/assets/anatomy/body-skeleton.glb dist/assets/anatomy/anatomy-female.glb

GitHub Actions audits the model files, checks JavaScript and shell syntax, and runs a mobile-sized browser smoke test that loads both models, changes real geometry, compares source/edited geometry, saves a version and validates a HER GLB export.

## Still required before production use

- Physical testing on iPhone Safari / Home Screen, including touch rotation, slider responsiveness, file downloads and a re-import into both apps.
- A final Original export/re-import test to verify the Human Autonomy humanBody metadata and _part attributes remain intact.
- Material and surface editing beyond proportions, plus deeper validation of anatomical identifier mapping.
- No changes are automatically merged into Original or HER. App integration remains a separate, tested step.

## Attribution

- Original body layers: BodyParts3D 4.0, adapted and curated by Nirmitee-tech Human Autonomy, pinned to the source commit above. Required credit: “BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.” CC BY 4.0.
- HER female model: Open Anatomy 3D, version 0.1.0; CC BY 4.0. Required credit: “Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); female organs: Human Reference Atlas 3D Reference Organs, HuBMAP (CC BY 4.0); female body: MakeHuman (CC0). Modified by open-anatomy-3d, CC BY 4.0.”
- Both model sets are for education and visualization, not diagnosis.
- Three.js: MIT License.
