#!/usr/bin/env bash
# @name plan-pages
# @phase post-start
# @required false
# @description Start the plans' pages hub at every container start : one port (25002, devcontainer/plans in .devcontainer/ports.tsv) for every plan with a pages.json — its questions, mockups, its own pages — and a home listing the missing answers. Runs `node .devcontainer/plan-pages/cli.mjs up` (port.sh run, detached ; never stops anything : a taken port is reported). Skipped when PLAN_PAGES=0. Never blocks the start. Log : /tmp/plan-pages.log. Also run by `wtf plan pages` / `wtf plans pages`.

set -eE

DEVC="${DEVC_CONFIG_DIR:-/workspace/.devcontainer}"

if [ "${PLAN_PAGES:-1}" = 0 ]; then
  echo "plan-pages skipped (PLAN_PAGES=0)"; exit 0
fi
command -v node >/dev/null 2>&1 || { echo "⚠︎ plan-pages : no node on PATH — install Node 24+ (nodejs.org) ; skipping."; exit 0; }

# 3 and 19 closed : devc-hook's terminal and xtrace, which the hub would otherwise inherit and keep
# open — the phase waits for EOF on them. cli.mjs detaches the hub and sends its output to the log.
node "$DEVC/plan-pages/cli.mjs" up 3>&- 19>&- || echo "⚠︎ plan-pages : the hub did not start (see /tmp/plan-pages.log)"
exit 0
