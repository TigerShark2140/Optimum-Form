# Optimum 3D Editor

A separate, mobile-first 3D editor with independent Male, Female, and Parts & Apparel workspaces.

## Male skeleton milestone

The Male workspace now loads the **same BodyParts3D 4.0 skeletal layer used by Optimum Form Original**, from the pinned Human Autonomy asset source. It does not reuse Original's viewer UI or application loader. The editor extracts the named bone parts from the source layer and places them in a hierarchical Three.js rig.

Articulation controls cover paired shoulders, elbows, wrists, hips, knees and ankles, plus spine and neck pivots. Neutral reset and starter poses are included. The hierarchy is intended as the foundation for future animation; it is not a medical-grade biomechanical simulation.

## Source and attribution

“BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.” The male skeletal GLB and part metadata are adapted from Nirmitee-tech Human Autonomy, pinned to commit `27581152ce55ea8eec81400953961650d62e21b3`. See [Human Autonomy source](https://github.com/Nirmitee-tech/human-autonomy/tree/27581152ce55ea8eec81400953961650d62e21b3/packages/human-body) and [BodyParts3D licence](https://creativecommons.org/licenses/by/4.0/).

## Rebuild rules

- Keep this editor independent from Optimum Form Original and HER; never modify either app as part of editor work.
- Reuse the approved anatomical source data where requested, but keep the editor's loader, rig, UI and controls independently implemented.
- Preserve the Female and Parts & Apparel workspaces while the Male model is developed.
- Build and validate each milestone before publishing it to the live app.
- The former Model Studio is retired; this editor is a clean project, not a continuation of its application code.
