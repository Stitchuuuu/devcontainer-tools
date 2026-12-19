---
paths:
  - "packages/claude-ext-patchs/**"
  - "packages/vscode-ext-patch-starter/**"
  - ".devcontainer/claude/vscode-ext-patchs/**"
  - "packages/devcontainer-sandbox/bin/ext-patches-sync"
  - "packages/devcontainer-sandbox/bin/restore-ext-patches"
  - "packages/devcontainer-sandbox/assets/opt/hooks/**/45-ext-patches.sh"
---

# Extension patchers — lessons

- **Anchor on what survives, not on what sits next to it.** Capture rather
  than spell out (serialiser, module, class name) ; tolerate trailing
  arguments ; prefer a site unique in the whole bundle
  (`setPreferredLocation("panel")`) over a readable neighbour ; inject a
  prologue rather than re-spell upstream code.
- **Retire a sub-fix upstream caught up with on what the bundle says, not on
  a version number** : test the shape read, retire with a message saying so,
  one code path.
- **`@patch-critical` was measured against a host version** : write that
  version next to the marker ; before it blocks a release, re-read the
  current bundle (`grep` in `extensionHostProcess.js`).
- **An artefact naming its target version (`cc<version>-r<n>`) is compared to
  reality when applied** — a stale pin applied 9 patchers « successfully »
  to the wrong extension. Emit the alert last, and repeat it on the
  « already applied » path.
- **`restore-ext-patches` has no `--help`** : any first argument but `--list`
  is a selection, and it restores the pristine files before validating it —
  `--help` un-patches the live extension. Read-only : `restore-ext-patches
  --list`, `ext-patches-sync --status` ; repair : bare `ext-patches-sync`.
