#!/usr/bin/env bash
set -euo pipefail
DESTINATION="${1:-dist}"
THREE_VERSION="0.180.0"
ANATOMY_VERSION="0.1.0"
BASE="https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm"
mkdir -p "$DESTINATION/assets/anatomy" "$DESTINATION/assets/vendor/meshoptimizer" "$DESTINATION/assets/vendor/three/examples/jsm/loaders" "$DESTINATION/assets/vendor/three/examples/jsm/controls" "$DESTINATION/assets/vendor/three/examples/jsm/libs" "$DESTINATION/assets/vendor/three/examples/jsm/utils"
curl --fail --location --retry 3 --retry-delay 2 "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js" --output "$DESTINATION/assets/vendor/three/three.module.js"
curl --fail --location --retry 3 --retry-delay 2 "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.core.js" --output "$DESTINATION/assets/vendor/three/three.core.js"
curl --fail --location --retry 3 --retry-delay 2 "$BASE/loaders/GLTFLoader.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/loaders/GLTFLoader.js"
curl --fail --location --retry 3 --retry-delay 2 "$BASE/controls/OrbitControls.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/controls/OrbitControls.js"
curl --fail --location --retry 3 --retry-delay 2 "$BASE/libs/meshopt_decoder.module.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js"
# The layered atlas is encoded with meshoptimizer 1.2.0; Three.js r180 bundles 0.22,
# which cannot decode the atlas vertex-buffer format. Keep this decoder version pinned.
curl --fail --location --retry 3 --retry-delay 2 "https://cdn.jsdelivr.net/npm/meshoptimizer@1.2.0/meshopt_decoder.mjs" --output "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
test -s "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
grep -q "Built from meshoptimizer 1.2" "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
curl --fail --location --retry 3 --retry-delay 2 "$BASE/utils/BufferGeometryUtils.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js"
curl --fail --location --retry 3 --retry-delay 2 "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${ANATOMY_VERSION}/models/anatomy-male.glb" --output "$DESTINATION/assets/anatomy/anatomy-male.glb"
curl --fail --location --retry 3 --retry-delay 2 "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${ANATOMY_VERSION}/models/anatomy-female.glb" --output "$DESTINATION/assets/anatomy/anatomy-female.glb"
test -s "$DESTINATION/assets/anatomy/anatomy-male.glb"
test -s "$DESTINATION/assets/anatomy/anatomy-female.glb"
test "$(head -c 4 "$DESTINATION/assets/anatomy/anatomy-male.glb")" = "glTF"
test "$(head -c 4 "$DESTINATION/assets/anatomy/anatomy-female.glb")" = "glTF"
test -s "$DESTINATION/assets/vendor/three/three.module.js"
test -s "$DESTINATION/assets/vendor/three/three.core.js"

# Layered anatomy atlas prototype (pinned upstream revision; see anatomy-lab/ATTRIBUTION.md).
ATLAS_COMMIT="ac98eee25c9aa04eaebefe737aa7ed72be5c5275"
ATLAS_BASE="https://raw.githubusercontent.com/wangzh12023/human-atlas-3d/${ATLAS_COMMIT}/public/data"
ATLAS_DESTINATION="$DESTINATION/assets/anatomy-atlas/data"
mkdir -p "$ATLAS_DESTINATION"
curl --fail --location --retry 3 --retry-delay 2 "$ATLAS_BASE/manifest.json" --output "$ATLAS_DESTINATION/manifest.json"
for chunk in 00_skeleton 01_muscles 02_ligaments 03_heart 04_arteries 05_veins 06_nervous 07_sensory 08_respiratory 09_digestive 10_urinary 11_reproductive 12_endocrine 13_lymphatic 14_integument; do
  curl --fail --location --retry 3 --retry-delay 2 "$ATLAS_BASE/${chunk}.bin" --output "$ATLAS_DESTINATION/${chunk}.bin"
done
node --input-type=module - "$ATLAS_DESTINATION" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
if (manifest.pieces?.length !== 2298 || manifest.chunks?.length !== 15) {
  throw new Error('Unexpected anatomy atlas manifest inventory.');
}
for (const chunk of manifest.chunks) {
  const file = path.join(root, chunk.name + '.bin');
  if (!fs.existsSync(file) || fs.statSync(file).size !== chunk.bytes) {
    throw new Error('Missing or incomplete anatomy atlas chunk: ' + chunk.name);
  }
}
console.log('Validated anatomy atlas: ' + manifest.pieces.length + ' structures, ' + manifest.chunks.length + ' chunks.');
NODE

# Supplemental full-body connective structures from the pinned Z-Anatomy-derived atlas.
# All selected meshes are from the Z-Anatomy CC BY-SA 4.0 asset; see anatomy-lab-v2/ATTRIBUTION.md.
ZANATOMY_COMMIT="4704dc61f7f9929e119ec19a57d4c497e093ddb4"
ZANATOMY_BASE="https://raw.githubusercontent.com/authorOd/3d-anatomy-atlas/$ZANATOMY_COMMIT/packages/data/releases/1.2.0"
ZANATOMY_DESTINATION="$DESTINATION/assets/anatomy-atlas/z-anatomy"
mkdir -p "$ZANATOMY_DESTINATION"
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/external_abdominal_oblique_muscle_l.glb" --output "$ZANATOMY_DESTINATION/external_abdominal_oblique_muscle_l.glb"
printf '%s  %s\n' "25b535f421787ec65e8a9b08578325520fade6d6f772324acc447a2cb403f16c" "$ZANATOMY_DESTINATION/external_abdominal_oblique_muscle_l.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/muscles_of_abdomen.glb" --output "$ZANATOMY_DESTINATION/muscles_of_abdomen.glb"
printf '%s  %s\n' "874cc158e59c200cc5a357c7ec0bee8b2a89de213de32c4d57b9790903cb1830" "$ZANATOMY_DESTINATION/muscles_of_abdomen.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/cervical_part_of_muscular_system.glb" --output "$ZANATOMY_DESTINATION/cervical_part_of_muscular_system.glb"
printf '%s  %s\n' "518277c20c36eecf287b05e74e8b3a5f6f0e6e60067d44705e00d07ae0e6006a" "$ZANATOMY_DESTINATION/cervical_part_of_muscular_system.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/cranial_part_of_muscular_system.glb" --output "$ZANATOMY_DESTINATION/cranial_part_of_muscular_system.glb"
printf '%s  %s\n' "0cdc12ee2f1d4c941200a8f3a72807c3ba79288675fdd05aee898ddce45eb6f0" "$ZANATOMY_DESTINATION/cranial_part_of_muscular_system.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/fasciae.glb" --output "$ZANATOMY_DESTINATION/fasciae.glb"
printf '%s  %s\n' "69bec8a137baa4b3d1a4d55a46c68db65cef093b18e04eb97fd8919781bea850" "$ZANATOMY_DESTINATION/fasciae.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/muscular_system_of_lower_limb.glb" --output "$ZANATOMY_DESTINATION/muscular_system_of_lower_limb.glb"
printf '%s  %s\n' "f69c87f97d54fbdf2b941066f764a6e707692d1cb21f364ff53b8e46fcdf3cc2" "$ZANATOMY_DESTINATION/muscular_system_of_lower_limb.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/anterior_compartment_of_thigh.glb" --output "$ZANATOMY_DESTINATION/anterior_compartment_of_thigh.glb"
printf '%s  %s\n' "115183cca3a9903da3fc1bcc454275ea0d73e7f0c874f823c6b47080bb86578d" "$ZANATOMY_DESTINATION/anterior_compartment_of_thigh.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/posterior_compartment_of_leg.glb" --output "$ZANATOMY_DESTINATION/posterior_compartment_of_leg.glb"
printf '%s  %s\n' "64e82e73b9dc64d896ac02525409c4863faeaa789a9aa361fec9460a205672a3" "$ZANATOMY_DESTINATION/posterior_compartment_of_leg.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/superficial_gluteal_muscles--bursae_of_upper_limb.glb" --output "$ZANATOMY_DESTINATION/superficial_gluteal_muscles--bursae_of_upper_limb.glb"
printf '%s  %s\n' "af23e173ee4c60e7734dc1077a1d069bba0d6346bf2702e1054c2521a128315e" "$ZANATOMY_DESTINATION/superficial_gluteal_muscles--bursae_of_upper_limb.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/muscular/scapulohumeral_muscles--diaphragm.glb" --output "$ZANATOMY_DESTINATION/scapulohumeral_muscles--diaphragm.glb"
printf '%s  %s\n' "3494e807f336b81c09d4082c577899639e4dc0be212f38a75c7370047004fe60" "$ZANATOMY_DESTINATION/scapulohumeral_muscles--diaphragm.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/standard/joints/joints_of_lower_limb.glb" --output "$ZANATOMY_DESTINATION/joints_of_lower_limb.glb"
printf '%s  %s\n' "0b4bb6fc1b2e1ec12e28799839b56fc2dc4a1d8e7fbca57ff3a1c923a2139985" "$ZANATOMY_DESTINATION/joints_of_lower_limb.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/joints/joints_of_skull--joints_of_upper_limb.glb" --output "$ZANATOMY_DESTINATION/joints_of_skull--joints_of_upper_limb.glb"
printf '%s  %s\n' "02b60570bd2c1f2ed0aea318067b13a22ffdf9ad163f9bad3800295c7531ee9f" "$ZANATOMY_DESTINATION/joints_of_skull--joints_of_upper_limb.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/joints/joints_of_vertebral_column--laryngeal_joints.glb" --output "$ZANATOMY_DESTINATION/joints_of_vertebral_column--laryngeal_joints.glb"
printf '%s  %s\n' "e2a777b1b89aa98e2f75ee9560ae10fbc1ff8181cacf9d2de73cf47c00ac726a" "$ZANATOMY_DESTINATION/joints_of_vertebral_column--laryngeal_joints.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/joints/thoracic_joints.glb" --output "$ZANATOMY_DESTINATION/thoracic_joints.glb"
printf '%s  %s\n' "41c4bac8a01418df931c52ef51d53423114497aeae43637cfe5c3f4078a9bdc1" "$ZANATOMY_DESTINATION/thoracic_joints.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/economy/nervous/sense_organs.glb" --output "$ZANATOMY_DESTINATION/sense_organs.glb"
printf '%s  %s\n' "d71da82b90ecbc460cfec6b437b01a122c9d14dd71535abddbc3837e8dbadc13" "$ZANATOMY_DESTINATION/sense_organs.glb" | sha256sum --check --status
curl --fail --location --retry 3 --retry-delay 2 "$ZANATOMY_BASE/standard/skeletal/auditory_ossicles--bones_of_lower_limb.glb" --output "$ZANATOMY_DESTINATION/bones_of_lower_limb.glb"
printf '%s  %s\n' "68052842dd78089e23e6901ce3f67d708ad06b5c0f42feefcb840c26c8624cb6" "$ZANATOMY_DESTINATION/bones_of_lower_limb.glb" | sha256sum --check --status
for anatomy_file in "$ZANATOMY_DESTINATION"/*.glb; do test "$(head -c 4 "$anatomy_file")" = "glTF"; done
test -s "$ZANATOMY_DESTINATION/connective-catalog.json"

HUMAN_BODY_COMMIT="27581152ce55ea8eec81400953961650d62e21b3"
CATALOG_SOURCE="$DESTINATION/assets/anatomy/catalog-source"
mkdir -p "$CATALOG_SOURCE"
for layer in skin muscles skeleton; do
  curl --fail --location --retry 3 --retry-delay 2 "https://raw.githubusercontent.com/Nirmitee-tech/human-autonomy/$HUMAN_BODY_COMMIT/packages/human-body/assets/male/$layer.glb" --output "$DESTINATION/assets/anatomy/body-$layer.glb"
  test -s "$DESTINATION/assets/anatomy/body-$layer.glb"
  test "$(head -c 4 "$DESTINATION/assets/anatomy/body-$layer.glb")" = "glTF"
  curl --fail --location --retry 3 --retry-delay 2 "https://raw.githubusercontent.com/Nirmitee-tech/human-autonomy/$HUMAN_BODY_COMMIT/packages/human-body/src/data/$layer.ts" --output "$CATALOG_SOURCE/$layer.ts"
done
node scripts/build-anatomy-catalog.mjs "$CATALOG_SOURCE" "$DESTINATION/assets/anatomy/catalog.json"
test -s "$DESTINATION/assets/anatomy/catalog.json"
rm -rf "$CATALOG_SOURCE"
