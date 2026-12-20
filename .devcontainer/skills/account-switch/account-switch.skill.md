# Account switch — stop on one subscription, go on with the other

Kev gives a subscription to something else and the work goes on with the other one. The
work moves **through the handoffs** : everything stops softly, the container changes account,
the next orchestrator starts from what was written. Nothing ever runs across the switch.

Everything is a program, Node built-ins only, no model call. This page only says **when** to
run which command : Kev or an orchestrator runs the same ones.

```bash
AS=/workspace/.devcontainer/skills/account-switch/account-switch.mjs
```

## Arguments

$ARGUMENTS

The account to go to (`default`, `meitogi`…) and the plan directory. Empty : ask which account ;
the plan is the one this session orchestrates.

## When

Only when **Kev asks** to change subscription — never on your own, not even at a full quota
(the quota gate pauses ; it does not switch). Never call `claude-account use` yourself : the
program does it, once, when nothing is live any more.

## The commands

| Moment | Command | What it does |
|---|---|---|
| Before anything, and whenever Kev asks « what would it do » | `node $AS plan --to <slot> --plan <plan-dir>` | Prints the active account, the live sessions, the steps. Touches nothing |
| You are an orchestrator and Kev said « switch » | `node $AS run --to <slot> --plan <plan-dir> --detach` then, **in the same turn**, tell every sub-agent to stop, write your handoff, end | Returns at once ; the detached run waits until no session is live, switches, clears its line, lists what to relaunch |
| Kev asks which Claude tabs are really idle | `node $AS idle [--min 30]` (`wtf session idle`) | Lists every open tab with `would end` or why it is kept. Touches nothing, needs no `claude-account` |
| Kev asks to close the idle tabs | `node $AS end-idle [--min 30] [--dry-run]` (`wtf session end-idle`) | Sends SIGTERM to each really idle tab : idle at least `--min` minutes, no sub-agent running, never this session, never a busy one. Only when Kev said so |
| Kev runs it himself from a terminal, no session open | `node $AS run --to <slot> --plan <plan-dir>` | The same, in the foreground |

`run` in order : it appends `stop account:<active>` to `<plan-dir>/CONTROL` ; waits — one line
every 30 s naming who still runs — until the session registry is empty ; calls
`claude-account use <slot>`, whose own guard still refuses if something is live ; removes that
line — whoever wrote it — and no other ; prints the newest `sessions/orchestrator-N.md` and what was written during
the stop. A detached run logs to `<plan-dir>/account-switch.log`.

Options, each one Kev's call :

- `--plan` again for each other orchestration running on the same account.
- `--end-idle` — ends the **idle** sessions (tabs left open) instead of waiting for them ; a
  busy one, or one whose sub-agents still work, is never touched. `--min <m>` (default **0** for
  `run`) sets how long a tab must have been idle. Only when Kev said so : the tab shows that its
  process ended. Since this version a session with running sub-agents is kept and named at the
  timeout ; before, any `idle` one was ended.
- `--then '<command>'` — started once the switch is done, with `ACCOUNT_SWITCH_NEXT` set to the
  newest orchestrator file : the place for a headless relaunch.
- `--timeout <s>` (1800), `--heartbeat <s>` (30).

## What « really idle » means

A tab is really idle when its registry file says `idle`, the status has not changed for `--min`
minutes (30 by default for `idle` and `end-idle`), no sub-agent of it is running (a
`meta.json` not marked `finished` whose `.jsonl` changed in the last 10 minutes), and it is not
the session running the command. An orchestrator waiting on background sub-agents reads `busy`
in the registry, so it is kept twice over. A `claude` process the registry does not know is not
ended by `end-idle` ; a `run` then fails on the account tool's guard, with its message.

## By hand

In VS Code, close the tab or type `/exit` in it. In a terminal, `ls ~/.claude/sessions/` then
`cat <pid>.json` shows `status` and `statusUpdatedAt`, and `kill <pid>` ends one (never one marked
`busy`). The tab then shows its process ended ; its next message resumes the same conversation.

## Reading the result

Exit **0** : switched (or already on that account). **1** : not switched — a timeout, with the
sessions still running named one per line, or the account tool refused ; the stop line **stays**
in CONTROL : remove it to resume on the same account, or run again. **2** : a bad call — an
unknown account, one that is not signed in, a run started inside a live session without
`--detach` ; nothing was written.

After a switch, VS Code needs no « Reload Window » : open tabs follow the new account by
themselves, and a tab whose session was ended starts on the new account at its next message.

## Changing the program

Its tests are `node --test` in this folder, against a stand-in `claude-account` : no test may
reach the real one. Then `node ../rule-gate/rule-gate.mjs check . --all`.
