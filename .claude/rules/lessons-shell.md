---
paths:
  - "**/*.sh"
  - "**/bin/**"
  - "**/hooks/**"
  - "**/*.zsh"
---

# Shell scripts — lessons

- **A script the user runs on the host uses paths relative to the cwd, never
  `/workspace/…`** (a mount point that exists only in the container ; the
  host path is unknown, `$HOST_WORKSPACE_PATH` gives it). Shape :
  `#!/usr/bin/env bash`, `set -euo pipefail`, a header « run from repo root
  on host », every path `./…` or `$(pwd)/…`. Commands to be *pasted* into the
  user's zsh take the opposite shape — see the memory on pasted shell blocks.
- **An unquoted heredoc (`<<EOF`) cannot carry backticks, not even in a
  comment** : they are command substitution. `init-firewall.sh` ran a bare
  `ipset add` as root at every boot for three sessions this way. `<<'EOF'`
  when nothing expands ; `<<EOF` only with no backtick in the body. Audit :
  `awk '/<<EOF/,/^EOF$/' <file>` then grep for a backtick.
- **Brace every `$var` followed by a non-ASCII character : `"${p}…"`.**
  macOS bash 3.2 absorbs the UTF-8 bytes of `…` `—` `→` into the name ; under
  `set -u` that is an `unbound variable` abort naming a mangled variable.
  `bash -n` does not catch it. Sweep :
  `grep -nP '\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7F]' <file>` (read the hits).
- **A flag in a usage header but absent from the parser does what the
  default does** — `ext-patches-sync --status` (« do nothing ») rewrote the
  extension. When a script gets its first flag, parse `"$@"` and refuse an
  unknown option (`exit 64`) in the same commit. Before trusting a flag you
  did not write, grep for `$1` / `getopts` / `case`. « Baked and executable »
  is no coverage : add an env seam so a suite can drive the behaviour.
- **A debug block never decides the exit code ; `writer | head -n` under
  `pipefail` fails intermittently** (SIGPIPE 141 once the output passes the
  64 KiB pipe buffer). Every diagnostic block ends `|| true`, the script ends
  `exit 0`, `sed -n '1,30p'` instead of `head -30`, and a lifecycle fragment
  re-prints `rc=$?`, never an invented code.
- **A background subshell meant to be killed never runs a blocking
  foreground command** : non-interactive bash defers the signal until it ends
  (`while sleep 30` held `devc-hook` 30 s after « done »). Use
  `sleep & ; trap … TERM ; wait $!`.
- **A host script never runs `git worktree prune`, `gc` or any repo-wide git
  maintenance** : `.git` is bind-mounted, the container's worktree paths do not
  exist on the host, prune deletes their registrations (~40 worktrees of six
  sessions lost once). Remove only your own worktree, by path ; the test
  registers a missing-path worktree and asserts it survives.
