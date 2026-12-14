#!/usr/bin/env bash
# vigia-up.sh — `wtf vigia up` : this workspace's container, then its vigIA core. Runs as plain
# `bash .devcontainer/host-helpers/vigia-up.sh` too : wtf is only a shortcut.
#
# The core is started by vigIA's own command, `vigia start` (port, background run, wait for an
# answer, « already running ») ; this script only gets the container up and calls it.
# On the Mac : finds the container VS Code made for this folder (compose service of
# devcontainer.json, `app` by default).
#   stopped → `docker start`, then the container's start phase when it has one (`devc-hook
#             post-start` : firewall, credentials… — the sandbox image ; skipped elsewhere) ;
#   then    → `vigia start` inside it, as the devcontainer's remoteUser.
# Inside a container (or with no docker needed) : `vigia start` here.
# Never `docker compose up` : a compose file changed since the container was made would
# recreate it. No container yet → it says to open the folder in VS Code once, and stops.
#
# Exit : 0 the core answers · 1 no container, the start failed, or no answer · 2 no docker here.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
CONFIG="$ROOT/.devcontainer/devcontainer.json"
COMPOSE="$ROOT/.devcontainer/docker-compose.yml"

# One string value of devcontainer.json (its comments do not matter to a one-line key).
setting() { sed -n "s/^[[:space:]]*\"$1\":[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$CONFIG" 2>/dev/null | head -n 1; }

if [ -f /.dockerenv ] && [ "${VIGIA_UP_ON:-}" != host ]; then
  command -v node >/dev/null 2>&1 || { echo "wtf vigia up : no node here — install Node 24+ (nodejs.org)" >&2; exit 1; }
  node "$ROOT/packages/vigia/src/cli/vigia.mjs" start --root "$ROOT" || exit 1
  exit 0
fi

command -v docker >/dev/null 2>&1 || { echo "wtf vigia up : no docker on this shell — install Docker Desktop (docs.docker.com/desktop)" >&2; exit 2; }

SERVICE=$(setting service); SERVICE=${SERVICE:-app}
INSIDE=$(setting workspaceFolder); INSIDE=${INSIDE:-/workspace}
USER_IN=$(setting remoteUser)
AS=()
[ -z "$USER_IN" ] || AS=(-u "$USER_IN")

CTR=$(docker compose -f "$COMPOSE" ps -aq "$SERVICE" 2>/dev/null | head -n 1)
if [ -z "$CTR" ]; then
  echo "No container for this folder yet : open $ROOT in VS Code once (« Reopen in Container ») — it makes it." >&2
  exit 1
fi

if [ "$(docker inspect -f '{{.State.Running}}' "$CTR")" != true ]; then
  echo "→ starting the container ($CTR)"
  docker start "$CTR" >/dev/null
  if docker exec ${AS[@]+"${AS[@]}"} "$CTR" sh -c 'command -v devc-hook' >/dev/null 2>&1; then
    echo "→ its start phase (firewall, credentials, the vigIA core)"
    docker exec ${AS[@]+"${AS[@]}"} "$CTR" devc-hook post-start || { echo "✗ the start phase failed — the lines above say where" >&2; exit 1; }
  fi
fi

echo "→ the vigIA core"
rc=0
docker exec ${AS[@]+"${AS[@]}"} "$CTR" node "$INSIDE/packages/vigia/src/cli/vigia.mjs" start --root "$INSIDE" || rc=$?
case $rc in
  0) echo "  (the Mac's browser reaches it once VS Code is attached : it forwards the port)"; exit 0 ;;
  126 | 127) echo "✗ no node in the container — add Node 24+ to its image" >&2; exit 1 ;;
  *) exit 1 ;;
esac
