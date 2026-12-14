# Five-Layer Anatomy — attribution and licence

## Anatomical model data
The male skin, muscle/tendon and skeleton meshes, and their part-to-mesh mapping, are from **BodyParts3D 4.0**, adapted and curated by the **Nirmitee-tech Human Autonomy** project.

Required credit: “BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.”

- Adapted source: https://github.com/Nirmitee-tech/human-autonomy/tree/27581152ce55ea8eec81400953961650d62e21b3/packages/human-body
- Upstream attribution and change notes: packages/human-body/ATTRIBUTION.md
- BodyParts3D licence information: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- Licence: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/

The upstream adaptation changes units and axes to metres with Y up, places the body with its soles on the floor, simplifies and quantizes meshes, merges each anatomical layer into chunked meshes, and supplies FMA part IDs and per-vertex part mappings. Its skin layer is divided into regional parts. The external male genital skin and pubic hair are separate sensitive parts; a neutral groin stand-in is included in the source model but is hidden by this viewer. External genital skin is shown, while pubic hair is hidden by default so the anatomy remains unobstructed.

## Additional connective-tissue data
The separate supporting-tissue layer uses the `02_ligaments.bin` chunk and corresponding `manifest.json` from **Human Atlas 3D** by Zihan Wang, pinned to commit `ac98eee25c9aa04eaebefe737aa7ed72be5c5275`.

- Source: https://github.com/wangzh12023/human-atlas-3d
- Source data and adaptation licence: Creative Commons Attribution 4.0 International (CC BY 4.0), as documented by the upstream project.
- The viewer selects 43 named structures from this chunk: tendons, ligaments, fascia, retinacula, interosseous membranes, the iliotibial tract and linea alba.
- The upstream manifest marks 24 of these structures as procedural (`k: "proc"`) schematic reconstructions. They are retained as educational illustrations and identified as schematic when selected; they are not presented as source scans.
- Coordinates are converted from millimetres to metres and calibrated against shared FMA tendon landmarks in the Human Autonomy male model before rendering. The alignment is derived from multiple matching structure bounds rather than an arbitrary visual offset. Original structure names and source/procedural status are retained.

Required credit: “Human Atlas 3D by Zihan Wang, © 2026, adapted from BodyParts3D, © The Database Center for Life Science. Includes project-generated schematic connective-tissue reconstructions. CC BY 4.0.”

Licence: https://creativecommons.org/licenses/by/4.0/

## What this viewer uses
Only the male skin, muscles, and skeleton GLBs are loaded from Human Autonomy. The additional 02_ligaments chunk is loaded from Human Atlas 3D. The original muscle part table identifies only five tendon structures; the separate supporting-tissue layer supplements those with 43 connective-tissue structures. This is not a complete tendon-only inventory. No organs, arteries, veins, or nerves are displayed by this route.

The fat layer is a new illustrative inset copy of the skin surface, scaled slightly inward (about 6 mm at the outer dimensions). It is not a segmented adipose-tissue scan and must not be presented as a measured anatomical fat distribution.

The viewer's layer extraction and display code is independently implemented for this app; the Human Autonomy package's application code is not copied. The combined data adaptation remains attributed to BodyParts3D under CC BY 4.0. This educational model is not for diagnosis or treatment.