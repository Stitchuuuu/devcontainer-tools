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
| Kev runs it himself from a terminal, no session open | `node $AS run --to <slot> --plan <plan-dir>` | The same, in the foreground |

`run` in order : it appends `stop account:<active>` to `<plan-dir>/CONTROL` ; waits — one line
every 30 s naming who still runs — until the session registry is empty ; calls
`claude-account use <slot>`, whose own guard still refuses if something is live ; removes that
line — whoever wrote it — and no other ; prints the newest `sessions/orchestrator-N.md` and what was written during
the stop. A detached run logs to `<plan-dir>/account-switch.log`.

Options, each one Kev's call :

- `--plan` again for each other orchestration running on the same account.
- `--end-idle` — ends the **idle** sessions (tabs left open) instead of waiting for them ; a
  busy one is never touched. Only when Kev said so : the tab shows that its process ended.
- `--then '<command>'` — started once the switch is done, with `ACCOUNT_SWITCH_NEXT` set to the
  newest orchestrator file : the place for a headless relaunch.
- `--timeout <s>` (1800), `--heartbeat <s>` (30).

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
