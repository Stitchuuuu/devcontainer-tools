#!/usr/bin/env bash
# @name layer-growth
# @phase post-start
# @required false
# @description Hourly record of what this container writes into its own layer (files newer than the container, on the root filesystem only) into .devcontainer/tmp/logs/layer-growth.log, so the directory that makes `docker rm` slow is known before the next Rebuild removes the evidence. A Rebuild crashes when that removal outlasts VS Code's ~6 s wait (2026-11-11: 24 s after 5 days of uptime).

set -eE

LOG="${DEVC_CONFIG_DIR:-/workspace/.devcontainer}/tmp/logs/layer-growth.log"
PIDFILE=/tmp/layer-growth.pid
INTERVAL="${LAYER_GROWTH_INTERVAL:-3600}"

# The lock is held for the daemon's whole life: taking it here means nobody runs.
if [ -f "$PIDFILE" ] && ! flock -n "$PIDFILE" true 2>/dev/null; then
  echo "✓ layer-growth already running (pid $(cat "$PIDFILE" 2>/dev/null))"; exit 0
fi
mkdir -p "$(dirname "$LOG")"

# The reference is a marker kept in the container's own layer: created once, at
# the first start, it survives restarts and goes with the container. /etc/hostname
# alone will not do — Docker rewrites it at every start, so a restart (the Mac
# waking up) would zero the count while the layer keeps all it had. Anything
# newer on / (-xdev: no bind mount, no volume) sits in that layer. Directories
# are counted too — removing one costs Docker an unlink as well.
MARK=/var/tmp/.layer-growth-since
[ -e "$MARK" ] || touch -r /etc/hostname "$MARK"
snapshot() {
  local now
  now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  find / -xdev -newer "$MARK" -printf '%s %p\n' 2>/dev/null | awk -v now="$now" -v host="$HOSTNAME" '
    { n++; s += $1; split($2, a, "/"); k = "/" a[2] "/" a[3] "/" a[4]; c[k]++; b[k] += $1 }
    END {
      printf "%s %s total %d entries %.0f MB\n", now, host, n, s / 1048576
      for (k in c) printf "%d %.0f %s\n", c[k], b[k] / 1048576, k | "sort -rn | head -8 | sed \"s/^/    /\""
    }' >>"$LOG"
}

# Every fd closed: devc-hook waits for EOF on this fragment's stdout.
setsid nohup bash -c "
  exec 9>'$PIDFILE'; flock -n 9 || exit 0; echo \$\$ >&9
  $(declare -f snapshot)
  LOG='$LOG'; MARK='$MARK'
  while :; do snapshot 9>&-; sleep $INTERVAL 9>&-; done
" </dev/null >/dev/null 2>&1 3>&- 19>&- &
echo "✓ layer-growth started (log ${LOG#/workspace/})"
