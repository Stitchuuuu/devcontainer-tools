## 15 · Docs and file layout

<!-- Outlives the plan : a committed page of the app's docs/, written there from the start. The
target tree, 2 levels, one line per folder ; the doc set and where each page goes. This section
only links the page. -->

- Page : {{doc}}
- Folders and pages this plan adds : TBD

<!-- maintainability-defaults:start -->
### Documentation of this app

Docs in glances. One glance says what the app is ; a second gives the main technical points,
with a picture and simple diagrams ; each page after goes deeper, split into files when it grows.
Always quick to grasp, never raw complexity first. The direction is « explain it to me in 2
minutes, then in 10 », and it is never written as headings.

The doc set, and nothing else :

- `README.md` — opens with something fun (a line, a picture), then what the app is and how to
  install and run it, briefly, then leads to the technical docs. One screen.
- `docs/STACK.md` (+ `STACK.fr.md`) — each piece of the stack, its version, why, what it
  brings ; diagrams in `docs/stack/` as `.excalidraw` + light and dark SVG.
- `docs/WHERE.md` — where is what : the tree, one line per folder, and « to change X, open Y »
  for the ten most likely changes.
- `docs/DATA.md` — only if the app stores data : the model, where it lives, the format rules.
- `docs/TESTING.md` — what is tested at which layer, how to run it, what is not tested and why.
- `docs/dev/rules/` — the rules the gate checks.
- `docs/history/<topic>.md` — only where history matters (below).

Rules for every page except `STACK.md` :

- 200 lines at most. Over the limit means narrative was moved instead of deleted.
- A page starts with its title and a `## Files` list : the files it speaks for, as links.
  Sections are named for the fact (« Two stores »), never « Overview » or « Notes ».
- A paragraph stays only if a future reader — a developer or an AI session — would otherwise
  have to re-discover it by a failed attempt : an external constraint, a library trap, an
  invariant no type carries. What the code shows by being read is not written.
- History has one place. When something was tried and dropped, or a choice looks wrong but is
  right, write it once in `docs/history/<topic>.md` : what was tried, why it failed, the
  measurement, the commit. The code carries a one-line pointer
  (`@see docs/history/<topic>.md#<anchor>`), nothing more.
- No change history in comments or in docs : that is the commit message.
- Every reference is a link or a `path:line`, and the gate checks that it resolves. No link
  into `plans/`.
- Comments follow `docs/dev/rules/comments.md` : a doc line on every function, short `//` where
  a step or a why helps, no essay.

### Layout of this app

- A file lives with its subject. No `utils/`, `helpers/`, `common/` : a folder is named for
  what it is about, never for the kind of code in it.
- Top level, fixed in this plan : `src/` (by subject), `tests/` (mirrors `src/`), `docs/`,
  `tools/` (scripts a developer runs, the gate), `public/` or `assets/`. A new top-level
  folder is a decision : ask, do not create.
- The model (what the app decides) has no screen code and no storage code in it, and is
  testable alone.
- One consumer and a few lines is not a file : inline it. A file moves to a shared folder the
  day a second consumer appears, never before.
- Nothing is exported only for a test.
- `docs/WHERE.md` is updated in the same commit as any file added, moved or removed.
- Every script a developer needs is an entry of `package.json` (or `.wtfcmd.yaml`) with a
  one-line description : `dev`, `build`, `test`, `gate`. No command that only exists in a
  session's memory.
- Versions are pinned, and `docs/STACK.md` says how to update them.

### Web pages of this app

When the app serves a page :

- The product name is one setting, read wherever it is shown. No UI string hard-codes it, and
  the docs say where to change it.
- An app icon : a web manifest and favicons, so the page can be pinned.
- Translation by the simplest engine : a plain dictionary per language, no framework unless the
  app already has one. The text is there at first paint — never a raw key (« xxx.yyy »)
  flashing before the dictionary arrives.
- A fast first load : what the first screen needs comes with the page, the rest after.
<!-- maintainability-defaults:end -->
