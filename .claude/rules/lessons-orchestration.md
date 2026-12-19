---
paths:
  - "plans/*/sessions/**"
  - ".devcontainer/claude/scripts/**"
---

# Sub-agents and runners — lessons

- **A worktree sub-agent branches from an ancestor, not from your HEAD** :
  state the base commit and have it check `git log --oneline -1`, or give it
  absolute `/workspace` paths ; its claims describe its tree.
- **A worktree is not a jail** : absolute paths reach the shared workspace.
  Say in each prompt which files the agent owns (as `wave-run.sh`'s STAY IN
  YOUR LANE does).
- **A prompt naming another repository is obeyed over the agent's `cwd`** :
  name the cwd and nothing else as the tree to judge from ; hand over the
  facts already established and put re-checking them out of its remit.
- **« The last N chars » is not evidence** : persist the full output beside
  the log, keep head + tail capped in lines ; look at what a `_tail` field
  really holds before trusting it.
- **A regex parsing a model's answer tolerates emphasis and headings around
  the anchor (`[\s*_#]*`), or routes « no match » to its own loud outcome** —
  never to the benign default (a bold `**VERDICT: contradicted**` once scored
  as confirmed).
