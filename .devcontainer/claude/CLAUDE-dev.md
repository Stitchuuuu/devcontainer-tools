# CLAUDE.md — workshop (/workspace, Devtools core)

<!--
Block comments like this one are stripped before Claude reads the file :
notes for humans cost no tokens.

Local-model sessions run by `ll-run` do not read this file (excluded through
`claudeMdExcludes`) ; their rules are in
apps/mac-studio/scripts/ll-prompts/local-rules.md.

This file is read through /workspace/CLAUDE.md and .claude/rules/mandatory.md
(the second keeps it loaded in reviewer mode) : links are written from the
workspace root. Rules for one kind of file live in .claude/rules/*.md with
`paths:` ; rules for one app in apps/<app>/CLAUDE.md. Keep this file to what
almost every task needs ; cite its sections by title, not by number.
-->

<!-- The general rules (plan, scope, done, commits, links…) come from /opt/claude-general/CLAUDE.md, imported by ~/.claude/CLAUDE.md. This file keeps only what is true in this workspace. -->

- In `classic` mode (`claude-general status` shows the switch) no general
  rule loads and this file is incomplete : say so, and read the full text
  with `git show d47cf99^:.devcontainer/claude/CLAUDE-dev.md`.

<!-- workspace-only : left out of the portable copy `wtf rules sync` writes into each app repo (re-run it after editing this file) -->
## Workspace

- The root repo tracks `.devcontainer/`, `docs/` and a few root files ; most
  folders in `apps/` and `packages/` are git repos of their own : commit
  there, follow their CLAUDE.md. Default stack : Node.js / TypeScript, shell.
- « How does `<tool>` work ? » : `/opt/devcontainer/base/knowledge/INDEX.md`
  and its cheat-sheet before the web.
- A 403 or refused connection to an outside host is the container firewall
  until `.devcontainer/firewall/policy.d/<host>.yaml` says otherwise ; fix it
  in `policy.local.d/`, never with a bypass.
<!-- /workspace-only -->

## Lessons

<!-- workspace-only -->
- [LESSONS.md](.devcontainer/LESSONS.md) and `LESSONS.local.md` are the
  journal : search them on a topic, never read them whole.
<!-- /workspace-only -->

<!-- workspace-only -->
## End of a turn

- Work done (last turn, handoff, before a container recreate) : run `wtf port
  mine`, propose stopping what it lists — never unasked, never another
  session's server.
<!-- /workspace-only -->
