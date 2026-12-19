---
paths:
  - "**/test/**"
  - "**/tests/**"
  - "**/*.test.*"
  - "**/*.spec.*"
---

# Tests — lessons

- **An assertion never greps a string the fix itself quotes** : anchor on a
  string only the defect can produce.
- **A suite that reads an environment variable neutralises it on entry**
  (`unset` at the top, set it only in the tests that exercise it ; precedent
  `run-firewall-suites.sh`) — otherwise it answers about the container, not
  the fixture.
- **A test of a CLI with a live default path first points that default at a
  temp dir** (env override), and asserts at the end that nothing reached it.
- **When a dependency is injectable, keep one test on the real path** (here
  a TTY `PassThrough`, no `ask`, under `{ timeout }`) ; prove the test by
  breaking the fix in the compiled output.
- **A bench that provokes a state asserts by machine that it reached it**
  before asking a human anything, and invalidates every recovery path (a
  dead access token next to a valid refresh token re-authenticated).
- **Undo a mutation test from a scratch copy, never `git checkout <file>`**
  — the file carries the session's uncommitted edits.
- **Asserting only the kind of a thing cannot see a lost payload.** That an
  intent parsed as `search` says nothing about whether its argument survived :
  assert the argument too.
- **A test double richer than the real object guarantees the bug.** A double
  carrying a method the real type lacks hides exactly the call that fails in
  production : keep the double no richer than what it stands in for, and one
  test on the real type.
- **A throwaway Docker engine (`docker:*-dind`) is removed with `docker rm
  -fv`, or run with `--rm`** : the image declares `VOLUME /var/lib/docker`,
  and `docker rm -f` keeps that anonymous volume — the engine's whole image
  store. Two extra test engines of one evening left 12 GB in the workspace's
  dind. Check : `docker volume ls -qf dangling=true` after the cleanup.
