---
paths:
  - "packages/devcontainer-sandbox/**"
  - "packages/devcontainer-cli/templates/**"
  - "**/Dockerfile"
---

# Base image (devcontainer-sandbox) — lessons

- **An edit under `packages/devcontainer-sandbox/{bin,assets,stacks}/`, its
  `Dockerfile` or `cc-versions.json` ends the reply with one line** :
  « image impacted — on the Mac : `wtf base build`, then Rebuild Container »
  (`wtf base dev` if not on dev yet ; `wtf base status` tells). Host only —
  never run them yourself.
- **A new assertion in `test/` is delivered with its row in
  [TESTING.md](../../packages/devcontainer-sandbox/TESTING.md), same commit.**
  Left column byte-identical to the label the suite prints, right column the
  mechanism ; group only assertions differing by one parameter, values named
  in a sub-table ; cross-check against the runtime output.
- **A lifecycle hook has no proxy.** `HTTPS_PROXY` comes from
  `/etc/profile.d/devcontainer-proxy.sh`, sourced only by login shells ; a
  `devc-hook` fragment's `curl` fails at the connection, deterministically
  (`--retry` does nothing). Source that file when `HTTPS_PROXY` is unset ;
  test by running the phase (`devc-hook on-create`), never by hand in a
  login shell.
- **`LABEL`s and the `ARG`s feeding only them go at the bottom of a
  Dockerfile**, re-declared there. An ARG above the RUN steps rebuilds
  everything on each version bump (57 s → 0,33 s once moved) and splits the
  cache between builds that pass it and builds that don't.
- **A file the image ships, copied into a project, shadows or overwrites
  it** (`sync-skills` keeps the project copy ; the firewall bake copies
  `firewall/` over the image's). In a migrated tree remove every copy
  (`_lib.sh:slim_tree`), keep only what the image still calls.
- **« The project copy is dead » says nothing about the copy that replaces
  it** : open the image's copy and run the same check on it.
- **Before a migration deletes project copies, the plan carries one row per
  file** — pair by path suffix + md5 + `diff` both ways + last commit date ;
  verdict promote / adopt / drop / keep, destination and reason — before
  anything is played.
- **Phase timing : « done » bounds the fragments, not the phase process.**
  Before accusing VS Code of dead time between phases, `time devc-hook
  <phase>` against a fake `DEVC_BASE_HOOKS`.
