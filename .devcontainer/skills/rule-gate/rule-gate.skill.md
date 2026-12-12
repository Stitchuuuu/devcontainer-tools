# Rule gate — the rule kit of an app, installed and run by a program

The rules of an app that a program can check : comments first (the eight kinds),
the generic style rules with their `gate-ignore` waivers, and Kev's format (tabs,
no `;`, single quotes) through Prettier. This page only says **when** to run
**which command** : the work is done by `rule-gate.mjs` and by the kit it copies,
which run without any model — by hand, from a hook, from an orchestrator.

## Arguments

$ARGUMENTS

The app's folder. Empty : the app this session works in ; ask when there are several.

## The commands

```
node /workspace/.devcontainer/skills/rule-gate/rule-gate.mjs install <app-dir>
node /workspace/.devcontainer/skills/rule-gate/rule-gate.mjs check <app-dir> [--base <ref> | --all]
```

Exit code, the same everywhere : **0** green · **1** a rule refused something ·
**2** not measured (Prettier missing, a bad ref, a file that does not parse).
2 is never a pass : say so, fix the setup, run again.

## When

| Moment | Command |
|---|---|
| A new app is created | `install <app-dir>`, then `npm install` in the app, then **plant a breach and see the gate red once** — a gate that has never been red has never been tested |
| End of a session, before « done » | `check <app-dir> --base <ref>` — `<ref>` is the commit the session started from |
| Before a commit | the same command |
| A release | `check <app-dir> --all` (the default when neither flag is given) |

Quote the last line (`rule gate : format … · style …`) and the waiver list in the
session's report. A red gate is a not-done state : fix it, never commit around it.

## What `install` does

Copies into the app, which then owns its copy :

- `tools/gate/` — `style-gate.mjs` (the rules), `format.mjs` (Prettier on the
  files of a run), `comments.mjs` and `files.mjs` (what both read),
  `rules.config.mjs` (roots, ignored paths, budgets, rules only measured) ;
- `docs/dev/rules/comments.md` — the eight kinds of comment ;
- `.prettierrc` ;
- `tools/gate/KIT` — the `kit version` line, to diff against a later kit ;
- in `package.json` : the scripts `format` and `style`, and prettier pinned.

**It never overwrites.** If one of these exists, it lists them and writes
nothing : merge by hand, run it again. It installs into an app that has a
`package.json` ; it is not for a running project whose tree already breaks the
rules — that is an audit first.

Once installed the app needs nothing from this skill :

```
npm run format                                    the whole tree, check only
npm run style                                     the whole tree
node tools/gate/format.mjs --all --write          rewrite in the app's format
node tools/gate/style-gate.mjs --base <ref>       what changed since <ref>
node tools/gate/style-gate.mjs --all --json       { "totals": { errors, warnings, infos } }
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
4. **Never** widen a rule, add a path to `ignore`, or move a rule to `measured`
   to get green : those are Kev's decisions, asked with the count in hand.

## The rules

`ts/comment-ratio` (0.20 in a file's body ; header, JSDoc and tests out) ·
`ts/jsdoc-form` (a JSDoc on every function, method and class, in shape) ·
`comments/colour-glyph` (no emoji, no U+26A0 : the marker is `CAREFUL:`) ·
`docs/see-anchor` · `docs/page-budget` (200 lines, `STACK.md` exempt) ·
`lessons/entry-budget` · `gate-ignore/no-reason` · `gate-ignore/unknown-rule`.

Not in the core : `.vue` and `.svelte` files — a stack pack.

## Changing the kit

The source is `kit/` in this folder ; its tests are `node --test` here, one
fixture red and one green per rule. This folder follows its own kit : run
`rule-gate.mjs check .` from it before committing.
