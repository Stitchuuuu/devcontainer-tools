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
node $PD phases <plan-dir> [--for start|close|row:<id>] [--json]   # each phase and its state
node $PD attach <plan-dir> --phase <p> [--row <id>] [--step <id>] [--holds <row,row>] [--kind <k> --src <path|url> --label "<text>"]
```

`page` refuses a plan the check refuses. It writes the cards **by phase**, under a strip of the
five phases (the last two dashed : they come during the orchestration, on the questions page) :

- **1 · Pré-conception** — the pick (every `out` line tickable « je la veux »), **Les règles du
  projet** (`rules` : piece 17 and the app's `docs/dev/rules/` pages), **Comment c'est conçu**
  (`solution` : pieces 5 and 9, a link to the cards of 4, 6, 7), the visual pieces 4, 6, 7, 13,
  **La pile et où est quoi** (`stack` : pieces 14 and 15, else the app's `STACK.md` / `WHERE.md`),
  the scope (`ok` / `en rentrer une`). A card with no source is not made ; the three new ones are
  marked « nouveau » until answered. The app's docs folder is the one `DESIGN.md` links (`init --docs`).
- **2 · Maquettes** — pieces 10, 11, 12 ; **3 · Parcours** — piece 8. A phase with no card says
  « sans objet » and why.
- then « go ».

It also writes the server stub under `apps/cours-kevledev/.tmp/<plan>-design/`, the address in the
plan's `wtf plan pages`, and the plan-level entries of `<plan>/phases.json` (below). `approved`
(the same as `phases --for start`) prints one line per card that holds the start : a card **of
phase 1** on « à changer » or « question », a scope to widen, a piece ticked in or out that is not
settled in `DESIGN.md`, « go » not ticked. A mockup or flow card on « à changer » does not hold
« go » : it holds the rows its entry names in `holds` (`phases --for row:<id>`). After a change,
`done` fills the card's « Fait » and Kev re-validates on the same page ; when Kev answers that card again (its choice or its note changes), its « Fait » comes off `done.json` and the card reads « à changer » (a note still being typed when `done` runs takes it off at its next keystroke). Then hand over to
`/prepare-plan`.

## The phases and their record

| Phase | Its pieces, its cards | What it holds (`blocks`) |
|---|---|---|
| `predesign` Pré-conception | every piece but 8, 10, 11, 12 ; `pick`, `rules`, `solution`, `stack`, `scope` | `start` : « go » |
| `mockups` Maquettes | 10, 11, 12 | `rows` : the rows of its `holds` |
| `flow` Parcours | 8 | `rows` : the rows of its `holds` |
| `final` Affichage final | a row's « à juger » card, questions page | `none` |
| `test` Vrai test | the same card | `close` : the end of the orchestration |

`<plan>/phases.json` records what each phase declared — never a verdict, which is read from the
answers by card id (the validation page's `design/validation/answers.json` and `done.json`, the
questions page's `questions/answers/<id>.json` or `questions/answers.json`). Its states :
`skipped` sans objet · `to-prepare` à préparer · `shown` montrée · `to-change` à changer ·
`redone` refaite, à revalider · `ok` ; the picture : `plans/vigia/cadrage/proposals/validation-gates/phase-states.fr@2x.png`
(the workspace's plans folder, not versioned).

```json
{ "v": 1, "entries": [
	{ "phase": "mockups", "row": null, "cards": [{ "id": "piece-12", "in": "validation" }],
	  "documents": [{ "kind": "mockup", "src": "plans/demo/design/mockups/home.html", "label": "L'accueil" }],
	  "holds": ["3"], "addedAt": "2026-12-20T20:00:00.000Z", "by": "plan-design" },
	{ "phase": "flow", "row": null, "skip": "une seule étape pour Kev" }
] }
```

An entry is keyed by `(phase, row)` (`row` null : the whole plan). A document's `kind` is one of
`plan rules design stack mockup flow capture changes target`, its `src` a path from the repository
root or an `http(s)://` address — the plan's attachments, which grow as it goes ; the card of
that phase shows them at its next load. `page` rewrites only its own cards and adds its documents ;
`attach` adds one document (the same `src` twice is one) ; both write in one step. `attach --holds
3,4` (mockups and flow only, rows merged, no duplicate) and `--step <id>` (a step of the plan's own
list when it has one) write the entry alone : no `--src` then. **Who writes what** : `holds` is
written by the scoping session, when it cuts the rows — never a row's session ; `attach` is called by
the scoping session for the phase 1–3 documents `page` does not find, by a row's session only for
what the guess cannot find, never by the orchestrator. **Every gesture has its command and its
manual way** : `wtf plan phases`, `wtf plan attach …` from the plan folder, or edit `phases.json`
by hand following the example — a hand edit in the same second as a `page` or an `attach` can be
lost.

**The steps by kind of work** sit beside the five phases : `kind` (`feature fix app release
research refactor restyle rules`), `steps` (a plan's own list : one added, one skipped with its
reason, one moved) and `includes` (what a release wraps). vigIA owns them — its
`src/phases/steps.defaults.json` holds each kind's default steps, `vigia steps add | skip | move |
kind` writes them, `vigia steps <plan>` shows each one's state ; `v` stays `1`. plan-design checks
their shape, never computes a step, and **keeps them** : `page` and `attach` write back every
top-level field and every entry field they do not know (an entry's `step`), as they were.
`phases` prints the kind on its first line.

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

## The design dossier

Before any orchestration, the design session writes the plan's dossier : `design/dossier.json`
(vigIA's contract `docs/contracts/design-dossier.md` gives every field). **Every element carries its
`why` (one line, for the card) and its `detail` (paragraphs, readable alone)** — the choice and each
other way looked at, each thing ruled out and each of its reasons (`time` `security` `licence`
`no-direction` `impossible` `cost` `quality` : « pourquoi la sécurité » is the surface, the CVE, the
source), each lib used (`version`, `readAt`) and not used, the code `rules` (`reuse: { set, from }`
— the rule-gate kit for JS / TS / Svelte — or, for a language no kit covers, `propose: { language,
holds }`), each `naming` line (`what`, `rule`, `example`, `from`). A `time` reason carries
`costHours: { low, high, counts, by }` — `by: hours` from the `hours` skill when it is installed,
`hand` otherwise. Never type `research` (vigIA reads `design/research.jsonl`), `state` or `salvos`.

1. `vigia dossier check <plan>` — exit 1 names each element without its why or detail.
2. `vigia dossier render <plan>` — writes `design/DOSSIER.md`, every explanation in full.
3. `node $PD page <plan-dir>` — the card « Le dossier de pré-conception » takes the place of
   « Comment c'est conçu » (`solution`), with the check's faults as « ! » lines and `DOSSIER.md` and
   the diagrams as its documents ; « go » waits on it as on every phase-1 card. No dossier : the
   page is as before.

Kev's « À changer » with a note is « Rouvrir » (`vigia dossier reopen <plan> <why…>` records it
the same way) : revise the dossier, check, render, then `node $PD done <plan-dir> dossier "<what>"`.
Without vigIA : write the JSON by hand — `page` runs the same check (`dossier.mjs`, the rule twice
on purpose, both tested on `test/fixtures/dossier/example.json`).

## Files

- `catalogue.mjs` — the 26 pieces (`name`, `nameFr` shown on the validation page, `phase`), the five `PHASES`, the default of each per type, the 13 facts
- `pick.mjs` — the pick rule ; `check.mjs` — the closing check ; `plan-design.mjs` — the commands
- `templates/DESIGN.md`, `templates/pieces/NN-<piece>.md` — what `init` writes
- `validation.mjs` — the page's cards and the reading of the answers ; `templates/validation/` — the page `page` copies
- `phases.mjs` — `<plan>/phases.json` : read, checked, merged, written, and the state of each entry
- `test/` — `node --test` from this folder
