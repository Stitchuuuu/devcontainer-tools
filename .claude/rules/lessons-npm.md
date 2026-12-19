---
paths:
  - "**/package.json"
  - "**/.npmrc"
  - ".github/workflows/**"
  - "packages/devcontainer-cli/**"
---

# npm / npx — lessons

- **`npm pack` drops any file named `.gitignore`** : name templates
  `_gitignore` and rename on write ; keep a test comparing
  `npm pack --dry-run --json` to the folder walk.
- **`npx <pkg> <cmd>` with no version runs the registry's newest, not the
  local copy** (a bare spec is a tag). Repeated commands carry a range or an
  exact version (`@0.x` — no `^`, no `>`).
- **Never an absolute path as npx's first positional argument** : npx takes
  it for an installed bin and hands the file to `sh`. Local tarball :
  `npx --yes --package /path/x.tgz -- <bin> <args>`.
- **A nested npm inherits the parent's `npm_config_*`** (`dry_run`,
  `registry`, `cache`, `production`…) : every `spawn('npm'|'npx')` in a test
  cleans them, with a comment naming which.
- **Per-platform native binaries cannot satisfy both sides of the bind
  mount** (`node_modules/` is shared Mac / container ; installing one
  platform's brick removes the other's). Coexistence : `npm pack` the other
  platform's package and extract it by hand. Weigh it when picking a
  dependency (CLAUDE.md, Dependencies).
- **Publishing from CI : trusted publishing (OIDC) + `npm stage publish`,
  « npm publish » left unchecked on npmjs.com.** `permissions: id-token:
  write`, `setup-node` with `registry-url`, `node-version: '24'` as a
  literal (never `node-version-file`). Registration : account without `@`,
  repo without owner, workflow file name (renaming it → `E404`). Floors :
  npm ≥ 11.5.1 (OIDC), ≥ 11.15.0 (staging) ; staging keeps provenance.
