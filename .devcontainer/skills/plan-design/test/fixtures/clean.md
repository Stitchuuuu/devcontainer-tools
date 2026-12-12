# Design — Prêts — a photo on a loan

Type : **feature**. Every piece of the catalogue is on one line of the table below, so an
absent piece is a visible decision. The sections after it are the pieces picked in.

## Pieces of this plan  (type : feature)

| Piece | In / out | Why |
|---|---|---|
| 1 Brief | in | always |
| 2 Cause and fix | out | not a bugfix : no defect to reproduce |
| 3 What exists | in | in the default set of type feature |
| 4 Proposals compared | out | only one viable way |
| 5 Technical solution, simply | in | in the default set of type feature |
| 6 Architecture diagram | out | no part is added, removed or moved |
| 7 Data model | in | adds the `Loan.photo` field to the stored document |
| 8 Sequence or state diagram | out | one part, no async work, no object with states |
| 9 Interfaces | in | a route, command, file format or event is added or changes |
| 10 Wireframes | in | the add sheet gains a field |
| 11 Design-style question | out | no new app with a UI : the style in place is kept |
| 12 Mockups | out | the look does not change, the field reuses the existing input |
| 13 Graph of numbers | out | no measurement decides anything here |
| 14 Stack and stack doc | out | no new dependency, no new runtime |
| 15 Docs and file layout | out | no new folder, 5 new files or fewer |
| 16 Test strategy | in | in the default set of type feature |
| 17 Rule gate | in | in the default set of type feature |
| 18 Risks and unknowns | in | in the default set of type feature |
| 19 Out of scope | in | always |
| 20 Acceptance | in | always |
| 21 Open questions and assumptions | in | always |
| 22 Migration and rollback | out | no existing data must be converted ; every step can be undone |
| 23 Sessions, models, cost | out | a single session |
| 24 Host steps and Kev-only checks | in | only Kev can do or judge a step |
| 25 Security and privacy note | out | no personal data, no account, no network path |
| 26 Validation page | in | in the default set of type feature |

<!--
To bring a piece in : set its line to « in » with the fact that calls for it, and add its section
from the skill's templates/pieces/. An « out » always cites a fact about the request.

Pictures that die with the plan go beside this file : diagrams/, wireframes/, mockups/.
The pieces that outlive it — architecture (6), data model (7), sequence or state (8), stack (14),
layout and « where is what » (15) — are committed pages of the app's docs/, written there from
the start ; this file only links them. plans/ is not versioned : a committed page never links
back here.

Before the plan is shown :
  node plan-design.mjs check <this file>
-->

## 1 · Brief

<!-- 5 to 10 lines, plain language : the need in Kev's words (quoted), who uses it, what « done »
looks like, what it is not. -->

« Je voudrais voir l'objet, pas juste son nom » (Kev). On the add sheet of Prêts, a loan can carry
one photo, taken or picked on the phone ; the list shows it as a thumbnail. One person, one device.
Done when a loan saved with a photo still shows it after the browser is closed. Not a gallery, not
a photo editor, one photo per loan.

## 3 · What exists

<!-- The `path — role` map of the area touched, one line per file or module, no code. A scaffolded
plan keeps it in its EXISTING.md and links it here. -->

- `src/screens/add.js` — the add sheet : two fields, a date, « Prêter »
- `src/model/loans.js` — the only writer of the stored document
- `src/store/db.js` — IndexedDB, database `prets`, one document, format 1

## 5 · Technical solution, simply

<!-- One paragraph a non-specialist reads in 30 s, then the components and what each one does. -->

The add sheet gains a photo button. The picture is shrunk in the browser and saved inside the
loan, in the same document as everything else ; the export file carries it.

- the add sheet : shows the button and the preview
- the model : shrinks the picture to 640 px and writes `Loan.photo`
- the store : unchanged, the document only grows

## 7 · Data model

<!-- Outlives the plan : a committed page of the app's docs/, written there from the start.
Entities, fields and types, relations, where each lives, who writes it, the format version and
its compatibility rule. This section only links the page. -->

- Page : [DATA.md](../../../apps/prets/docs/DATA.md)
- What this plan adds or changes in it : `Loan.photo`, a JPEG data URL of 640 px at most, or absent ;
  the format stays 1, a field is added and none is renamed

## 9 · Interfaces

<!-- What the outside sees : each route, CLI command and flag, file format or event, with one
example. -->

- Export file : `prets-2026-12-12.json`, `{ "format": 1, "loans": [{ "id": "…", "photo": "data:image/jpeg;base64,…" }] }` ;
  a loan without a photo has no `photo` key

## 10 · Wireframes

<!-- Layout only : grey boxes, real labels, phone and desktop, validated before any look. Files
under wireframes/ (generated .excalidraw, or an HTML wireframe page). -->

- Add sheet with the photo button : [phone](wireframes/add-phone.svg) · [desktop](wireframes/add-desktop.svg)

## 16 · Test strategy

<!-- What is tested where, what is not and why ; what runs for this change, what runs for the
release. -->

| Concern | Layer | File | Runs |
|---|---|---|---|
| a photo is shrunk to 640 px | unit | `tests/model/photo.test.js` | every change to `src/model/` |
| a loan keeps its photo after a reload | integration | `tests/store/persist.test.js` | every change to `src/store/` |

Not tested : the camera sheet itself, which belongs to the phone.

Release : the whole suite, because the stored document grows.

## 17 · Rule gate

<!-- Which rules apply, the gate command, when it runs, the waivers expected. -->

- Rules : `docs/dev/rules/` (comments, code style, structure, tests)
- Gate : `node tools/gate/gate.mjs --base main`
- Runs : at the end of each session and before each commit
- Expected waivers : none

## 18 · Risks and unknowns

<!-- Each risk with how we find out early : a spike, a measurement, a session that owns it. -->

| Risk or unknown | Likelihood | What it would cost | How we find out early |
|---|---|---|---|
| a photo pushes the document past the browser's quota | low under 200 loans | a failed save | the unit test saves 200 loans with a photo |

## 19 · Out of scope

<!-- What this plan will not do, each with where it goes instead (backlog, a later plan). -->

- Several photos per loan → backlog
- Cropping or editing a photo → backlog

## 20 · Acceptance

<!-- One « - » line per check. Each names the command or the test that proves it, or is Kev's with
the reason a machine cannot judge it :
  - the list survives a reload — check : `npm test` (tests/store/persist.test.js)
  - a loan is added in under 10 s — Kev's eyes : a machine cannot judge « fast enough to use »
These lines become the DoD. -->

- a photo is shrunk to 640 px — check : `npm test` (tests/model/photo.test.js)
- a loan keeps its photo after a reload — check : `npm test` (tests/store/persist.test.js)
- the gate passes — check : `node tools/gate/gate.mjs --base main`
- the thumbnail reads well in the list — Kev's eyes : a machine cannot judge whether the object is recognisable

## 21 · Open questions and assumptions

<!-- Under « Open questions », each line is a card for Kev or belongs to a named spike session
whose output is a decision :
  - the app's name → card : app-name
  - does Safari keep IndexedDB past 7 days → spike : session 1
No open question : « - none ». -->

### Assumptions

- JPEG only, quality 0.8.

### Open questions

- Keep the original picture as well → card : photo-original
- Does iOS Safari hand the camera to an installed page → spike : session 1

## 24 · Host steps and Kev-only checks

<!-- What only Kev can do or judge (push, device test, VPS), batched at the end of the plan in
its HOST-CHECKS.md. -->

- Take a photo from the installed app on the iPhone.

## 26 · Validation page

<!-- The local page beside the plan : the pick, one card per visual piece with its picture, the
scope, then « go ». Kev answers ok / change / question on it. -->

- Page : `http://localhost:25100/drafts/prets-photo-design/`
- Cards : the pick, the data model, the wireframes, scope, go
