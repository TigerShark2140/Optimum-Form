#!/usr/bin/env bash
set -euo pipefail
DESTINATION="${1:-dist}"
THREE_VERSION="0.180.0"
MODEL_PACKAGE_VERSION="0.1.0"
THREE_BASE="https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}"
VENDOR="${DESTINATION}/assets/vendor/three"
ANATOMY="${DESTINATION}/assets/anatomy"
mkdir -p "$VENDOR/examples/jsm/loaders" "$VENDOR/examples/jsm/controls" "$VENDOR/examples/jsm/libs" "$ANATOMY"
fetch() {
  local url="$1" output="$2"
  curl --fail --location --retry 3 --retry-delay 2 "$url" --output "$output"
  test -s "$output"
}
fetch "$THREE_BASE/build/three.module.js" "$VENDOR/three.module.js"
fetch "$THREE_BASE/build/three.core.js" "$VENDOR/three.core.js"
fetch "$THREE_BASE/examples/jsm/loaders/GLTFLoader.js" "$VENDOR/examples/jsm/loaders/GLTFLoader.js"
fetch "$THREE_BASE/examples/jsm/controls/OrbitControls.js" "$VENDOR/examples/jsm/controls/OrbitControls.js"
fetch "$THREE_BASE/examples/jsm/libs/meshopt_decoder.module.js" "$VENDOR/examples/jsm/libs/meshopt_decoder.module.js"
fetch "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${MODEL_PACKAGE_VERSION}/models/anatomy-male.glb" "$ANATOMY/anatomy-male.glb"
fetch "https://cdn.jsdelivr.net/npm/open-anatomy-3d@${MODEL_PACKAGE_VERSION}/models/anatomy-female.glb" "$ANATOMY/anatomy-female.glb"
test "$(head -c 4 "$ANATOMY/anatomy-male.glb")" = "glTF"
test "$(head -c 4 "$ANATOMY/anatomy-female.glb")" = "glTF"
echo "Model Studio runtime assets downloaded and GLB headers verified."
