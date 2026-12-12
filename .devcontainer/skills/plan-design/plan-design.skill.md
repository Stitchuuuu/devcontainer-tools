# Plan design — the pieces of a plan, picked by a program

A plan is made of **pieces** with a fixed shape (brief, data model, wireframes, test strategy,
acceptance…). The catalogue holds 26. This skill says which ones a request needs, writes where
they go, and refuses a plan that still has something « to be designed ».

Everything is a program, Node built-ins only, no model call. This page only says **when** to run
it : Kev, a script or an orchestrator runs the same commands without the skill.

```bash
PD=/workspace/.devcontainer/skills/plan-design/plan-design.mjs
```

## Arguments

$ARGUMENTS

The request, or a plan directory already scaffolded. Empty : the request of this conversation.

## When

In plan mode, **phases 2 and 3** (design), for any request above a one-line change — **before**
`/prepare-plan`, which only routes and scaffolds. `/prepare-plan` then receives a finished design
instead of its fallback « no approach captured — first session will design it ».

A **bugfix** stays on one screen : six pieces, no page, no folder. An unknown cause is a
`research` plan first.

## The commands, in order

**1. Type the request.** One of `bugfix feature app refactor migration research ops docs`, written
in the plan's first line. Two when two fit (`feature,migration`) : the pick is their union.

**2. Answer the facts.** 13 yes / no facts about the request, each from the request and the
exploration — never from a guess.

```bash
node $PD facts --type feature > facts.json
```

Fill `answer` (`"yes"` / `"no"`) and, wherever you can, `why` in the request's own terms (« adds
the `Loan.photo` field to the stored document ») : it becomes the line Kev reads. `"needed": true`
marks the facts this type cannot do without ; the others may stay `null` and the type's default
stands. Two facts have a second question, asked only on a yes (`data-converted`, `new-look`).

**3. Pick.**

```bash
node $PD pick --type feature --facts facts.json
```

Prints « Pieces of this plan » : all 26 on one line each, `in` / `out`, and a why. The type gives
the default, a fact overrides it in both directions, and an `out` always cites a fact — never
« not needed ». `--json` gives the same pick to a program. Exit 2 names the facts still missing.
Kev brings a piece in by saying so : set its line to `in` with his words as the why.

**4. Write the pieces.**

| Plan kept as | Where the pieces go |
|---|---|
| text only (no file) | the pick table and the pieces are the plan text ; pictures in the scratch folder, linked |
| one prompt file | the pieces replace its « Approach » |
| a scaffolded plan | `node $PD init <plan-dir> --type … --facts facts.json --docs <app>/docs` |

`init` writes `<plan-dir>/design/DESIGN.md` — the table, then one section per piece picked in, from
`templates/pieces/` — and `design/diagrams/`, `design/wireframes/`, `design/mockups/`. Each section
opens with a comment saying what the piece holds ; replace every `TBD`.

**Five pieces outlive the plan and are never written in it** : architecture (6), data model (7),
sequence or state (8), stack (14), layout and « where is what » (15). Write them from the start as
**committed pages of the app's `docs/`** (`ARCHITECTURE.md`, `DATA.md`, `FLOWS.md`, `STACK.md`,
`WHERE.md`, or the page the app already has) with their pictures beside them ; `DESIGN.md` only
links them. `plans/` is not versioned : a committed page never links back into it.

**5. Close.**

```bash
node $PD check <plan-dir>/design/DESIGN.md
```

Exit 0, or 1 with one line per breach (`file:line piece N Name : what`) :

- a piece missing from the pick table, or a line that is neither `in` nor `out` ;
- a piece picked in with no section, or with « TBD », « to be designed », « first session will
  design it » ;
- an `out` whose why cites no fact ;
- an acceptance line that names no check (`— check : <command or test>`) and is not
  `Kev's eyes : <why a machine cannot judge it>` ;
- an open question that is neither `→ card : <id>` nor `→ spike : session <id>` (no question :
  `- none` under `### Open questions`).

**A plan that fails the check is not shown.**

**6. Show it to Kev, read his answer.** A plan with a picture or a choice for Kev gets its
validation page ; a text-only plan (bugfix, ops) skips it.

```bash
node $PD page <plan-dir>                      # writes design/validation/, prints the address
node $PD approved <plan-dir>                  # exit 0 only when Kev approved
node $PD done <plan-dir> <card-id> "<what>"   # after a change : the card shows « Fait »
```

`page` refuses a plan the check refuses. It writes the cards in order — the pick (every `out`
line tickable « je la veux »), one card per visual piece with its picture (`ok` / `à changer` /
`question`), the scope (`ok` / `en rentrer une`), « go » — the server stub under
`apps/cours-kevledev/.tmp/<plan>-design/` and the address in the plan's `wtf plan pages`.
`approved` prints one line per blocking card : a card on « à changer » or « question », a scope
to widen, a piece ticked in or out that is not settled in `DESIGN.md`, « go » not ticked. After a
change, `done` fills the card's « Fait » and Kev re-validates on the same page. Then hand over to
`/prepare-plan`.

## Who draws what

| Piece | Made with |
|---|---|
| 6 architecture, 8 sequence or state, the diagram of 7 and 22 | the **diagram** skill : `.excalidraw` + SVG / PNG export |
| 10 wireframes | the diagram skill's helper, one `.excalidraw` per screen — or an HTML wireframe page |
| 11 style question, 12 mockups | real HTML and CSS on the app's tokens, captured with the **visual-loop** scripts in the agent browser, light and dark, phone and desktop |
| 13 graph of numbers | the **dataviz** skill : an inline SVG chart, the source of the numbers under it |
| everything else | text, in the piece's template |

A UI piece is never text alone, and a picture of a real thing starts from a reference.

**Icons in diagrams** : the diagram skill cannot embed an image today. Until it can, an « imagé »
picture is an HTML / inline SVG page, and `.excalidraw` keeps the plain technical diagrams.

## Files

- `catalogue.mjs` — the 26 pieces (`name`, and `nameFr` shown on the validation page), the default of each per type, the 13 facts
- `pick.mjs` — the pick rule ; `check.mjs` — the closing check ; `plan-design.mjs` — the commands
- `templates/DESIGN.md`, `templates/pieces/NN-<piece>.md` — what `init` writes
- `validation.mjs` — the page's cards and the reading of the answers ; `templates/validation/` — the page `page` copies
- `test/` — `node --test` from this folder
