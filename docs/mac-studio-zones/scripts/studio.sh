#!/bin/bash
# studio.sh — manage and check the Mac Studio's Ollama service.
#
#   studio.sh [status]   check everything, print the result (exit 1 on a problem)
#   studio.sh restart    restart the Ollama server, then check
#   studio.sh logs [N]   last N lines of the server log (default 40)
#   studio.sh install    install this script, check at every login
#   studio.sh notify     check, then a macOS notification if all is well, an
#                        alert window if not (what runs at login)
#   studio.sh menu       the menu bar menu, in SwiftBar's format (what the
#                        SwiftBar plugin written by install runs every minute)
#
# Checks : Models volume mounted, Ollama service loaded, Ollama answers, its
# models live on the volume, the port is held by the service and not by a
# server the Ollama app started itself, FileVault on.
#
# From the MacBook, in .devcontainer/ : wtf studio status | restart | logs |
# install-check — they run this script over SSH. macOS ships bash 3.2 : no
# bash 4 features here.

set -u

MODELS_VOL=${STUDIO_MODELS_VOL:-/Volumes/Models}
MODELS_DIR="$MODELS_VOL/ollama"
SERVICE=local.ollama.serve
SERVE_LOG=${STUDIO_SERVE_LOG:-$HOME/.ollama/logs/serve.log}
OLLAMA_URL=${STUDIO_OLLAMA_URL:-http://127.0.0.1:11434}
WAIT=${STUDIO_CHECK_WAIT:-60}
INSTALL_DIR="$HOME/.local/share/studio"
AGENT_LABEL=local.studio-check
AGENT_PLIST="$HOME/Library/LaunchAgents/$AGENT_LABEL.plist"
SERVICE_PLIST="$HOME/Library/LaunchAgents/$SERVICE.plist"
SWIFTBAR_DIR="$HOME/SwiftBar"
CHECK_LOG="$HOME/Library/Logs/studio-check.log"

problems=""
report() {   # report <ok|fail|warn> <message>
  case $1 in
    ok)   echo "[ok] $2" ;;
    warn) echo "[--] $2" ;;
    fail) echo "[!!] $2"; problems="$problems- $2
" ;;
  esac
}

run_checks() {
  if mount | grep -q " on $MODELS_VOL "; then
    report ok "volume $MODELS_VOL mounted"
  else
    report fail "volume $MODELS_VOL is not mounted"
  fi

  if launchctl print "gui/$(id -u)/$SERVICE" >/dev/null 2>&1; then
    report ok "service $SERVICE loaded"
  elif [ -f "$HOME/Library/LaunchAgents/$SERVICE.plist" ]; then
    report warn "service $SERVICE not visible from here (normal over SSH)"
  else
    report fail "service $SERVICE not installed (~/Library/LaunchAgents/$SERVICE.plist missing)"
  fi

  local version="" waited=0
  while :; do
    version=$(curl -s -m 3 "$OLLAMA_URL/api/version" 2>/dev/null)
    [ -n "$version" ] && break
    [ "$waited" -ge "$WAIT" ] && break
    sleep 5; waited=$((waited + 5))
  done
  if [ -n "$version" ]; then
    report ok "Ollama answers on $OLLAMA_URL : $version"
  else
    report fail "Ollama does not answer on $OLLAMA_URL after ${WAIT}s (studio.sh logs)"
  fi

  local models=""
  [ -f "$SERVE_LOG" ] && models=$(grep -o 'OLLAMA_MODELS:[^ ]*' "$SERVE_LOG" | tail -1 | cut -d: -f2-)
  if [ "$models" = "$MODELS_DIR" ]; then
    report ok "models stored in $MODELS_DIR"
  elif [ -z "$models" ]; then
    report fail "no OLLAMA_MODELS line in $SERVE_LOG : the service never started"
  else
    report fail "Ollama stores its models in $models, not $MODELS_DIR"
  fi

  # Who holds the port : the service is started by launchd (parent pid 1) ; a
  # server the Ollama app starts itself has the app as parent and ignores the
  # service's settings. The app may stay open as a chat client of the service.
  local port=${OLLAMA_URL##*:} pid ppid
  pid=$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null | head -1)
  if [ -z "$pid" ]; then
    report fail "nothing listens on port $port"
  else
    ppid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')
    if [ "$ppid" = "1" ]; then
      report ok "port $port held by the service (pid $pid)"
    else
      report fail "port $port held by pid $pid (parent $ppid), not by the service : the Ollama app started its own server. Quit Ollama, then studio.sh restart"
    fi
  fi
  if pgrep -f "Ollama.app/Contents/MacOS/Ollama" >/dev/null 2>&1; then
    report warn "Ollama app open (fine as a chat client while the service holds the port)"
  fi

  if fdesetup status 2>/dev/null | grep -q "FileVault is On"; then
    report ok "FileVault on"
  else
    report warn "FileVault is not on (Settings > Privacy & Security > FileVault)"
  fi
}

# KeepAlive is set on the service : stopping its server makes launchd start a
# fresh one. Works over SSH too, where launchctl cannot reach the login session.
restart_server() {
  local pids
  pids=$(pgrep -f "Resources/ollama serve")
  if [ -z "$pids" ]; then
    echo "[--] no Ollama server running ; launchd should start one"
  else
    echo "-> stopping the Ollama server (pid $(echo $pids)) ; launchd restarts it"
    kill $pids
  fi
  sleep 3
  run_checks
}

notify() {
  if [ -z "$problems" ]; then
    osascript -e 'display notification "Ollama prêt, modèles sur le volume Models." with title "Mac Studio"' >/dev/null 2>&1
  else
    local msg=${problems//\"/\'}
    osascript -e "display alert \"Mac Studio : installation incomplète\" message \"$msg\nDétail : ~/Library/Logs/studio-check.log\" as critical" >/dev/null 2>&1
  fi
}

# SwiftBar menu : first line is the menu bar title, the rest the dropdown.
# Each action line runs a command in the background, then refreshes.
menu() {
  local out self="$INSTALL_DIR/studio.sh" uid
  uid=$(id -u)
  out=$(WAIT=0 run_checks)
  if echo "$out" | grep -q '^\[!!\]'; then
    echo "Ollama | sfimage=exclamationmark.triangle"
  else
    echo "Ollama | sfimage=checkmark.circle"
  fi
  echo "---"
  echo "$out" | while IFS= read -r line; do echo "$line | font=Menlo size=12"; done
  echo "---"
  echo "Redémarrer Ollama | bash=$self param1=restart terminal=false refresh=true"
  echo "Arrêter Ollama | bash=/bin/launchctl param1=bootout param2=gui/$uid/$SERVICE terminal=false refresh=true"
  echo "Démarrer Ollama | bash=/bin/launchctl param1=bootstrap param2=gui/$uid param3=$SERVICE_PLIST terminal=false refresh=true"
  echo "---"
  echo "Journal d'Ollama | bash=/usr/bin/open param1=-a param2=Console param3=$SERVE_LOG terminal=false"
  echo "Dossier des modèles | bash=/usr/bin/open param1=$MODELS_VOL terminal=false"
  echo "---"
  echo "Modèles installés"
  local names
  names=$(curl -s -m 3 "$OLLAMA_URL/api/tags" 2>/dev/null | grep -o '"name":"[^"]*"' | cut -d'"' -f4)
  if [ -n "$names" ]; then
    echo "$names" | while IFS= read -r n; do echo "$n | font=Menlo size=12"; done
  else
    echo "(aucun, ou Ollama ne répond pas) | font=Menlo size=12"
  fi
  echo "---"
  echo "Rafraîchir | refresh=true"
}

install_self() {
  if [ "$0" != "$INSTALL_DIR/studio.sh" ]; then
    mkdir -p "$INSTALL_DIR"
    cp "$0" "$INSTALL_DIR/studio.sh"
  fi
  chmod +x "$INSTALL_DIR/studio.sh"
  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  cat > "$AGENT_PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$AGENT_LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$INSTALL_DIR/studio.sh</string>
    <string>notify</string>
  </array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
EOF
  plutil -lint "$AGENT_PLIST" >/dev/null || { echo "[!!] invalid $AGENT_PLIST"; exit 1; }
  mkdir -p "$SWIFTBAR_DIR"
  printf '#!/bin/bash\nexec /bin/bash "%s/studio.sh" menu\n' "$INSTALL_DIR" > "$SWIFTBAR_DIR/studio.1m.sh"
  chmod +x "$SWIFTBAR_DIR/studio.1m.sh"
  echo "[ok] menu bar plugin : $SWIFTBAR_DIR/studio.1m.sh (SwiftBar, plugin folder $SWIFTBAR_DIR)"
  launchctl bootout "gui/$(id -u)/$AGENT_LABEL" 2>/dev/null
  echo "[ok] installed : $INSTALL_DIR/studio.sh, checks at every login ($AGENT_PLIST)"
  if ! launchctl bootstrap "gui/$(id -u)" "$AGENT_PLIST" 2>/dev/null; then
    echo "[--] not started now (normal over SSH : no access to the login session) ;"
    echo "     it runs at the next login."
  fi
  echo "     The first notification may ask to allow notifications : accept."
}

case "${1:-status}" in
  status)  run_checks ;;
  restart) restart_server ;;
  logs)    tail -n "${2:-40}" "$SERVE_LOG"; exit $? ;;
  install) install_self; exit $? ;;
  menu)    menu; exit 0 ;;
  notify)
    mkdir -p "$(dirname "$CHECK_LOG")"
    { echo "== $(date '+%Y-%m-%d %H:%M:%S')"; run_checks; } >> "$CHECK_LOG" 2>&1
    notify ;;
  *) echo "usage : studio.sh [status | restart | logs [N] | install | notify | menu]" >&2; exit 2 ;;
esac

[ -z "$problems" ]
