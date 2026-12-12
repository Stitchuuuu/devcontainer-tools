// The doc references : each kind of breach red with its message, a clean page
// green. The pages are written by the tests : a committed page linking into
// plans/ would be the very breach this check is for.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { GATE, run } from './helpers.mjs'

const PROGRAM = path.join(GATE, 'check-doc-refs.mjs')

/**
 * A temporary app : a 3-line source, a package.json, and the given pages.
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} pages Path → text
 * @returns {string}
 */
function app(t, pages) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-gate-refs-'))
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
	const files = { 'package.json': '{}\n', 'src/a.mjs': '// one\n// two\n// three', ...pages }
	for (const file in files) {
		fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
		fs.writeFileSync(path.join(dir, file), files[file])
	}
	return dir
}

test('a clean page is green : references, links, fences, inline code and external links', (t) => {
	const dir = app(t, {
		'README.md': '# App\n\nThe source : `src/a.mjs:3`, [the guide](docs/guide.md#start).\n',
		'docs/guide.md': [
			'# Guide',
			'',
			'[Back](../README.md) · [site](https://example.com) · [mail](mailto:a@b.c) · [top](#guide)',
			'',
			'```',
			'at src/gone.mjs:12',
			'```',
			'',
			'Written as code, not a link : `[x](nowhere.md)`.',
			'',
			'- a list item with its sample :',
			'',
			'  ```md',
			'  [x](nope.md) and `gone.mjs:5`',
			'  ```',
			'',
			'[a folder of the app named plans](../src/plans/a.md)',
			'',
		].join('\n'),
		'src/plans/a.md': '# Not a plan\n',
	})
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 0)
	assert.equal(out, 'doc refs : 2 page(s), 1 path:NN reference(s), 3 link(s) — all resolve\n')
})

test('a dead path:NN is red', (t) => {
	const dir = app(t, { 'docs/a.md': '# A\n\nSee `src/gone.mjs:3`.\n' })
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(out, /^FAIL {2}docs\/a\.md:3 -> src\/gone\.mjs:3 — the file does not exist$/m)
	assert.match(out, /^doc refs — 1 refused, in 1 page\(s\), 1 path:NN reference\(s\), 0 link\(s\)$/m)
})

test('a path:NN past the end of its file is red', (t) => {
	const dir = app(t, { 'docs/a.md': '# A\n\nSee `src/a.mjs:4`.\n' })
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(out, /^FAIL {2}docs\/a\.md:3 -> src\/a\.mjs:4 — src\/a\.mjs has only 3 lines$/m)
})

test('a dead relative link is red', (t) => {
	const dir = app(t, { 'docs/a.md': '# A\n\n[the source](../src/nope.mjs)\n' })
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(out, /^FAIL {2}docs\/a\.md:3 -> \.\.\/src\/nope\.mjs — no such file$/m)
})

test('a link into plans/ is red, even when the file exists', (t) => {
	const dir = app(t, {
		'plans/x/STATUS.md': '# Status\n',
		'docs/a.md': '# A\n\n[the plan](../plans/x/STATUS.md), row `plans/x/STATUS.md:1`\n',
	})
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(
		out,
		/^FAIL {2}docs\/a\.md:3 -> plans\/x\/STATUS\.md:1 — a reference into plans\/ — plans are not shipped$/m,
	)
	assert.match(
		out,
		/^FAIL {2}docs\/a\.md:3 -> \.\.\/plans\/x\/STATUS\.md — a link into plans\/ — plans are not shipped, the link rots$/m,
	)
})

test('a bare file name resolves to a namesake in the page’s package, printed as NEAR', (t) => {
	const dir = app(t, {
		'docs/a.md': '# A\n\nSee `a.mjs:2`.\n',
		'docs/package.json': '{}\n',
		'docs/sub/a.mjs': '1\n2\n',
	})
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 0)
	assert.match(out, /^NEAR {2}docs\/a\.md:3 -> a\.mjs:2 — resolved to docs\/sub\/a\.mjs$/m)
})

test('skipped folders and the config’s ignore are not read', (t) => {
	const dir = app(t, {
		'docs/old/a.md': '# Old\n\nSee `src/gone.mjs:3`.\n',
		'rules.config.mjs': [
			"import kit from './kit.mjs'",
			"export default { ...kit, docRefs: { top: true, folders: ['docs'], skip: ['docs/old'] } }",
			'',
		].join('\n'),
		'kit.mjs': fs.readFileSync(path.join(GATE, 'rules.config.mjs'), 'utf8'),
	})
	const { code, out } = run(dir, PROGRAM, ['--all', '--config', 'rules.config.mjs'])
	assert.equal(code, 0)
	assert.match(out, /^doc refs : 0 page\(s\)/m)
})

test('a reference-style definition is checked like an inline link', (t) => {
	const dir = app(t, {
		'README.md': [
			'# App',
			'',
			'[live][a] · [dead][b] · [site][c] · [top][d] · [titled][e]',
			'',
			'[a]: ./docs/guide.md',
			'[b]: ./docs/missing.md',
			'[c]: https://example.com',
			'[d]: #app',
			'[e]: <docs/guide.md> "Guide"',
			'',
		].join('\n'),
		'docs/guide.md': '# Guide\n',
	})
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(out, /^FAIL {2}README\.md:6 -> \.\/docs\/missing\.md — no such file$/m)
	assert.equal(out.match(/^FAIL/gm).length, 1)
	assert.match(out, /3 link\(s\)/)
})
