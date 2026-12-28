#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Builds site/play/, with which a reader can change the book's examples and run them: Blood's compiler as
# WebAssembly, and a library it has read already. See play/README.md. tools/build-site.sh runs this.
# Needs blood, node, git and the network. The first build takes about 15 minutes and 5.5 GB of memory.
# After that build/play/compiler.wasm is used again until something in play/ or Blood's version changes.
set -euo pipefail
cd "$(dirname "$0")/.."
# Blood's source, of the version in tools/install.sh.
COMMIT=427981f4d5a53da52eaa1f70b75170bd23c2de46

work=$PWD/build/play
source=$work/blood
made=$work/compiler.wasm
key=$(cat play/blood/* play/std.patch tools/build-play.sh <(blood version) | sha256sum | cut -c1-16)
mkdir -p "$work"
if [ "$(cat "$work/key" 2>/dev/null)" != "$key" ]; then
  rm -rf "$source" "$work/std" "$work/key"
  git init -q "$source"
  git -C "$source" fetch -q --depth 1 https://github.com/anomalyco/blood "$COMMIT"
  git -C "$source" checkout -q FETCH_HEAD
  # The library that the readers' programs use.
  mkdir "$work/std"
  cp -r "$source/std" "$work/std/std"
  git -C "$work/std" init -q
  git -C "$work/std" apply "$PWD/play/std.patch"
  # The compiler, with what play/ adds to it. Without its tests it needs less than half the memory.
  git -C "$source" apply "$PWD/play/blood/blood.patch"
  mkdir -p "$source/compiler/play" "$source/play"
  cp play/blood/compiler.blood "$source/compiler/play/"
  cp play/blood/kept.blood "$source/compiler/eval/"
  cp play/blood/{package,serve}.blood "$source/play/"
  node - "$source" <<'JS'
const fs = require("node:fs"), path = require("node:path");
const members = ["std", "compiler", "pkg/verify", "pkg/diff", "pkg/binfmt", "pkg/core", "play"];
process.chdir(process.argv[2]);
fs.writeFileSync("workspace.blood", `Workspace { members: ${JSON.stringify(members)} }\n`);
for (const member of members) {
  for (const file of fs.readdirSync(member, { recursive: true })) {
    if (!/_(tests|spec)\.blood$/.test(file)) continue;
    const at = path.join(member, file);
    // The file stays, because package.blood names it.
    fs.writeFileSync(at, (fs.readFileSync(at, "utf8").match(/^namespace .*$/m)?.[0] ?? "") + "\n");
  }
}
JS
  # One thing at a time, or it needs far more memory.
  (cd "$source" && BLOOD_JOBS=${BLOOD_JOBS:-1} BLOOD_THREADS=${BLOOD_THREADS:-1} BLOOD_QUERY_CACHE_MB=${BLOOD_QUERY_CACHE_MB:-0} BLOOD_DAEMON=0 \
    blood build play --emit cdylib --target wasm32-unknown-unknown -o "$made")
  cat "$source"/LICENSE <(printf '\n\n') "$source"/THIRD-PARTY-NOTICES.md <(printf '\n\n') "$source"/UNICODE-LICENSE.txt > "$work/licences.txt"
  rm -rf "$source"
  echo "$key" > "$work/key"
fi
node tools/pack-play.mjs "$made" "$work/std/std" site/play
{
  printf '\n\n# The compiler in play/\n\nBlood, https://github.com/anomalyco/blood, with the changes in play/ of this repository.\n\n'
  cat "$work/licences.txt"
} >> site/licences.txt
