#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Builds the pages that bench/run.mjs measures, each into its own folder of build/bench.
#
#     tools/build-bench.sh          the Blood page: needs blood and wasm-opt
#     tools/build-bench.sh all      the others too: needs git, wasm-pack and a nightly Rust with
#                                   the target wasm32-unknown-unknown
#
# Leptos 0.7 and plain JavaScript are taken from js-framework-benchmark as they are; Leptos 0.7 is
# the build that is checked in there. Leptos 0.8 is the same app, built here from bench/leptos.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
out=$root/build/bench

# page <name> <script>: the same page and style for every framework.
page() {
    { cat <<HTML
<!DOCTYPE html><html><head><meta charset="utf-8"><title>$1</title>
<style>body{font:14px sans-serif}table{width:100%;table-layout:fixed;border-collapse:collapse}td{padding:8px;border-top:1px solid #ddd}.danger td{background:#f2dede}.btn{display:block;width:100%}</style></head>
HTML
    if [ "$1" = vanilla ]; then sed -n '/<body>/,/<\/body>/p' "$jsfb/vanillajs/index.html" | sed 's|src/Main.js|Main.js|; s|</body>|<script type="module" src="measure.js"></script></body>|'
    else echo "<body><div id=\"main\"></div><script type=\"module\" src=\"measure.js\"></script><script type=\"module\">$2</script></body>"; fi
    echo "</html>"; } > "$out/$1/index.html"
    cp bench/pages/measure.js "$out/$1/"
}

mkdir -p "$out/concur"
blood build bench --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/bench.wasm
"${WASM_OPT:-wasm-opt}" --all-features -O4 build/bench.wasm -o "$out/concur/bench.wasm"
cp web/concur.js "$out/concur/"
page concur 'import{load}from"./concur.js";const{mount}=await load("bench.wasm");mount(document.querySelector("#main"));'
[ "${1:-}" = all ] || exit 0

if [ ! -d build/jsfb ]; then
    git clone -q --filter=blob:none --no-checkout https://github.com/krausest/js-framework-benchmark build/jsfb
    git -C build/jsfb sparse-checkout set --no-cone '/LICENSE' '/frameworks/keyed/leptos/*' '/frameworks/keyed/vanillajs/*'
    git -C build/jsfb checkout -q b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144
fi
jsfb=$root/build/jsfb/frameworks/keyed

mkdir -p "$out/vanilla" "$out/leptos-0.7" "$out/leptos-0.8"
cp "$jsfb/vanillajs/src/Main.js" "$out/vanilla/"
page vanilla
cp "$jsfb"/leptos/bundled-dist/js-framework-benchmark-leptos{.js,_bg.wasm} "$out/leptos-0.7/"
page leptos-0.7 'import init from"./js-framework-benchmark-leptos.js";init();'
(cd bench/leptos && wasm-pack build --release --target web --no-typescript --out-name leptos -d "$root/build/leptos-pkg")
cp build/leptos-pkg/leptos.js build/leptos-pkg/leptos_bg.wasm "$out/leptos-0.8/"
page leptos-0.8 'import init from"./leptos.js";init();'
