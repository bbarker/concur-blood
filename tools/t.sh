#!/usr/bin/env bash
# Runs the Blood tests and shows only what matters.
cd "$(dirname "$0")/.."
timeout 170 blood test "$@" 2>&1 | grep -vE '^ *\|$' | grep -vE ' native$|^ *rerun|^$|unprepared' | tail -${LINES_SHOWN:-90}
