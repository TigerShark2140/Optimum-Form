# Optimum 3D Editor

A separate, mobile-first 3D editor with independent Male, Female, and Parts & Apparel workspaces.

## Male and female skeleton workspaces

Both body tabs load editor-specific GLB files generated at build time by extracting only the dedicated `skeleton` hierarchy from the Open Anatomy 3D source models:

- Male: `anatomy-male.glb`
- Female: `anatomy-female.glb`

The editor does not load the retired Optimum Form Original skeleton or its model viewer. The build strips every non-skeleton node and its unused geometry/resources from each source model, producing separate skeleton-only GLBs under this editor. The app loads only those stripped assets and builds its own Three.js articulated hierarchy. Full source GLBs remain in the shared build area for the separate Optimum Form apps and are not copied into the editor asset folder.

Articulation controls cover paired shoulders, elbows, wrists, hips, knees and ankles, plus spine and neck pivots. Neutral reset and starter poses are included. The rig is a functional starting point for future posing and animation, not a medical-grade biomechanical simulation.

## Source and attribution

The Open Anatomy 3D models are licensed CC BY 4.0 and adapted from BodyParts3D (© The Database Center for Life Science), the Human Reference Atlas (HuBMAP) and MakeHuman (CC0). See the [Open Anatomy 3D project](https://github.com/MervinR07/open-anatomy-3d) and its [model attribution](https://github.com/MervinR07/open-anatomy-3d/blob/main/packages/open-anatomy-3d/ATTRIBUTION.md).

## Rebuild rules

- Keep this editor independent from Optimum Form Original and HER; never modify either app as part of editor work.
- Keep the Male and Female workspaces separate while sharing the editor's rig controls.
- Preserve the Parts & Apparel workspace for future interchangeable components.
- Build and validate each milestone before publishing it to the live app.
- The former Model Studio is retired; this editor is a clean project, not a continuation of its application code.
