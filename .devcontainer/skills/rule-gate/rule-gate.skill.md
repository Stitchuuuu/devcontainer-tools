# Rule gate — the rule kit of an app, installed and run by a program

The rules of an app that a program can check : comments first (the eight kinds),
the generic style rules with their `gate-ignore` waivers, Kev's format (tabs,
no `;`, single quotes) through Prettier, the doc references, and the tests a
change reaches. This page only says **when** to run **which command** : the work
is done by `rule-gate.mjs` and by the kit it copies, which run without any
model — by hand, from a hook, from an orchestrator.

## Arguments

$ARGUMENTS

The app's folder. Empty : the app this session works in ; ask when there are several.

## The commands

```
node /workspace/.devcontainer/skills/rule-gate/rule-gate.mjs install <app-dir>
node /workspace/.devcontainer/skills/rule-gate/rule-gate.mjs check <app-dir> [--base <ref> | --staged | --release <ref> | --all]
```

In an app with the kit, the same gate is `npm run gate -- <mode>`. It runs four
steps, every one even after a red one : **format** (Prettier), **style** (the
rules), **doc refs** (every `path:NN` and relative link resolves, none goes
into `plans/`), **tests** (by layer, L1 unit to L4 browser ; an absent layer
prints as absent). Its last line : `gate : green`, or `gate : RED — <steps>`.

Exit code, the same everywhere : **0** green · **1** a step refused something ·
**2** not measured (Prettier missing, a bad ref, a file that does not parse, a
`.vue` or `.astro` file, a `.svelte` file without `prettier-plugin-svelte`).
2 is never a pass : say so, fix the setup, run again.

`--all` judges one file list in every step : the tree under the config's roots,
less dot-folders, `node_modules`, `dist`, `build`, `coverage` and **what git
ignores** — a git-ignored `bench/` is neither styled nor tested.

## When — the three moments

| Moment | Command | What it judges |
|---|---|---|
| A new app is created | `install <app-dir>`, then `npm install` in the app, then **plant a breach and see the gate red once** — a gate that has never been red has never been tested | |
| End of a session, before « done » | `npm run gate -- --base <ref>` — `<ref>` is the commit the session started from | format and style of the changed files, the doc refs, the tests the change reaches |
| Before a commit | `npm run gate -- --staged` — the pre-commit hook `install` wrote runs it | the same, for what the commit holds ; a staged file changed again since is NOT MEASURED (the gate reads the disk) : stage the rest or `git stash --keep-index` |
| A release | `npm run gate -- --release <last tag>` | format and style of the whole tree, the doc refs, the full suite or the scoped one |

The tests a change reaches : the changed test files, the tests that import a
changed file (directly or through other files), and the tests a `tests.map`
line of `tools/gate/rules.config.mjs` ties to a changed path. The runner prints
« 14 of 73 files : 3 changed, 9 import `model/dates.js`, 2 mapped from `data` »,
then each file and why, what it left out, and a changed source no test reaches.
No test run is a failure — unless the change holds no code at all (a page, a
data file nothing maps), which it says. A test file that fails to load under a
`package.json` with a `pretest` is named with it (`--json` : `pretest: { dir,
script }`) : the runner never runs that script — run it once yourself, then
rerun ; the file counts as failed meanwhile. A package's `--import` and `--require` / `-r`
in its `test` script are passed to its own files (`--json` : `selection.nodeFlags`) ; other
flags are not. `check` runs git, and the app's tests, with `GIT_OPTIONAL_LOCKS=0` : a
repository nested in the app keeps its index. The runner hands the tests no other
`GIT_*` variable : a hook's `GIT_DIR` / `GIT_INDEX_FILE` never reach a test's git.

At a release the gate decides, and prints one line : `full suite : yes,
\`package-lock.json\` changed` (a `tests.wide` path), `… reached by no test`, or
`first release, no tag yet` (any tag reachable from HEAD ends it ; in a monorepo
set `tests.tagPrefix` to count only the app's) ; else `scoped : 31 of 73 files, no wide path
touched`. Do not override it silently : if you disagree, say so and run
`--all`.

Quote the totals block and the waiver list in the session's report. A red gate
is a not-done state : fix it, never commit around it.

## Enough tests ? Too many ? — answered in the LOG at every session end

1. **Enough** — every acceptance line of the plan has a test, and that test was
   **seen red** : break the feature once by hand, watch it fail, restore. A test
   never seen red is not counted.
2. **Not hollow** — no test asserts only the kind of a thing ; no test double
   richer than the real object.
3. **Too many** — two tests red for the same single break at the same layer :
   one goes. A concern tested above its lowest reachable layer moves down. A
   new test file where a case in an existing one would do is argued for.
4. **Cost** — the suite time before and after.

The LOG line : « Tests : +6, −2 (duplicates of `dates.test.js`), suite 12,3 s →
12,9 s. Enough : yes, the 4 acceptance lines each have a test seen red. »

## What `install` does

Copies into the app, which then owns its copy :

- `tools/gate/` — `gate.mjs` (the four steps, one totals block), `style-gate.mjs`
  (the rules), `format.mjs` (Prettier on the files of a run),
  `check-doc-refs.mjs`, `run-tests.mjs` (`node:test`, by layer, scoped by
  `graph.mjs`, the import graph), `comments.mjs` and `files.mjs` (what they
  read), `rules.config.mjs` (roots, ignored paths, budgets, rules only
  measured, test layers, `map` and `wide`, the pages whose refs are checked) ;
- `docs/dev/rules/` — the rules : `comments.md` (the eight kinds of comment),
  `code-style.md` (format, names, idioms), `structure.md`, `tests.md` (and how
  the gate scopes them), `dependencies.md` ; each has a French twin `<name>.fr.md` beside it, and ends
  with the program that checks it, or « read, not checked » ;
- `.prettierrc` ;
- `tools/gate/KIT` — the `kit version` line, to diff against a later kit ;
- in `package.json` : the scripts `format`, `style` and `gate`, and prettier pinned —
  with `prettier-plugin-svelte` pinned when the app uses Svelte (a `.svelte` file,
  or `svelte` in one of its `package.json`) ;
- in a git repository, a `pre-commit` hook running `gate.mjs --staged`.

**It never overwrites.** If one of these exists — a pre-commit hook included —
it lists them and writes nothing : merge by hand, run it again. It installs into an app that has a
`package.json` ; it is not for a running project whose tree already breaks the
rules — that is an audit first.

Once installed the app needs nothing from this skill :

```
npm run gate -- --base <ref>                      the gate, end of a session
npm run format                                    the whole tree, check only
npm run style                                     the whole tree
node tools/gate/format.mjs --all --write          rewrite in the app's format
node tools/gate/run-tests.mjs --changed <ref>     the tests a change reaches, alone
node tools/gate/run-tests.mjs --all --json        { "totals": { pass, fail, skip } }
node tools/gate/gate.mjs --base <ref> --json      { "totals": { errors, warnings, infos, pass, fail, skip } }
```

## When the gate is red

1. **Format** : `node tools/gate/format.mjs --all --write`. Never fix format by hand.
2. **Style** : each refusal prints the file, the line, what was found and the
   fix. Read `docs/dev/rules/comments.md` before touching comments : the fix for
   the ratio is cutting narrative, never stripping a JSDoc.
3. **A real exception** : `// gate-ignore <rule-id> — <reason>` on the line above
   (`gate-ignore-file` for the file). The reason says what is different here :
   12 characters at least, not a filler word, not the rule restated. Every
   waiver is printed at every run and Kev reads them ; a waiver that no longer
   waives anything is reported stale — delete it.
4. **Doc refs** : each `FAIL` names the page, its line, and the reference. Fix
   the reference ; a link into `plans/` is replaced by the fact it pointed at.
5. **Tests** : the failure block names the file, the test, the message and the
   line. A file that fails to load counts as a failed test.
6. **Never** widen a rule, add a path to `ignore`, `skip` or `wide`, or move a
   rule to `measured` to get green : those are Kev's decisions, asked with the
   count in hand.

## The rules

`ts/comment-ratio` (0.20 in a file's body ; header, JSDoc and tests out) ·
`ts/jsdoc-form` (a JSDoc on every function, method and class, in shape) ·
`comments/colour-glyph` (no emoji, no U+26A0 : the marker is `CAREFUL:`) ·
`docs/see-anchor` · `docs/page-budget` (200 lines, `STACK.md` exempt) ·
`lessons/entry-budget` · `gate-ignore/no-reason` · `gate-ignore/unknown-rule`.

**Components** (`.svelte`) : Prettier's Svelte plugin (the one the component's
nearest `package.json` resolves, else the app's root, else the skill's), and `ts/comment-ratio`, `ts/jsdoc-form`, `comments/colour-glyph` and
`docs/see-anchor` on their `<script>` blocks (`<script module>` and `lang="ts"`
included) at the component's own line numbers ; the
markup and `<style>` are not judged. Each rule — and `format` — has a switch in
`components` of `rules.config.mjs` : off is « off by config », listed, not a 2.
A `.vue` or `.astro` file is « not measured » : exit 2.

## Changing the kit

The source is `kit/` in this folder ; its tests are `node --test` here, one
fixture red and one green per rule. This folder follows its own kit : run
`rule-gate.mjs check .` from it before committing.
