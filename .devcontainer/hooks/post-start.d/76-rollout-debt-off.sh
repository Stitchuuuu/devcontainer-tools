#!/usr/bin/env bash
# @name rollout-debt-off
# @phase post-start
# @required false
# @description Withdraw the rollout-debt SessionStart hook that 75-skills-sync merges back at every boot (sync-skills is append-only, and disabling the whole prepare-plan skill would also drop /prepare-plan and its model-availability hook). Plans « à trier » (open rows, untouched for 7 days) are listed for Kev instead, outside Claude's context (zsh login, wtf plans dormant). Delete this file to bring the signal back. Idempotent.

set -eE

SETTINGS="${DEVC_CLAUDE_HOME:-/home/node/.claude}/settings.json"
[ -f "$SETTINGS" ] || { echo "- no $SETTINGS — nothing to withdraw"; exit 0; }
command -v python3 >/dev/null 2>&1 || { echo "⚠ python3 missing — rollout-debt hook left in place"; exit 0; }

python3 -c "
import json, sys
path = sys.argv[1]
try:
    with open(path) as f:
        s = json.load(f)
except (ValueError, OSError) as e:
    print('⚠ settings.json unreadable — rollout-debt hook left in place: ' + str(e))
    raise SystemExit(0)
hooks = s.get('hooks', {})
entries = hooks.get('SessionStart', [])
def is_debt(entry):
    return any(h.get('command', '').rstrip().endswith('prepare-plan/rollout-debt.js')
               for h in entry.get('hooks', []))
kept = [e for e in entries if not is_debt(e)]
if len(kept) == len(entries):
    print('✓ rollout-debt hook already off')
    raise SystemExit(0)
if kept:
    hooks['SessionStart'] = kept
else:
    del hooks['SessionStart']
with open(path, 'w') as f:
    json.dump(s, f, indent=2)
print('✓ rollout-debt hook withdrawn from settings.json (%d entry)' % (len(entries) - len(kept)))
" "$SETTINGS"
