#!/usr/bin/env bash
# @name vigia-core
# @phase post-start
# @required false
# @description Start the vigIA core of this workspace at every container start : calls `vigia start --root /workspace --wait 0` (packages/vigia), which finds the port (vigia/core in .devcontainer/ports.tsv, else the core.port setting) and runs `vigia serve` in the background. Skipped when VIGIA_CORE=0 ; a missing piece (node, packages/vigia, its node_modules) is named with how to install it. Never blocks the start. Log : packages/vigia/state/core.log. Also run by `wtf vigia up`.

set -eE

WS=$(dirname "${DEVC_CONFIG_DIR:-/workspace/.devcontainer}")
VIGIA="$WS/packages/vigia"

if [ "${VIGIA_CORE:-1}" = 0 ]; then
  echo "vigia-core skipped (VIGIA_CORE=0)"; exit 0
fi
if [ ! -f "$VIGIA/src/cli/vigia.mjs" ]; then
  echo "vigia-core skipped (no packages/vigia here)"; exit 0
fi
command -v node >/dev/null 2>&1 || { echo "⚠ vigia-core : no node on PATH — install Node 24+ (nodejs.org) ; skipping."; exit 0; }
if [ ! -d "$VIGIA/node_modules" ]; then
  echo "⚠ vigia-core : packages/vigia has no node_modules — run : npm install --omit=optional --prefix packages/vigia ; skipping."; exit 0
fi

# 3 and 19 closed : devc-hook's terminal and xtrace, which the core would otherwise inherit and
# keep open — the phase waits for EOF on them. `start` itself detaches the core from stdout.
rc=0
out=$(node "$VIGIA/src/cli/vigia.mjs" start --root "$WS" --wait 0 2>&1 3>&- 19>&-) || rc=$?
if [ $rc = 0 ]; then echo "$out"; else echo "⚠ vigia-core : $out"; fi
exit 0
