> Français : [tests.fr.md](tests.fr.md)

# Tests — what to write, and what the gate runs

Tests ship with the feature, on the lowest layer that can reach the concern.

- **Write tests that fail if the feature breaks**, not tests that execute code
  paths. *Why* : a test that cannot go red proves nothing. Assert the payload as
  well as the kind of result : a test that checks only that an intent parsed as
  `search` cannot see its argument lost.
- **Tests follow the code, never the reverse.** Pick a design on its own merits ;
  the cost of rewriting its tests is never an argument, and code is never shaped
  to be easier to test. *Exception* : a change that also serves the product, such
  as an ARIA attribute or a label.
- **Never export for a test** : see [structure.md](structure.md).
- **Swap a dependency at the module, never through a parameter.** *Why* : a
  parameter that exists only for a test is code shaped for its test. A double is
  no richer than the real thing, and one test stays on the real type.
- **Test files are exempt from the comment budget**, and carry the header the
  comment rules ask for : [comments.md](comments.md). That exemption is no licence
  for review narrative.

## How the gate scopes tests

A test file is `*.test.*` or `*.spec.*` by its name alone (a helper or fixture
under `tests/` is source), run through `node:test` and sorted into
layers L1 to L4 by folder (`layers` in
[rules.config.mjs](../../../tools/gate/rules.config.mjs)) ; a layer with no file
prints as absent, never as green.

- **On a change** (`gate --base <ref>`, or the pre-commit hook on `--staged`), only
  the tests the change reaches run : the changed test files, the tests that import
  a changed file (directly or through others, by the import graph), and the tests a
  `map` line ties to a changed path. The run prints what it chose and what it left out.
- **The full suite runs** on `--all`, and on `--release <ref>` when the change
  touches a `wide` path : the dependencies, the format file, the gate itself.
- **The first release** is a release with no tag reachable from `HEAD` ; in a
  monorepo, set `tests.tagPrefix` (`'app-'`) so only this app's tags count.
- **A run where no test ran is a failure**, never a pass.
- **A file that fails to load under a `package.json` with a `pretest`** is named
  with it (`--json` adds `pretest: { dir, script }`) : the runner never runs the
  script, the file still counts as failed.
- **A package's `--import` and `--require` / `-r`** in its `test` script are
  passed to the files under it, resolved from its folder (`--json` lists them in
  `selection.nodeFlags`) ; its other node flags are not.

Checked by : [run-tests.mjs](../../../tools/gate/run-tests.mjs), which
[gate.mjs](../../../tools/gate/gate.mjs) calls last ; the first four bullets are
read, not checked.
