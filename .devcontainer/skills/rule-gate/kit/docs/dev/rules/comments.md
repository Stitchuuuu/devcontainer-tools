> Français : [comments.fr.md](comments.fr.md)

# Comments — the eight kinds

The one rule behind all of it : **a comment earns its line by saving the reader
some decoding — not too long, not too short.** Every function, method and class
is documented, a short `//` sits where a step or a why deserves one, and there is
no essay anywhere.

## Files

- [tools/gate/comments.mjs](../../../tools/gate/comments.mjs) — the comment counter and the JSDoc check
- [tools/gate/style-gate.mjs](../../../tools/gate/style-gate.mjs) — the rules, the waivers, the report
- [tools/gate/rules.config.mjs](../../../tools/gate/rules.config.mjs) — the budgets (0.20, 3 lines, 80 characters)

## What the gate checks

| Rule id | What it refuses |
|---|---|
| `ts/comment-ratio` | more than 0.20 comment line per code line in a file's body |
| `ts/jsdoc-form` | a function, method or class with no JSDoc ; a JSDoc out of shape ; markdown in a comment |
| `comments/colour-glyph` | a colour emoji, or U+26A0, in a comment |
| `docs/see-anchor` | an `@see` whose page or heading does not exist |

**What the 0.20 counts.** The comment lines in the BODY of a file. The leading
`//` header, every JSDoc and the `//----` separators are exempt : this page
mandates them, and a rule that fires on what another rule requires is a rule
people waive. Test files are out of the ratio entirely. A line of code with a
trailing comment counts on both sides.

## Never, in any file

The history of the change (`after review 3`, `this used to be`), a tracker id
(`TODO(F54)`, `B10`), a session or plan reference (`SESSION 10`, `ROLLOUT
§Decisions`), a restatement of the twenty lines below it, a box-drawing banner,
a heading label (`WHAT THIS FILE COVERS`, `WHAT THIS FILE DOES`), the file's own
name and path, a colour emoji — a marker is ASCII — or **markdown** : no
`**bold**`, no headings, no lists. Backticks around an identifier are the one
exception ; emphasis is CAPS, as everywhere else on this page.

## The eight kinds

### 1 · File header — plain `//`, at the very top

**Never `/** */`.** A block comment binds to the next declaration, which at the
top of a file is an `import` — the editor then shows the file overview when you
hover that import.

**Length is set by what the silent failure costs to explain, not by a count.**
Most headers hold in four lines. Past five, each additional line must name a
distinct failure or precondition rather than elaborate the one above it.

```js
// Drives one provider stream under the four guardrails.
//
// Hand-driven `.next()` : `for await` discards the generator's return value,
// which is the result. The `finally` closes the stream, or an aborted run
// leaks the HTTP body.
```

### 2 · JSDoc on a function, method or class — `/** */`

Every function, method and class gets one, exported or not : what it is, what it
takes, what it returns. A class gets the line that defines it. A `const` bound to
a function is a function ; a callback passed as an argument is not.

```js
/** Holds the dictionary */
export class AbstractDictionary {
	/**
	 * @param {string}   path     Path to json file
	 * @param {string[]} locales  List of locales saved in the file
	 */
	constructor(path, locales) {

	/** Parse the content of the file on disk */
	parse(_text) {

	/**
	 * Translate a string or return original
	 * @param {string} locale
	 * @param {string} str  String to translate
	 * @returns {string}
	 */
	translate(locale, str) {
```

- **One line, `/** x */`, when a quick description is all it needs** — 80
  characters at most, no tag. Anything more takes the block shape : `/**`
  alone, ` * ` prose, ` */` alone.
- **3 lines of prose at most, one tag per line.** `@param {T} name` alone by
  default ; a few words of description when the name and type do not say it. A
  line wrapped under a tag is prose.
- **Types are never dropped** : in `.js` / `.mjs` / `.cjs`, `@param {T}`,
  `@returns {T}` and `@typedef` ARE the types. A parameter object gets a
  `@typedef`, not a `{` … `}` sketch in the description.
- **Trim, never strip.** A block too long loses prose, never the block.
- A JSDoc is free against the 0.20 ratio — the rule mandates it and
  `ts/jsdoc-form` bounds it. Rationale that outgrows three lines goes behind an
  `@see`, and a dead `@see` fails the gate.

An object property and a non-function const take `//` :

```js
	// Path to dictionary file
	this.path = path
```

### 3 · Inline `//` — a step, or a why

Short and precise, where a reader benefits — not on every line. Naming a step is
enough ; it may restate the code when that makes a passage read faster.

```js
	// Don't spam IO with stats, cache for 100ms
	const now = Date.now()
	…
	// Reload on change
	if (!this.loadPromise || mtime !== this.loadedMtime) {
```

What gets cut is narrative prose : the multi-line essay justifying a choice, the
failure story, the history of the change. When the why IS non-obvious — a library
workaround, an external constraint — say it in a line or two :

```js
// VIEWS where Buffer.from(bytes) COPIES — a silent per-page duplication of a
// 40 MB batch.
const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
```

### 4 · Invariant marker — `CAREFUL:`, for what a future reader breaks by being helpful

Reserved for a rule that reads as an arbitrary stylistic choice and is not. The
marker is the ASCII word : U+26A0 is painted as a colour emoji by macOS, and
`comments/colour-glyph` refuses it like any other.

```js
// CAREFUL: the listener is attached BEFORE the first `await`, and that order IS
// the guarantee : an event fired while the file loads is otherwise lost. Moved
// below the await it still passes every test.
```

### 5 · Per-test scenario — one line, only when the test name does not carry it

The test name says what is asserted. This says what it costs when it stops
holding. A test called `a row still inside the TTL is believed` gets nothing.

```js
	// An API key would reach a table every user of the practice can read.
	test('the API key is nowhere in the row, whatever the config held', async () => {
```

### 6 · Inline assertion comment — what this one line proves

```js
		// The flag alone cannot tell « nobody is third-party » from « nobody is
		// saying anything ». This is what distinguishes them.
		assert.equal(view.observedAt, null)
```

### 7 · `@see` — rationale that outgrew three lines

```js
/**
 * Streams the provider's response.
 * @see docs/history/streaming.md#stream-contract
 */
```

### 8 · `gate-ignore` — a waiver, and the reason is mandatory

A bare marker fails : the reason holds at least 12 characters, is not a filler
word and does not restate the rule id. Every waiver is printed in every run, and
one that no longer waives anything is reported stale.

```js
// gate-ignore-file ts/comment-ratio — a 12-line file whose one comment is the
// undici version constraint that explains its existence
```

`gate-ignore <id> — <reason>` waives the line below it (for `ts/comment-ratio`,
the comment block below it) ; `gate-ignore-file <id> — <reason>` waives the file.

## By file kind

Which header a test of each layer carries, what a config file or a migration
says at its top : that part is keyed on the app's own tree and its stack. It is
written when the app is created, in a page beside this one, in about sixty lines.
A component's `<script>` blocks follow this page like any source.
