#!/usr/bin/env bash
# Builds the web site into site/. Needs blood, node and wasm-opt (or WASM_OPT).
# With REPO_URL set, the pages link to the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build site/examples
blood build demos --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/demos.wasm
"${WASM_OPT:-wasm-opt}" --all-features -O4 build/demos.wasm -o site/demos.wasm
cp web/concur.js web/site/*.{html,css,js,svg} site/
cp examples/*.blood site/examples/
node tools/build-book.mjs
node tools/build-benchmark.mjs
if [ -n "${REPO_URL:-}" ]; then sed -i "s|<!--repo-->|<a href=\"$REPO_URL\">Source</a>|" site/*.html; fi
touch site/.nojekyll
