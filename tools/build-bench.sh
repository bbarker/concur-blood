#!/usr/bin/env bash
# Builds the Blood side of the benchmark into build/bench/concur.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/bench/concur
blood build bench --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/bench.wasm
"${WASM_OPT:-wasm-opt}" --all-features -O4 build/bench.wasm -o build/bench/concur/bench.wasm
cp web/concur.js bench/pages/measure.js build/bench/concur/
ls -l build/bench/concur/bench.wasm
