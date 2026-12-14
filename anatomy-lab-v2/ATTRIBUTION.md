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

## Supplemental joint and pelvic connective structures
A second connective-tissue source supplements the original 43-structure layer with 418 individually named full-body structures from the **Z-Anatomy — The libre 3D atlas of anatomy**, distributed through the Svitylo 3D Anatomy Atlas data release. The selected set spans 15 pinned GLB chunks from the muscular, joint and sensory-organ systems.

- Adaptation repository: https://github.com/authorOd/3d-anatomy-atlas
- Pinned adaptation commit: `4704dc61f7f9929e119ec19a57d4c497e093ddb4`
- Source Z-Anatomy commit: `e38ea5e6c7e22d229a975f3fde563a5aca52099e`
- Data release: `1.2.0` (upstream marks this release channel as preview; its wider asset audit is pending)
- Source geometry: 15 pinned standard/economy GLB chunks listed in `assets/anatomy-atlas/z-anatomy/connective-catalog.json`; alignment landmarks: `standard/skeletal/auditory_ossicles--bones_of_lower_limb.glb`
- Licence for the Z-Anatomy-derived geometry: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/
- The source atlas is based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0.

Required credit: “Z-Anatomy — The libre 3D atlas of anatomy, CC BY-SA 4.0, based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0; adapted for Svitylo 3D Anatomy Atlas.”

The viewer selects 418 named tendon, ligament, fascia, aponeurosis, retinaculum and membrane meshes across the full body. Eighteen of these are pelvic/groin structures, including the inguinal ligaments, superior and inferior pubic ligaments, iliolumbar ligaments, obturator membranes, sacrospinous and sacrotuberous ligaments, and anterior, interosseous and posterior sacroiliac ligaments. Duplicate names already present in the original connective layer are skipped; the current source inventory contributes 402 additional unique structures. The source's separate lower-limb bone chunk is used only to register the added meshes against the existing male skeleton; twelve shared bone landmarks are compared, and the viewer refuses to load the supplemental layer if the fitted registration residual exceeds 15 mm or the uniform scale falls outside 0.95–1.05. The imported geometry is transformed into the existing model frame; no anatomy is procedurally invented.

The upstream data release is marked preview and its broader asset audit is pending. This integration is therefore an experimental, source-attributed addition under visual and alignment review; it must pass the app's own geometry checks and iPhone testing before production use. The Z-Anatomy-derived geometry remains under CC BY-SA 4.0; adaptations of that geometry must preserve the same licence and attribution. This data licence applies to those meshes, not to the app's independently implemented code.

## What this viewer uses
Only the male skin, muscles, and skeleton GLBs are loaded from Human Autonomy. The additional 02_ligaments chunk is loaded from Human Atlas 3D, and 148 named ligament and membrane meshes are added from the Z-Anatomy-derived joint atlas after bone-landmark registration. The combined layer is a broader connective-tissue reference, not a complete tendon-only inventory. No organs, arteries, veins, or nerves are displayed by this route.

The fat layer is a new illustrative inset copy of the skin surface, scaled slightly inward (about 6 mm at the outer dimensions). It is not a segmented adipose-tissue scan and must not be presented as a measured anatomical fat distribution.

The viewer's layer extraction and display code is independently implemented for this app; the Human Autonomy package's application code is not copied. The combined data adaptation remains attributed to BodyParts3D under CC BY 4.0. This educational model is not for diagnosis or treatment.