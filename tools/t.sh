#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Runs the Blood tests and shows only what matters.
cd "$(dirname "$0")/.."
timeout 170 blood test "$@" 2>&1 | grep -vE '^ *\|$' | grep -vE ' native$|^ *rerun|^$|unprepared' | tail -${LINES_SHOWN:-90}
