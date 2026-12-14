#!/usr/bin/env bash
# @name vigia-core
# @phase post-start
# @required false
# @description Start the vigIA core of this workspace (vigia serve --root /workspace) on its registry port vigia/core, detached, so the dashboard is up again after a restart without a terminal. Skipped when VIGIA_CORE=0, when packages/vigia or node is missing, or when vigia/core is not in .devcontainer/ports.tsv ; « already running » when the port is taken. Never blocks the start. Log : /tmp/vigia-core.log. Also run by `wtf vigia up`.

set -eE

DEVC="${DEVC_CONFIG_DIR:-/workspace/.devcontainer}"
WS=$(dirname "$DEVC")
CLI="$WS/packages/vigia/src/cli/vigia.mjs"
PORTS="$DEVC/scripts/port.sh"
LOG="${VIGIA_CORE_LOG:-/tmp/vigia-core.log}"

if [ "${VIGIA_CORE:-1}" = 0 ]; then
  echo "vigia-core skipped (VIGIA_CORE=0)"; exit 0
fi
if [ ! -f "$CLI" ] || [ ! -d "$WS/packages/vigia/node_modules" ]; then
  echo "vigia-core skipped (no packages/vigia with its node_modules)"; exit 0
fi
command -v node >/dev/null 2>&1 || { echo "⚠ vigia-core : no node on PATH — skipping."; exit 0; }

# get : the port and exit 0 when free ; the port and exit 1 when something listens ; exit 2
# when the name is not in the registry.
rc=0
PORT=$(bash "$PORTS" get vigia/core 2>/dev/null) || rc=$?
case $rc in
  0) ;;
  1) echo "✓ vigia core already running (http://127.0.0.1:$PORT)"; exit 0 ;;
  *) echo "⚠ vigia-core : vigia/core is not in the port registry (${PORTS_REGISTRY:-$DEVC/ports.tsv}) — skipping."; exit 0 ;;
esac

# Every fd redirected : devc-hook waits for EOF on this fragment's stdout, so a daemon still
# holding it would hang the post-start phase ; 3 and 19 are devc-hook's terminal and xtrace.
# port.sh run writes the lease, refuses a port taken meanwhile, and exports PORT to serve.
cd "$WS"
setsid nohup bash "$PORTS" run vigia/core -- node "$CLI" serve --root "$WS" </dev/null >>"$LOG" 2>&1 3>&- 19>&- &
echo "✓ vigia core started on http://127.0.0.1:$PORT (pid $!, log $LOG)"
