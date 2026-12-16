# Optimum Model Studio

Standalone, phone-first editor for the actual Original male and HER female body models.

## Current implementation

- Original loads the male skin model from Open Anatomy 3D v0.1.0, matching the source family used by HER. The Studio edits its detailed skin surface; internal anatomy systems are excluded from this body editor.
- The male skin surface is prepared with a neutralized groin contour. Optional external anatomy and pubic hair are separate, independently selectable overlays; neither is embedded in the appearance attachment group.
- HER loads the same pinned Open Anatomy female GLB used by the HER anatomy viewer. Studio applies the current HER skin-smoothing and breast-shape pass after each edit for preview; the HER export writes edited raw geometry so the existing HER viewer applies that surface pass once when it loads the model.
- The Original model receives the app's blue athletic-brief geometry. Its isolated Male Appearance panel provides six procedural hairstyles, six facial-hair presets, six eye colours, six skin-tone presets, a pubic-hair toggle, and six external-anatomy size/shape presets. External anatomy and pubic hair are visible only in Naked Skin mode. Original export includes a separately validated appearance-overlay GLB in the ZIP; app-side integration remains a separate change. HER uses the existing blue briefs skin shader by default, so external anatomy is covered in the editor.
- Uses a locally bundled Three.js runtime, GLTFLoader, OrbitControls, GLTFExporter and the matching Meshopt decoders. The build downloads pinned runtime/model files into the Pages artifact; the app does not depend on a runtime CDN.
- Interactive 3D preview with orbit, zoom, pan, front/side/back/three-quarter views and wireframe.
- Proportion controls deform the actual in-memory vertices of the active skin mesh, not a CSS overlay or whole-object preview scale. Source GLB files remain untouched.
- Includes overall width and height, torso-to-leg ratio, shoulder/chest/waist/hip dimensions, arm and leg length/circumference controls, glute volume, and HER-specific breast volume/projection/spacing/shape controls. Male appearance settings are stored with the Original draft and remain independent of HER.
- Local draft persistence, undo/redo, reset group/all, named local versions, source-versus-edited A/B comparison and JSON settings export.
- Explicit approval-gated GLB export. Original exports one ZIP containing the detailed male skin GLB, a separate male-appearance overlay GLB, and a manifest; HER exports the complete female anatomy GLB. Exports are reloaded and checked before download.
- The model selector keeps Original and HER drafts separate. No model is automatically written into either app.

## Source model audit

| App model | Source | Geometry |
|---|---|---|
| Original male skin | Open Anatomy 3D v0.1.0 | 1 detailed skin mesh, 20,846 vertices |
| HER female | open-anatomy-3d version 0.1.0 | 139 nodes, 133 meshes |

The male skin mesh has no morph targets or skin rig; Studio applies consistent vertex-space deformation and recalculates normals. The female GLB also has no morph targets or skin rig; Studio converts quantized positions to Float32 before editing, applies the current HER surface treatment, and deforms the aligned anatomy layers together.

The Studio exports only the edited male skin surface and its independent appearance overlay. It does not replace the Original app's muscle, skeleton, fat, or tendon layers; app integration remains a separate project with its own compatibility checks.

HER's female source contains separate breast and internal anatomy meshes. The editor keeps the blue briefs presentation active and retains the current pink areola/nipple shading; breast controls adjust the visible skin contour. The exported GLB does not bake the preview-only surface-smoothing pass, preventing it from being applied twice. The HER app reapplies its own briefs and skin materials on integration.

## Build and validation

From the repository root:

    bash scripts/build-model-studio-assets.sh dist
    node scripts/inspect-studio-glb.mjs dist/assets/anatomy/body-skin.glb dist/assets/anatomy/body-muscles.glb dist/assets/anatomy/body-skeleton.glb dist/assets/anatomy/anatomy-female.glb

GitHub Actions audits the model files, checks JavaScript and shell syntax, and runs a mobile-sized browser smoke test that loads both models, changes real geometry, compares source/edited geometry, saves a version and validates a HER GLB export.

## Still required before production use

- Physical testing on iPhone Safari / Home Screen, including touch rotation, slider responsiveness, file downloads and a re-import into both apps.
- A final Original export/re-import test to verify the new Open Anatomy skin metadata and _part attributes remain intact.
- Material and surface editing beyond proportions, plus deeper validation of anatomical identifier mapping.
- No changes are automatically merged into Original or HER. App integration remains a separate, tested step.

## Attribution

- Original male skin: Open Anatomy 3D v0.1.0, adapted from BodyParts3D (© DBCLS, CC BY 4.0) and MakeHuman (CC0). Required credit: “Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); male body: MakeHuman (CC0). Modified by open-anatomy-3d”, CC BY 4.0.
- HER female model: Open Anatomy 3D, version 0.1.0; CC BY 4.0. Required credit: “Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); female organs: Human Reference Atlas 3D Reference Organs, HuBMAP (CC BY 4.0); female body: MakeHuman (CC0). Modified by open-anatomy-3d, CC BY 4.0.”
- Both model sets are for education and visualization, not diagnosis.
- Three.js: MIT License.


## Isolated phone preview

The candidate build is published separately at `/optimum-model-studio-preview/` while the production app and production Studio are built from `main`. This preview is for iPhone Safari / Home Screen testing only. Do not import its exports into Original or HER until the physical-device checks above are complete.
