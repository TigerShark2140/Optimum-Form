# Skin Mesh Model X — isolated experiment

## Workspace
- Repository: TigerShark2140/Optimum-Form
- Base: feature/optimum-model-studio
- Experiment branch: experiment/skin-mesh-model-x
- Scope: previous Optimum Model Studio only.
- This branch is not the new Optimum 3D Editor and must not be merged into main, Original, or HER.

## Source mesh identity
- Existing selector label: Model 2 in Optimum-3D-Editor-2.0.
- Source file: optimum-3d-editor/src/male_figure_study__base_mesh.glb
- Source blob SHA: d6e245a54de10d0ce3998bdce1408ab2ea04081f
- Source title: Male Figure Study / Base Mesh
- GLB asset metadata reports 8 meshes, 15 nodes, 0 skins, 0 animations.
- Body-related mesh objects: body_lambert2_0 and body_lambert3_0; separate facial meshes include jaw, gums, and eyes.
- The source file is not modified by this experiment.

## Clean rebuild rules
- Use the source geometry only as the starting mesh.
- Do not reuse an existing skeleton, joint hierarchy, skin weights, animation, or prior deformation fixes.
- Create new rigging and weights independently.
- First milestone: isolate and inspect the forearm/elbow region.
- Test separate rounded caps and overlapping independent skin sections around a recessed elbow pivot.
- Do not fuse the caps or share deformation weights between the two skin sections.
- Keep Model X separate from the source Model 2.

## License checkpoint
The GLB metadata identifies the source as Sketchfab asset “Male Figure Study / Base Mesh” by Ghalban, licensed CC BY-NC-SA 4.0. Private internal experimentation must retain attribution and license records. Do not publish, commercially distribute, or integrate a derivative into a paid product without confirming the license permits the intended use or obtaining permission from the rights holder.

## Status
- Branch created from the previous Model Studio branch.
- Source file identity and no-rig/no-animation structure verified.
- No source assets or production application files have been changed.
- No deployment has been made.
