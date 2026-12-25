#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Puts the versions of Blood and wasm-opt that this repository is tested with into a folder, for
# Linux on x86-64:
#     tools/install.sh ~/tools && export PATH=~/tools/blood:~/tools/binaryen/bin:$PATH
# Blood also needs clang and lld from your system.
set -euo pipefail
BLOOD=0.0.23
BLOOD_SHA256=22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a
BINARYEN=129
BINARYEN_SHA256=50b9fa62b9abea752da92ec57e0c555fee578760cd237c40107957715d2976ba

to=${1:?where to?}
mkdir -p "$to/blood" "$to/binaryen"
# get <url> <sha256> <folder> <leading folders to leave out>
get() {
    curl -fsSL --retry 3 "$1" -o "$to/download.tar.gz"
    echo "$2  $to/download.tar.gz" | sha256sum --check --quiet
    tar -xzf "$to/download.tar.gz" -C "$3" --strip-components="$4"
    rm "$to/download.tar.gz"
}
get "https://github.com/anomalyco/blood/releases/download/v$BLOOD/blood-$BLOOD-linux-x86_64.tar.gz" "$BLOOD_SHA256" "$to/blood" 0
get "https://github.com/WebAssembly/binaryen/releases/download/version_$BINARYEN/binaryen-version_$BINARYEN-x86_64-linux.tar.gz" "$BINARYEN_SHA256" "$to/binaryen" 1
