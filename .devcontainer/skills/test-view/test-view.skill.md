# Test view — a test run you can watch, and what is tested, for any project

A test run that says where it is, live : one line `[23/55] chat-projects.test.mjs · 312 ok ·
0 échec · 14 s / ~26 s`, the failures as they come, a file that hangs named after 30 s, the
slowest files at the end. And a map of what is tested, by feature. Everything is a program,
Node built-ins only, no model call. This page only says **when** to run **which command**.

```
TV=/workspace/.devcontainer/skills/test-view/test-view.mjs
```

## Arguments

$ARGUMENTS

The project's folder. Empty : the one this session works in.

## Adopt it in a project — one line

| Runner           | The line                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node:test`      | `package.json` : `"test:view": "node --test --test-reporter=/workspace/.devcontainer/skills/test-view/adapters/node.mjs test/*.test.mjs"` (the same files as `test`) |
| pytest           | `node $TV run pytest [pytest args]` (a `wtf` entry, or a Makefile line)                                                                                              |
| bash `*.test.sh` | `node $TV run sh <file.test.sh>…` — `PASS x` / `ok x` / `✔ x` lines pass, `FAIL x` / `ko x` / `✘ x` fail, a non-zero exit with no failing line fails the file        |

`test` itself stays plain : it must run outside the devcontainer too. The reporter keeps node's
exit code, and a run where no test ran exits 1 (a wrong glob is never green). To run a few files
only, `node $TV run node <files>` — arguments after `npm run test:view --` add to its glob. Then three `wtf` entries in the project's `.wtfcmd.yaml` (anim-studio's are the
model) : `test run` (`npm run test:view`), `test watch` (`node $TV watch <project>`), `test
map` (`node $TV map .`).

The rule kit's runner (`tools/gate/run-tests.mjs`, so the pre-commit hook and `npm run gate`) is a
source too : when `adapters/node.mjs` exists it feeds it through `createFeed()` (one view for all
its groups), prints nothing of the view and keeps its own report and exit code. Without the tool
nothing changes. `TEST_VIEW_ADAPTER` points at another adapter ; empty turns it off.

## The commands

```
node $TV run node [files…]        node:test through the reporter (default test/**/*.test.mjs)
node $TV run pytest [args…]       pytest (`TEST_VIEW_PYTEST` : another command than python3 -m pytest)
node $TV run sh <files…>          bash suites
node $TV watch [project]          follows the newest run of a project, started elsewhere
node $TV map [app] [--json]       what is tested, by feature, then the files
```

**When a run is long or in the background**, run it through the view and name the log :
`npm run test:view > /tmp/<project>-tests.log 2>&1`. Off a terminal the view prints one whole
line per update (and a heartbeat every 10 s), so the last line of the log is always the state —
`wtf plan watch` shows it as is. Someone else follows the same run with `watch` ; a run killed
before its end leaves `watch` waiting — Ctrl-C.

**The map** reads `docs/features/features.json` when the project has one (`{ features: { <name>:
{ files: [file | folder/] } }, shared? }`), else the test folders (`test/<feature>/`), else the
top folders of the code. A file is reached when a test imports it, directly or through others,
or names it (its path, or its base name in quotes). Under it : the files no test reaches, and
the bullets of the « Not tested » / « Non testé » part of `docs/TESTING.md`.

## Where things are kept

`~/.local/state/test-view/<project>/` (`TEST_VIEW_DIR` to move it) : `history.json`, the last
five durations of each file and the last ten runs per runner — the expected end is each file's
median duration times the wall / summed ratio of the past runs closest in size ;
`runs/<start>-<pid>.jsonl`, one record per step (`start`, `file-start`, `file-end`, `fail`,
`hang`, `progress`, `end`), the twenty newest kept. `<project>` is the `name` of the
`package.json`, else the folder's name — the worktrees of one app share it.

`TEST_VIEW_HANG` : seconds without an event before a hang is named (30).

## Add a runner

A file in `adapters/` exporting `run(args, view)` : start the runner, then call `view.add(file)`
for each planned file, `view.start(file)`, `view.test(file, { name, ok, skip?, message?,
location? })`, `view.end(file, { ok, ms })`, and return the exit code. `sh.mjs` is the short
model ; name it in `test-view.mjs`'s `adapters`. Its test runs the real runner when the
container has it.

## Tests

`node --test` in this folder. pytest is not in the container : its adapter is tested on
pytest's line format and through a stand-in command.
