# plan-pages — every plan's pages on one port

One server, the **hub**, on `http://localhost:25002/` (`devcontainer/plans` in
[ports.tsv](.devcontainer/ports.tsv)), serves every plan under `plans/` that
has a `pages.json`. Every plan's questions wait at the same time ; a plan
never gets a port or a server of its own.

| URL | What |
|---|---|
| `/` | home : every plan, its % (its Suivi page), its open count, its cards to rework ; the toggle « seulement les réponses manquantes » lists the unanswered cards of all plans |
| `/<plan-path>/<page>/` | a page of a plan — `<plan-path>` is the folder under `plans/` (`anim-studio/release-0-2`) |
| `/<plan-path>/<page>/api/cards` | questions page : the cards |
| `/<plan-path>/<page>/api/answers[/<id>]` | GET all · POST one (`{ choice, note, label }`) |
| `/<plan-path>/suivi/` | built in : the plan's progress, read from its `STATUS.md` (§ Suivi) ; its data at `suivi/api/status` |

Started at boot ([72-plan-pages.sh](.devcontainer/hooks/post-start.d/72-plan-pages.sh)),
and by any of :

```
wtf plans pages
wtf plan pages
wtf plan cards-check
```

`wtf plan …` runs in a plan folder (or below). Log : `/tmp/plan-pages.log`.

## pages.json

At the root of the plan folder :

```json
[
  { "id": "questions", "title": "Tes questions", "kind": "questions", "dir": "questions" },
  { "id": "maquettes", "title": "Maquettes", "kind": "static", "dir": "drafts/mockups" },
  { "id": "relecture", "title": "Relecture", "kind": "proxy", "cmd": "node questions/relecture.mjs" }
]
```

- `questions` — `<dir>/cards/<id>.json` (one card each), `<dir>/answers/<id>.json`
  (one answer each : `v, id, choice, note, label, answeredAt, via`), and
  `<dir>/ANSWERS.md`, a readable copy rewritten on every answer. Other files
  of `<dir>` (`img/`, `files/`) are served as is ; an optional `<dir>/cards.css`
  styles the plan's mockups. `"text": "markdown"` on the page (opt-in ; absent
  = HTML as below) : the card's text fields are inline Markdown, escaped first
  (`**bold**`, `*italic*`, `` `code` ``, `<br>`, `[text](url)` to http(s),
  `vscode://` or a relative path ; `<nom>` stays visible) ; the cards check
  reads the same rendering.
- `static` — the files of `<dir>` (`index.html` for `/`).
- `proxy` — the plan's own server : `cmd` runs in the plan folder on first
  use, with `PORT` set to a free `devcontainer/plans-proxy-1…4` (25011-25014,
  never forwarded), and lives as long as the hub. The prefix is stripped ;
  the request carries `x-forwarded-prefix: /<plan-path>/<page>`.

## A card

HTML fields are rendered as is (Markdown on a page with `"text": "markdown"`) ; image paths are relative to `<dir>`. A card id is letters (upper case too), digits and `-`.

| Field | |
|---|---|
| `id`, `title`, `context` | the question ; `from` : where it comes from |
| `options` | `[{ id, label, why, rec?, mock?: { caption, html \| image } }]` — `rec` : the recommended one |
| `recall` | `{ short, long, image?, link? }` — one line « Si tu te souviens : … » that unfolds into « Rappel » |
| `today` | `{ caption, image?, html? }` — what exists now : a capture or a schema |
| `attachments` | `[{ src, caption, crop? }]` — one small tile per file in a grid, its kind on a badge (Image, Page, Diff, Texte, Rapport, Lien) : an image is shown ; a text (`.diff` coloured + / −, `.txt`, `.json`, `.md`, `.log` beside the questions, or a `ws:` file inside the plan, read through `<page>/_plan/<path>` — text files of the plan's folder only) shows its first lines, a press opens the whole of it under the grid (40 lines, then « tout voir ») ; an `.html` (an `#anchor` allowed) is framed across the grid (`sandbox="allow-scripts"`, `crop: { y, h }` shows the band `h` px high from `y` px down, default 520) with « ouvrir dans un onglet » ; anything else linked |
| `now: true` | in « À trancher maintenant », on top |
| `section` / `salvo` | the heading (`section`, else « Salve N ») ; `order` sorts inside |
| `default` | `rec` (unanswered = the recommendation, said by `applied`) or `wait` (nothing applied without an answer) |
| `blocks`, `applied`, `done`, `closed` | what waits on it · what is done meanwhile · what was made of the answer · out of the count |

An answer file is `{ v, id, choice, note, label, answeredAt, via }`, plus two keys
other readers write there and the hub keeps : `choices` (a multi card : the
list of ids ; dropped when a single `choice` is posted) and `details`
(`{ at, text }`, a « plus de détail » request, kept when an answer is posted).
`ANSWERS.md` prints both.

A card with options also shows a last option « Autre… » (`choice: "_other"`, a reserved
id : cards already use `other` for a real option) : ticking it focuses the card's note
field, and « Envoyer » needs a text there (the text is the answer's `note`). `ANSWERS.md`
prints it as `**Ton choix** : Autre — « <text> »`. It counts as answered.

Answered = a choice, or a note on a card without options. Open = not
answered, not `closed`, not `done`.

## Suivi

Every plan with a `pages.json` and a `STATUS.md` gets `/<plan-path>/suivi/`,
no `pages.json` entry needed (a page of its own named `suivi` wins). It reads
`STATUS.md` at every load and refreshes every 15 s :

- **the rows** — the first table with a `Status` column (`Statut`, `État`) :
  the row id from the first cell, the state from the first emoji of the
  Status cell (✅ 🚧 📋 ⚠️ ❌), the rest of it as the detail ; `Wave` and
  `Model` columns when the table has them ;
- **the %** — the `**Delivered** : N / M` line, else ✅ rows / rows ; the
  home shows it beside each plan ;
- **the salvos** — the cards of the plan's questions pages grouped by
  `salvo` (answered / total ; cards without one : « À trancher maintenant »),
  also shown on a row `S<n>` ;
- **the host step** — the row whose id is `H`, on top ;
- **next** — the `**Next focus**` line.

Tests : `node --test .devcontainer/plan-pages/test/*.test.mjs` (a fixture
plans folder, the hub on a free port).

## The cards page : what leaves, what opens

- Default view : only the cards to answer. Answered, `done` and `closed` cards are
  hidden ; « Voir les répondues (N) » in the header shows them all (not remembered :
  every load starts on the cards to answer). The header count is « N à répondre ».
  A card with no option counts as answered once its note is sent.
- « Envoyer » (or Cmd/Ctrl+Entrée) saves ; the card shows « Envoyé » for about 1.5 s,
  then leaves and a 5 s « Annuler » line takes its place : it puts the card back and
  posts the previous answer again. Typing a note also shows « Envoyer ».
- An image of a card (attachment, `today`, option mock, recall, any `<img>`) opens in a
  modal on click : close with a click beside it, Escape or ×
  (visible on hover on desktop, always on touch) ; « ouvrir dans un onglet » opens it
  in a new tab, as does the ↗ corner link of each image.
- The decisions are pure functions of `render.mjs` (`visibleCards`, `undoBody`,
  `wireLightbox`, `imageClick`), tested in `test/engine.test.mjs`.

## File links (cards page)

A file of the workspace named by a card — an attachment `{ "kind": "file", "src": "ws:plans/x/STATUS.md:3" }` (`kind`
`file` or `link`, a workspace path with `ws:` — a plain one works on this page too —, an optional `:line`), or `[text](ws:plans/x/r.md:12)` in a text — is drawn as
a link that opens the file, followed by two small buttons : **chemin** copies `/workspace/<path>[:line]` (paste it in
VS Code's Cmd+P : the manual way, always works) and **lien** copies the link. An old `vscode://file/workspace/…` link
is rewritten the same way at drawing time ; no card file is rewritten. Never write `vscode://file/workspace/…` in a
card : that path exists only inside the container.

The link form is read once when the hub starts (`editor.mjs`, logged on the start line) ; the links themselves are
the opener table `OPENERS` of `render.mjs`, the same as vigIA's, held to the same cases (`test/link-cases.json`, a byte
copy of vigIA's `tests/files/link-cases.json`). `PLAN_PAGES_LINKS` : unset or `auto` (the default) `remote` in a
dev container whose authority is known, else `file` ; `file` the plain container path
`vscode://file/workspace/<path>[:<line>]` ; `remote` the dev container's window open on `/workspace`,
`vscode://vscode-remote/dev-container+<hex>/workspace/<path>:<line>` — always with a line, `:1` when the card names
none : VS Code reads a remote path without `:<line>` as a folder and loads it in the last active window, which reloads
it ; a `.code-workspace` or a folder gets `vscode://vscode-remote/dev-container+<hex>/workspace` (the window, focused) ;
`host` `vscode://file/<HOST_WORKSPACE_PATH>/<path>` a local window on the Mac. The authority is `.devcontainer/tmp/notify/.authority` (the file notify-queue
reads), else rebuilt from `HOST_WORKSPACE_PATH`. On a plain-http address with no clipboard, the buttons show the text
in a selected read-only field instead. A change of `editor.mjs` waits for the hub's restart ; `render.mjs` is read at
every request.

## cards-check

The cold-read rule of the `orchestrate` skill § 3, on the open cards : a
session / release / salve / vague named without `recall` or a link ; an id
(« lane 7 », « carte x », « ligne 4 ») without a link ; a screen or design
choice (title) without an image, schema or mock. The home page shows the
result as a badge per plan. Cards go up once it is clean.
