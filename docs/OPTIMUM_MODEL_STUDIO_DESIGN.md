# Optimum Model Studio — Initial App Design

Status: implementation in progress on a clean release branch. The standalone Studio interface, local editing workflow and source-model loaders are implemented; Original and HER app runtime code remain untouched.

## Purpose
A standalone, offline-first 3D model editor for preparing the male model used by Optimum Form Original and the female model used by Optimum Form HER. Studio is a model-authoring tool only; it does not replace either fitness app or its anatomy/recovery logic.

## Design principles
- Phone-first, usable on iPhone Safari and as a Home Screen web app.
- Dark neutral workspace with a restrained blue accent; clear male/female model identity.
- Keep the 3D preview dominant; place editing controls below it or in a collapsible drawer so they never cover the model.
- Non-destructive editing: preserve a source model and save named versions.
- Offline-first; no accounts, tracking, ads, or cloud dependency.
- Never export into Original or HER automatically. Export is an explicit, separate step after approval.

## Main workspace
1. Top bar: Optimum Model Studio, model selector (Original / HER), project/version name, save status, undo and redo.
2. 3D viewport: large rotatable model; front, back, left, right and three-quarter camera presets; pinch zoom; pan; reset view; optional wireframe overlay and side-by-side before/after comparison.
3. Editing drawer below the viewport: grouped proportion controls, with numeric values and reset-to-source per control.
4. Bottom navigation: Model, Proportions, Materials, Compare, Export.

## Proportion groups
- Overall: height, overall scale, torso-to-leg ratio, body width.
- Torso: shoulder width, chest width/depth, rib-cage width, waist width/depth.
- Pelvis: hip width, pelvic depth, gluteal volume.
- Arms: upper-arm length, forearm length, upper-arm and forearm circumference.
- Legs: thigh length, lower-leg length, thigh and calf circumference.
- Female model: breast volume, projection, spacing and shape as separate controls; preserve a natural connected chest surface.
- Muscle definition and body-composition controls are separate from base skeletal proportions.

Each control must affect real mesh geometry or a supported morph target, not merely scale the whole object or apply a visual overlay. The editor should show the affected region and warn when a change could distort joints, skin, or anatomical alignment.

## Model handling
- Original uses the pinned Human Autonomy BodyParts3D skin, muscle and skeleton GLBs. HER uses the pinned Open Anatomy female GLB plus the current HER surface-smoothing and briefs presentation.
- Keep the imported source untouched as the reset baseline; apply edits to in-memory copies only.
- The models have no supported morph targets or skin rig. Studio uses consistent vertex-space deformation across the aligned layers and recalculates normals.
- Original exports a ZIP containing separate skin, muscle and skeleton GLBs plus a manifest. HER exports one complete female anatomy GLB. Both exports are reloaded and validated before download.
- HER preview applies the current surface-smoothing pass after proportion edits. Its export omits that preview pass and writes the edited raw geometry so the existing HER viewer applies smoothing exactly once on load.
- Original's fat layer is regenerated from updated skin; its separate tendon/connective-tissue layer is re-registered to the exported skeleton by the existing viewer and must be visually checked during integration.
- Determine whether each model has a compatible rig, blend shapes/morph targets, UVs, material slots and anatomical part identifiers before choosing the editing method.
- If topology changes, record a mapping plan for muscle, tendon, bone and region identifiers. Do not claim anatomy selection compatibility until tested.

## Saving and export
- Save editable project settings separately from the source mesh.
- Support named checkpoints and restore/duplicate.
- Export a preview package first; validate mesh integrity, scale, orientation, normals, UVs, materials, rigging and part identifiers.
- Provide separate export targets for Original and HER. Never overwrite their production assets directly.
- Require visual approval and an integration test before any app receives a replacement model.

## Build sequence
1. Screen layout and phone-first controls implemented.
2. Actual Original and HER source models audited and loaded.
3. Live proportion deformation, comparison, undo/redo and local named versions implemented.
4. Original ZIP and HER GLB export paths implemented with re-import validation.
5. Automated mobile-browser validation in progress; physical iPhone Safari/Home Screen acceptance remains required.
6. Only after approval, test exported models in staging copies of Original and HER; never replace production assets automatically.

## First-screen layout sketch

```text
┌─────────────────────────────────────────┐
│ OPTIMUM MODEL STUDIO       SAVE  ↶  ↷   │
│ [ ORIGINAL / HER ]       Model: Draft 1 │
├─────────────────────────────────────────┤
│                                         │
│              3D VIEWPORT                │
│         [rotatable full model]          │
│                                         │
│ [Front] [Side] [Back] [¾] [Wireframe]   │
│                                         │
├─────────────────────────────────────────┤
│ EDIT MODEL                              │
│ [Overall] [Torso] [Arms] [Legs] [Detail]│
│                                         │
│ Shoulder width       ─────●────  50     │
│ Chest depth          ────●─────  45     │
│ Waist width          ──────●───  60     │
│ [Reset group]          [Undo change]    │
├─────────────────────────────────────────┤
│ Model   Proportions   Compare   Export  │
└─────────────────────────────────────────┘
```

The values in this sketch are illustrative placeholders, not measurements or model settings.
