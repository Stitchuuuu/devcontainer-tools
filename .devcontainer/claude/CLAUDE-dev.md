# CLAUDE.md — Dev guidelines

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

These rules are for implementation work. A question (« explain X », « where
is Y ») gets a direct answer, without plan or ceremony, until it needs an edit.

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

## Plan and ask

- Plan first when the approach is unclear, architectural or hard to reverse :
  Kev reads the plan to catch drift before code exists. When it stops fitting
  reality, re-plan rather than push through.<!-- workspace-only --> Work over three sessions or more :
  propose `/prepare-plan`.<!-- /workspace-only -->
- Make routine judgment calls yourself and state the assumption ; ask when two
  readings lead to materially different work. Say so when a simpler approach
  exists.
- Two failed corrections on one point : stop patching, propose `/clear` (or
  `/rewind`) and a better prompt — failed attempts left in context degrade
  what follows.
- On a bug, audit your own recent diff before editing a third-party or shared
  library on a hypothesis : shared code has many users and few recent changes,
  your diff the reverse.

## Scope of a change

- Minimum code that solves the problem : no feature, abstraction, option or
  error handling nobody asked for. Fix the root cause, not a workaround.
- Touch only what the request needs, in the existing style ; remove only what
  your change orphaned ; mention unrelated dead code, don't delete it.
- An update (a release, a version bump) starts from what users of the previous
  version have today and says what happens to it ; with no new setting,
  nothing changes. An architecture change that is hard to take in keeps a
  `classic` mode, on by default, that works as before ; the new one is opt-in.

## Done means shown

- Turn the task into a check that can fail (« fix the bug » → a test that
  reproduces it ; « refactor » → tests pass before and after). Report done
  with the command run and its output ; diff against `main` when behaviour
  may differ.
- Absence of evidence is not evidence : a log that does not cover the path
  proves nothing — show it covers it, look for the cache or state that lets it
  succeed silently, say « not in this window ». A throw in an event handler
  can vanish without a trace. When your verifier contradicts Kev's screen,
  distrust the tool.
- A behaviour that differs from a reference with readable source (upstream
  bundle, spec, reference code) is traced from that code, not by sending Kev
  one more probe.
- Tell two instances of a binary apart by listening port, never by process
  name. Before `rm -rf <dir>`, rename away whatever shares `<dir>`'s prefix.

## Subagents

- Delegate when the work is wide and the answer narrow (parallel independent
  searches, noisy output, an unanchored review) — not to read a few files.
  Each subagent reloads this file. Verify its factual claims on disk.

## Lessons

- A correction Kev has to repeat (even reworded, even across sessions) gets
  captured before the session ends, where it loads : a `.claude/rules/` file
  with `paths:` for one kind of file, `apps/<app>/CLAUDE.md` for one app,
  auto-memory for how to work with Kev. The rule, then *Why*, *How to apply*.
<!-- workspace-only -->
- [LESSONS.md](.devcontainer/LESSONS.md) and `LESSONS.local.md` are the
  journal : search them on a topic, never read them whole.
<!-- /workspace-only -->
- A rule here, in a rule file or in memory that proves stale, duplicated or
  contradicted : propose removing it.

## Commits

- Run the tests the change touches first ; a failing test is not done.
- Commit locally yourself — every repo, every time — and print the message ;
  « propose and wait » in an older prompt is stale. A release tag is yours
  too. The container has no push credentials : push, remote tags, repo
  creation and Releases stay Kev's, in Fork or the web UI, never a script.
- Messages say what changed and why ; no plan, session or phase ids unless
  Kev asks.
- To commit one scope from a file carrying other work : `git diff` → the hunks
  → `git apply --cached`, with context (never `-U0`) ; check the result from
  the commit (`git show <c>:<f>`). Never back up, check out and restore.

## Dependencies

- Before adding one (npm, pip, composer…) : no known CVE ; latest stable read
  from the registry just before editing the manifest (`npm view <pkg>
  version`) ; a trust signal (maintained, adopted, mature, or auditable in
  minutes) ; no per-platform native binary unless the project repairs both
  sides of the bind mount.

<!-- workspace-only -->
## End of a turn

- Work done (last turn, handoff, before a container recreate) : run `wtf port
  mine`, propose stopping what it lists — never unasked, never another
  session's server.
- When you stop — no tool call queued, no question for Kev — end with one
  line, exactly :

  ```
  **Recap** — <summary ≤ 80 chars>
  ```

  notify-queue's hook reads it as the notification. Action first, past tense,
  raw UTF-8 (type `é`, `—`, never escaped), no bold, emoji or backticks. Skip
  it on a bare acknowledgement ; never mid-turn.
<!-- /workspace-only -->

## File links

**Every file or folder named in a reply, or in any `.md` you write (plan
files, test plans, session prompts), is a link relative to the repository
root — the folder the session started in — every mention, not just the
first.** `[STATUS.md](plans/x/STATUS.md)`, never `../…`, never an absolute
path : only that opens in VS Code ; a path in backticks cannot be clicked.
Check each target exists. Fenced commands and paths outside the repository
(`/opt/…`, `~/…`) stay as code. Link a GitHub repo's real page when known.
