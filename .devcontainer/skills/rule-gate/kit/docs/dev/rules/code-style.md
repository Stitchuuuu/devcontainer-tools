> Français : [code-style.fr.md](code-style.fr.md)

# Code style — names, idioms, format

How code you write reads and runs : clear names, no hidden cost, one format. On
existing code, match what surrounds it ; the idioms below are for what you write.

The meta-rule : **speed is worth taking as long as readability holds.**

## Format

- **Prettier is the formatter, and nobody hand-formats.** Tabs, no `;`, single
  quotes, 120 columns : the app's `.prettierrc`. *Why* : a style argument is
  settled once, in a file, and a diff shows only what changed.
- **Fix format by running it** : `node tools/gate/format.mjs --all --write`.
  *Why* : a hand fix drifts back on the next save.
- **A component is formatted and judged too.** A `.svelte` file goes through
  Prettier's Svelte plugin ; its `<script>` blocks get the comment rules at the
  component's own line numbers, its markup and `<style>` do not. A rule is
  turned off for components in `components` of `rules.config.mjs`, never in the
  gate. A file of a stack the kit does not judge (`.vue`, `.astro`, a `.svelte`
  without the plugin) is « not measured » : exit 2, never a pass.
- **Comments have their own page** : [comments.md](comments.md).

## Naming

- **No one-letter names ; an accumulated result is `res`, not `out`.** A single
  letter carries no type and no intent, so each read costs a scroll back to the
  declaration. Shortening is fine, erasing is not : `val` says « value », `v`
  says nothing. `q` becomes `query`, `k` `key`, `e` `err`. Loop indices `i` and
  `j` stay.

## Idioms

- **Single-read property access.** A property read more than once in a scope is
  hoisted to a `const` at the top, deep chains (`a.b.c`) and `.length` alike.
  *Why* : one dereference, and the name says what it is.
- **No nested `if` on the same value.** Two levels testing one variable against
  different thresholds collapse to a flat `if / else if` chain, most restrictive
  first. *Why* : branching becomes linear and the indentation drops a level.
- **`for…in` over `Object.entries` / `keys` / `values`.** The latter allocate an
  intermediate array on every call.
- **No `Map` / `Set` by default.** A plain object and an array cover lookup,
  dedup and counting, and are faster. Before reaching for `Map` because the key
  is an object, look for a natural string id. `Map` / `Set` is justified for keys
  that cannot be strings, a `.size` without recompute, or insertion-order
  iteration with frequent deletions.

## Config and clients

- **A value or client derived from the environment is built once, at import, by
  the module that owns it, and exported as a constant.** Callers import it : no
  threading through parameters, no default-argument seam that exists only for a
  test. *Why* : a parameter added for a test changes the code to suit its test
  ; see [tests.md](tests.md).

Checked by : [format.mjs](../../../tools/gate/format.mjs) for the Format section,
[style-gate.mjs](../../../tools/gate/style-gate.mjs) for the comment rules ; the
naming and idiom bullets are read, not checked.
