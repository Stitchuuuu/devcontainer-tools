---
paths:
  - "plans/**"
---

# The plans' pages hub — the concrete side of skills plan-questions, orchestrate, handover

- **The hub** : `http://localhost:25002/` (`devcontainer/plans` in
  `.devcontainer/ports.tsv`), started at boot by
  `.devcontainer/hooks/post-start.d/72-plan-pages.sh`. A plan's page :
  `http://localhost:25002/<plan-path>/<page>/`, `<plan-path>` = its folder
  under `plans/`. `/` lists every plan with its % ; « seulement les réponses
  manquantes » lists what waits on Kev. Log : `/tmp/plan-pages.log`.
- **The Suivi page** : `http://localhost:25002/<plan-path>/suivi/`, built in
  for every plan with a `pages.json` and a `STATUS.md` (no `pages.json`
  entry) : each row's state emoji, wave, model, the % (the `**Delivered** :
  N / M` line, else ✅ rows / rows), the salvos answered / total (cards'
  `salvo`), the `H` row. It reads STATUS.md's first table with a `Status`
  column — keep the row id in the first cell, the state emoji first in the
  Status cell.
- **Commands, in the plan folder** : `wtf plan pages` (starts the hub if
  down, prints the URLs and the open count, stops nothing) ; `wtf plan
  cards-check` (exit 1 when an open card is flagged) ; `wtf plans pages`
  (every plan).
- **The open-count line** : `node <plan>/tools/open-count.mjs`, a wrapper of
  `node /workspace/.devcontainer/plan-pages/cli.mjs count <plan>` — copy
  `plans/claude-tokens/tools/open-count.mjs` into a new plan's `tools/`.
- **Format** : `.devcontainer/plan-pages/README.md` — `pages.json`
  (`questions` / `static` / `proxy`), card fields, answers in
  `questions/answers/<id>.json`, readable copy `questions/ANSWERS.md`. The
  page serves only the questions folder : attachments and mocks go in
  `questions/files/`. A `proxy` page gets `PORT` from 25011–25014 ; never a
  port, a server or a `.wtfcmd.yaml` of a plan's own.
- Plans still on their own server (a `choix-server.mjs` in `ports.tsv`, the
  25100 review drafts) move to the hub when next worked on.
- `/plan-design` already does the « Fait » re-validation for its own pages
  (`node $PD done <plan-dir> <card-id> "<what>"`).
- At every stop : `wtf port mine`, propose stopping what this session
  started (CLAUDE.md, End of a turn).
- Next-session prompts : from
  `/opt/devcontainer/base/skills/prepare-plan/templates/session.md`, in
  `plans/<plan>/sessions/` (`orchestrator-<N+1>.md`, lanes in `sessions/lanes/`).
