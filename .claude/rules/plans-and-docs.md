---
paths:
  - "plans/**"
  - "**/*.md"
---

# Plans and committed documents

- **Session prompts and recaps live in the rollout directory**, under
  `plans/<rollout>/sessions/` (gitignored), never inside a source subtree.
- **A committed `.md` only references what cannot disappear** : no link or
  path into `plans/`, a session file, or any artefact outside the tree it
  ships with. A committed document whose links rot is worse than one that
  never had them.
