# Optimum Model Studio

Standalone, phone-first editor for the male Original and female HER anatomy models.

## Current implementation

- Loads the same pinned male and female GLB source models used by the anatomy prototype build.
- Uses a locally bundled Three.js runtime, GLTFLoader, OrbitControls and Meshopt decoder. The build downloads the pinned runtime files into the Pages artifact; the app does not depend on a runtime CDN.
- Interactive 3D preview with orbit, zoom, pan, front/side/back/three-quarter views and wireframe.
- Proportion controls deform the actual in-memory mesh vertices, not a CSS overlay or whole-object preview scale. Source GLB files remain unchanged.
- Includes overall width and height, torso-to-leg ratio, shoulder/chest/waist/hip dimensions, arm and leg length/circumference controls, glute volume, and HER-specific breast volume/projection/spacing/shape controls.
- Local draft persistence, undo/redo, reset group/all, named local versions and JSON settings export.
- The model selector keeps Original and HER drafts separate.
- A root-scope service worker caches requested Studio files and model assets after first successful download.

## Source model audit

Pinned model package: open-anatomy-3d version 0.1.0.

| Model | GLB size | Nodes | Meshes | Morph targets | Skin rigs |
|---|---:|---:|---:|---:|---:|
| Original male | 7.6 MB | 134 | 128 | 0 | 0 |
| HER female | 8.1 MB | 139 | 133 | 0 | 0 |

The source has named layer groups including skin, skeleton, muscles, organs, vessels and nerves. The skin surface is a dedicated mesh in each model. Since these GLBs do not include a rig or morph targets, Studio uses controlled vertex-space deformation and recalculates normals. Quantized source position attributes are converted to Float32 before editing to prevent integer overflow or destructive writes.

The female model has separate breast meshes in its organs group; the visible outer breast contour is part of the skin surface. HER breast controls currently deform the visible skin contour. Layer-specific breast tissue alignment still needs a dedicated validation pass before those layers are exposed for editing/export.

## Build and validation

From the repository root:

```sh
bash scripts/build-model-studio-assets.sh dist
node scripts/inspect-studio-glb.mjs dist/assets/anatomy/anatomy-male.glb dist/assets/anatomy/anatomy-female.glb
```

GitHub Actions runs the asset download, GLB structure audit, JavaScript syntax checks and the repository smoke-test suite on this feature branch.

## Not ready for production export yet

- A/B comparison toggles between the untouched source geometry and the edited geometry in the same 3D viewport and camera angle.
- Explicit approval-gated GLB export is enabled. The exported file is reloaded and checked for all six layer groups, retained named structure identifiers, valid position/normal attributes and a minimum anatomy mesh count before download. Settings JSON export is also available.
- Materials, fat-layer editing, muscle-definition editing and anatomical identifier mapping need further work.
- Physical testing on iPhone Safari / Home Screen is still required, including a real export and re-import test.
- No Studio model is automatically written into Original or HER. Integration remains a separate approval and validation step.

## Attribution

- Anatomical models: Open Anatomy 3D, CC BY 4.0. See the upstream package and its attribution materials.
- Three.js: MIT License.
