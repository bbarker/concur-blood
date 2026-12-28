#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Builds the web site into site/. Needs blood, node and wasm-opt (or WASM_OPT).
# With REPO_URL set, the pages link to the repository. With PLAY=1, the reader can change the book's code and
# run it: that builds a compiler, which takes long the first time. See play/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build site/examples site/fonts
blood build demos --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/demos.wasm
"${WASM_OPT:-wasm-opt}" --all-features -O4 build/demos.wasm -o site/demos.wasm
cp web/concur.js web/site/*.{html,css,js,svg} site/
cp web/site/fonts/* site/fonts/
cp examples/*.blood site/examples/
cat THIRD-PARTY.md <(printf '\n\n') LICENSE <(printf '\n\n') bench/leptos/LICENSE <(printf '\n\n') web/site/fonts/OpenMono-OFL.txt > site/licences.txt
if [ -n "${PLAY:-}" ]; then tools/build-play.sh; else rm -rf site/play; fi
node tools/build-book.mjs
node tools/build-benchmark.mjs
if [ -n "${REPO_URL:-}" ]; then sed -i "s|<!--repo-->|<a href=\"$REPO_URL\">Source</a>|" site/*.html; fi
touch site/.nojekyll
