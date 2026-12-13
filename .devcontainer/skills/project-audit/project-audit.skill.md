# Project audit — a running app measured, and its code-check page

A read-only audit of an app that already runs : six axes, each line a number
with where it was read, then a page of five cards where Kev checks that the
app is readable and could be taken over. The output is a proposal Kev accepts,
drops or postpones item by item ; applying it is a separate plan per app.

Everything is a program, Node built-ins only, no model call. This page only
says **when** to run **which command**. The judgement — which findings matter,
the five « where would you change… ? » questions — is the session's.

```
PA=/workspace/.devcontainer/skills/project-audit/project-audit.mjs
```

## Arguments

$ARGUMENTS

The app's folder. Empty : ask which app.

## The one rule

**Nothing is written inside the audited app** : no `npm install`, no formatter
with `--write`, no kit installed, no branch, no commit. The programs only read
it ; a test asserts it (git status and a file listing of a fixture app, equal
before and after). Snapshot the app's `HEAD`, `git status --porcelain` and its
plans folder before and after the session anyway, and quote both.

## The commands

| When | Command | What it gives |
|---|---|---|
| First, once | `node $PA measure <app> --json > <work>/measures.json` | every axis, and the facts the page needs ; runs the kit's gate once (`--all`, from outside — the tests of the app included, about a minute for a large app) |
| The measures page | `node $PA measure <app> --measures <work>/measures.json > <audit>/MEASURES.md` | the six tables — Rules, Gate, Docs, Layout, Tests, Plans — each row What · Value · Source ; `--measures` renders the saved run, no second gate run |
| After the findings | `node $PA page <app> --out <audit>/page --questions <audit>/where.json --measures <work>/measures.json` | the code-check page and its stub ; prints the address and the seed |

`--plans <dir>` when the app's plans are not in `/workspace/plans/<app name>`.
`--kept <dir>` (repeatable) for a folder of the app holding fixture code under
another name — test or benchmark material, e.g. `--kept scripts/quality-tasks`.
`--seed <n>` to draw the same random file again. `--pages <dir>` only in tests.

## The six axes

Code under a folder named `archive`, `archives`, `vendor` or `third_party` is
**kept, not live**, and so is fixture code — under `fixtures`, `__fixtures__`,
`testdata` or a `--kept` folder : each is counted once on its own (Layout
« Kept code », « Fixture code »), its share named in the Gate counts, and left
out of the live style, the largest files, the agent rule files, the files
picked for the page and what no test reaches. Git-ignored files are out of
every count (git's list in a repository ; a folder with no repository is walked
whole). Code in a language the kit does not judge (`.py .sh .zsh .swift .go`
…) is live code : counted, among the largest files and the page's picks.

- **Rules** — format or lint config shipped, rule pages, agent rule files
  (dot folders read ; those under a `template/` listed apart, product content) ;
  the style actually in use (lines ending with `;`, tabs against spaces) ;
  session prompts that name a rule file.
- **Gate** — `rule-gate.mjs check <app> --all --json`, run from outside with
  the skill's kit : the verdict, the format count (Prettier, check mode only),
  each style rule's breaches, waivers, doc refs, tests ; the share of live code
  lines the kit does not judge (other languages, `.vue`). Exit 2 of the gate is
  « not measured », never a pass.
- **Docs** — the doc set of the maintainability defaults, present, absent or
  over the 200-line cap (STACK exempt ; each package's README is a page) ; pages opening with `## Files` ; dead
  references.
- **Layout** — files per folder, the largest code files, folders named for a
  kind of code, top-level folders outside the default tree, small files with
  one consumer, the code the kit does not judge by language.
- **Tests** — test files, each package's `test` script and the setup the kit's
  runner skips (`pretest`, `--import` and other node flags), the layers with
  their counts, the run's wall time beside the per-file sum, failures, code
  files no test reaches, « not tested » stated ; a suite the kit does not run
  (`run-all.sh`, a `Makefile` `test` target, a pytest config) named with its
  command, « not measured » ; test files in other languages ; the plans
  folder's tests that import the app, listed, never run ; what each CI
  workflow tests, and the packages no workflow tests.
- **Plans** — each `STATUS.md` of the plans folder by the first status mark of
  each cell (a copy under a `backup…` / `…snapshot` folder named, not counted),
  each plan's last written date (its newest `.md`), plan folders with no
  `STATUS.md` (none when the plans folder itself holds one : it is one plan),
  whether a finished plan has its recap (under the plan's, the app's or the
  plans folder's name), host steps still pending — numbered or `R<n>` rows, or
  bullets (0 host files is a reading too) — and the open `[ ]` boxes of each
  `STATUS.md`, `TEST-PLAN*` and `UPDATE*` file.

## The findings

One page, `PROPOSAL.md`, the most costly first. Each finding : the fact (a path
and a number from `MEASURES.md`), what fixing it costs (files and lines,
mechanical or judgement, between two releases or not), the proposal, and a slot
for Kev's `do` / `drop` / `later`. A finding without a number is not a finding.
The ones worth a decision also become question cards (at most ten).

## The code-check page

Five cards, generated : **the tree** (two levels with counts, the five largest
files, `docs/WHERE.md` beside it or « absent », the differences between the
two) ; **where is what** (the five questions of `--questions`, each with the
answer the docs give and a link, or « the docs do not say ») ; **files picked
by rule** (largest source, most imported, most recently changed, one test, one
drawn with its seed — the first 80 lines of each) ; **the rules** (each with its
breach count, the waivers, the rules only measured) ; **the tests** (layers,
counts, time, failures, what no test reaches).

`--questions` is a JSON array of exactly five
`{ "question", "answer", "docs" }` — `docs` the page that answers, relative to
the app, or left out when the docs do not say.

Answers per card : `fine` / `add a rule` / `re-order` / `question`. The page
is served by the review server (port 25100) under `/drafts/audit-<app>/` ;
saving writes `answers.json` and `ANSWERS.md` beside the cards. An answer
triggers work in the app's own plan, never from this skill.

## Changing this skill

`node --test` from this folder ; it follows the rule kit :
`node /workspace/.devcontainer/skills/rule-gate/rule-gate.mjs check . --all`
before committing.
