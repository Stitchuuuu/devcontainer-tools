#!/usr/bin/env bash
# vigia-up.sh — `wtf vigia up` : this workspace's container, then its vigIA core.
#
# On the Mac : finds the container VS Code made for this folder (compose service `app`).
#   stopped → `docker start`, then the post-start phase VS Code runs at every start
#             (`devc-hook post-start` : the firewall, the credentials… and 70-vigia-core.sh) ;
#   running → the core's fragment only (70-vigia-core.sh : « already running » when it is).
# Inside the container : the fragment only. Then it waits for the core's /api/health and
# prints its address.
# Never `docker compose up` : a compose file changed since the container was made would
# recreate it. No container yet → it says to open the folder in VS Code once, and stops.
#
# Exit : 0 the core answers · 1 no container, the start failed, or no answer · 2 no docker here.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
COMPOSE="$ROOT/.devcontainer/docker-compose.yml"
FRAGMENT=/workspace/.devcontainer/hooks/post-start.d/70-vigia-core.sh
WAIT=${VIGIA_UP_WAIT:-30}

PORT=$(awk -F'\t' '$2 == "vigia" && $3 == "core" { print $1; exit }' "$ROOT/.devcontainer/ports.tsv" 2>/dev/null || true)
[ -n "$PORT" ] || { echo "wtf vigia up : vigia/core is not in .devcontainer/ports.tsv" >&2; exit 1; }
HEALTH="http://127.0.0.1:$PORT/api/health"

# The same probe on both sides : the core answers 200 on its own loopback.
answers() { [ "$(${1+"$@"} curl -s -m 2 -o /dev/null -w '%{http_code}' "$HEALTH" 2>/dev/null)" = 200 ]; }

# Waits up to WAIT seconds ; the arguments prefix the probe (`docker exec -u node <id>`, or none).
wait_core() {
  local i
  for ((i = 0; i < WAIT; i++)); do
    answers ${1+"$@"} && return 0
    sleep 1
  done
  return 1
}

if [ -f /.dockerenv ] && [ "${VIGIA_UP_ON:-}" != host ]; then
  bash "$FRAGMENT"
  if wait_core; then
    echo "✓ vigIA core : http://localhost:$PORT"
    exit 0
  fi
  echo "✗ the core did not answer within ${WAIT} s — last lines of /tmp/vigia-core.log :" >&2
  tail -n 15 /tmp/vigia-core.log >&2 || true
  exit 1
fi

command -v docker >/dev/null 2>&1 || { echo "wtf vigia up : no docker on this shell (is Docker Desktop installed ?)" >&2; exit 2; }

CTR=$(docker compose -f "$COMPOSE" ps -aq app 2>/dev/null | head -n 1)
if [ -z "$CTR" ]; then
  echo "No container for this folder yet : open $ROOT in VS Code once (« Reopen in Container ») — it makes it." >&2
  exit 1
fi

if [ "$(docker inspect -f '{{.State.Running}}' "$CTR")" != true ]; then
  echo "→ starting the container ($CTR)"
  docker start "$CTR" >/dev/null
  echo "→ its start phase (firewall, credentials, the vigIA core)"
  docker exec -u node "$CTR" devc-hook post-start || { echo "✗ the start phase failed — the lines above say where" >&2; exit 1; }
else
  echo "→ the container runs ; starting the core"
  docker exec -u node "$CTR" bash "$FRAGMENT" || { echo "✗ the core's start failed — the lines above say where" >&2; exit 1; }
fi

if wait_core docker exec -u node "$CTR"; then
  echo "✓ vigIA core : http://localhost:$PORT (the browser reaches it once VS Code is attached : it forwards the port)"
  exit 0
fi
echo "✗ the core did not answer within ${WAIT} s — last lines of /tmp/vigia-core.log :" >&2
docker exec -u node "$CTR" tail -n 15 /tmp/vigia-core.log >&2 || true
exit 1
