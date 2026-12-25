#!/usr/bin/env bash
set -euo pipefail
DESTINATION="${1:-dist}"
THREE_VERSION="0.180.0"
ANATOMY_VERSION="0.1.0"
BASE="https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm"
mkdir -p "$DESTINATION/assets/anatomy" "$DESTINATION/assets/vendor/meshoptimizer" "$DESTINATION/assets/vendor/three/examples/jsm/loaders" "$DESTINATION/assets/vendor/three/examples/jsm/controls" "$DESTINATION/assets/vendor/three/examples/jsm/libs" "$DESTINATION/assets/vendor/three/examples/jsm/utils" "$DESTINATION/assets/vendor/three/examples/jsm/exporters"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js" --output "$DESTINATION/assets/vendor/three/three.module.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.core.js" --output "$DESTINATION/assets/vendor/three/three.core.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$BASE/loaders/GLTFLoader.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/loaders/GLTFLoader.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$BASE/controls/OrbitControls.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/controls/OrbitControls.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$BASE/libs/meshopt_decoder.module.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js"
# The layered atlas is encoded with meshoptimizer 1.2.0; Three.js r180 bundles 0.22,
# which cannot decode the atlas vertex-buffer format. Keep this decoder version pinned.
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://cdn.jsdelivr.net/npm/meshoptimizer@1.2.0/meshopt_decoder.mjs" --output "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
test -s "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
grep -q "Built from meshoptimizer 1.2" "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$BASE/utils/BufferGeometryUtils.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$BASE/exporters/GLTFExporter.js" --output "$DESTINATION/assets/vendor/three/examples/jsm/exporters/GLTFExporter.js"
test -s "$DESTINATION/assets/vendor/three/examples/jsm/exporters/GLTFExporter.js"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${ANATOMY_VERSION}/models/anatomy-male.glb" --output "$DESTINATION/assets/anatomy/anatomy-male.glb"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${ANATOMY_VERSION}/models/anatomy-female.glb" --output "$DESTINATION/assets/anatomy/anatomy-female.glb"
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
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$ATLAS_BASE/manifest.json" --output "$ATLAS_DESTINATION/manifest.json"
for chunk in 00_skeleton 01_muscles 02_ligaments 03_heart 04_arteries 05_veins 06_nervous 07_sensory 08_respiratory 09_digestive 10_urinary 11_reproductive 12_endocrine 13_lymphatic 14_integument; do
  curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$ATLAS_BASE/${chunk}.bin" --output "$ATLAS_DESTINATION/${chunk}.bin"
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

# Supplemental pelvic and lower-limb connective structures from the pinned Z-Anatomy-derived atlas.
# The source GLBs are CC BY-SA 4.0; see anatomy-lab-v2/ATTRIBUTION.md.
ZANATOMY_COMMIT="4704dc61f7f9929e119ec19a57d4c497e093ddb4"
ZANATOMY_BASE="https://raw.githubusercontent.com/authorOd/3d-anatomy-atlas/$ZANATOMY_COMMIT/packages/data/releases/1.2.0"
ZANATOMY_DESTINATION="$DESTINATION/assets/anatomy-atlas/z-anatomy"
mkdir -p "$ZANATOMY_DESTINATION"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$ZANATOMY_BASE/standard/joints/joints_of_lower_limb.glb" --output "$ZANATOMY_DESTINATION/joints_of_lower_limb.glb"
curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "$ZANATOMY_BASE/standard/skeletal/auditory_ossicles--bones_of_lower_limb.glb" --output "$ZANATOMY_DESTINATION/bones_of_lower_limb.glb"
printf '%s  %s\n' "0b4bb6fc1b2e1ec12e28799839b56fc2dc4a1d8e7fbca57ff3a1c923a2139985" "$ZANATOMY_DESTINATION/joints_of_lower_limb.glb" | sha256sum --check --status
printf '%s  %s\n' "68052842dd78089e23e6901ce3f67d708ad06b5c0f42feefcb840c26c8624cb6" "$ZANATOMY_DESTINATION/bones_of_lower_limb.glb" | sha256sum --check --status
test "$(head -c 4 "$ZANATOMY_DESTINATION/joints_of_lower_limb.glb")" = "glTF"
test "$(head -c 4 "$ZANATOMY_DESTINATION/bones_of_lower_limb.glb")" = "glTF"
test -s "$DESTINATION/assets/anatomy-atlas/z-anatomy/connective-catalog.json"

HUMAN_BODY_COMMIT="27581152ce55ea8eec81400953961650d62e21b3"
CATALOG_SOURCE="$DESTINATION/assets/anatomy/catalog-source"
mkdir -p "$CATALOG_SOURCE"
for layer in skin muscles skeleton; do
  curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://raw.githubusercontent.com/Nirmitee-tech/human-autonomy/$HUMAN_BODY_COMMIT/packages/human-body/assets/male/$layer.glb" --output "$DESTINATION/assets/anatomy/body-$layer.glb"
  test -s "$DESTINATION/assets/anatomy/body-$layer.glb"
  test "$(head -c 4 "$DESTINATION/assets/anatomy/body-$layer.glb")" = "glTF"
  curl --fail --location --retry 8 --retry-all-errors --retry-max-time 180 --retry-delay 3 "https://raw.githubusercontent.com/Nirmitee-tech/human-autonomy/$HUMAN_BODY_COMMIT/packages/human-body/src/data/$layer.ts" --output "$CATALOG_SOURCE/$layer.ts"
done
node scripts/build-anatomy-catalog.mjs "$CATALOG_SOURCE" "$DESTINATION/assets/anatomy/catalog.json"
test -s "$DESTINATION/assets/anatomy/catalog.json"
rm -rf "$CATALOG_SOURCE"
