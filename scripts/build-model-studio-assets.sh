#!/usr/bin/env bash
set -euo pipefail
DESTINATION="${1:-dist}"
THREE_VERSION="0.180.0"
MODEL_PACKAGE_VERSION="0.1.0"
HUMAN_BODY_COMMIT="27581152ce55ea8eec81400953961650d62e21b3"
THREE_BASE="https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}"
VENDOR="${DESTINATION}/assets/vendor/three"
ANATOMY="${DESTINATION}/assets/anatomy"
mkdir -p "$VENDOR/examples/jsm/loaders" "$VENDOR/examples/jsm/controls" "$VENDOR/examples/jsm/libs" "$VENDOR/examples/jsm/utils" "$VENDOR/examples/jsm/exporters" "$DESTINATION/assets/vendor/meshoptimizer" "$ANATOMY"
fetch() {
  local url="$1" output="$2"
  if [ -s "$output" ]; then return; fi
  curl --fail --location --retry 3 --retry-delay 2 "$url" --output "$output"
  test -s "$output"
}
fetch "$THREE_BASE/build/three.module.js" "$VENDOR/three.module.js"
fetch "$THREE_BASE/build/three.core.js" "$VENDOR/three.core.js"
fetch "$THREE_BASE/examples/jsm/loaders/GLTFLoader.js" "$VENDOR/examples/jsm/loaders/GLTFLoader.js"
fetch "$THREE_BASE/examples/jsm/controls/OrbitControls.js" "$VENDOR/examples/jsm/controls/OrbitControls.js"
fetch "$THREE_BASE/examples/jsm/libs/meshopt_decoder.module.js" "$VENDOR/examples/jsm/libs/meshopt_decoder.module.js"
fetch "$THREE_BASE/examples/jsm/utils/BufferGeometryUtils.js" "$VENDOR/examples/jsm/utils/BufferGeometryUtils.js"
fetch "$THREE_BASE/examples/jsm/exporters/GLTFExporter.js" "$VENDOR/examples/jsm/exporters/GLTFExporter.js"
fetch "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${MODEL_PACKAGE_VERSION}/models/anatomy-female.glb" "$ANATOMY/anatomy-female.glb"
test "$(head -c 4 "$ANATOMY/anatomy-female.glb")" = "glTF"
fetch "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${MODEL_PACKAGE_VERSION}/models/anatomy-male.glb" "$ANATOMY/anatomy-male.glb"
test "$(head -c 4 "$ANATOMY/anatomy-male.glb")" = "glTF"
fetch "https://cdn.jsdelivr.net/npm/meshoptimizer@1.2.0/meshopt_decoder.mjs" "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
test -s "$DESTINATION/assets/vendor/meshoptimizer/meshopt_decoder.mjs"
for layer in skin muscles skeleton; do
  fetch "https://raw.githubusercontent.com/Nirmitee-tech/human-autonomy/$HUMAN_BODY_COMMIT/packages/human-body/assets/male/$layer.glb" "$ANATOMY/body-$layer.glb"
  test "$(head -c 4 "$ANATOMY/body-$layer.glb")" = "glTF"
done
echo "Model Studio runtime assets downloaded and GLB headers verified."
