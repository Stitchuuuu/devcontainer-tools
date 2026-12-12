// The style gate, rule by rule : one tree that makes it red, one that leaves
// it green, read through the program's own output.
//
// A rule whose red case is never run can stop firing without a test noticing.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { FIXTURES, GATE, run, tempCopy } from './helpers.mjs'

const PROGRAM = path.join(GATE, 'style-gate.mjs')

/** Runs the gate on the whole tree of one fixture of tests/fixtures/rules */
const gate = (name, args = []) => run(path.join(FIXTURES, 'rules', name), PROGRAM, ['--all', ...args])

/** Runs git in a temporary repository, under a fixed identity */
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...args], { cwd })

test('ts/comment-ratio : red over 0.20 in the body, with the count', () => {
	const { code, out } = gate('comment-ratio-red')
	assert.equal(code, 1)
	assert.match(out, /^ts\/comment-ratio — 1 refused\n {2}src\/chatty\.mjs\n/m)
	assert.match(
		out,
		/3 comment \/ 10 code = 0\.30, 1 header line\(s\) exempt — 0\.2 allows 2 comment lines here, 1 over/,
	)
})

test('ts/comment-ratio : green at 0.20, however long the header', () => {
	const { code, out } = gate('comment-ratio-green')
	assert.equal(code, 0)
	assert.match(out, /1 file\(s\) in scope — no breach/)
})

test('ts/jsdoc-form : red on a function without JSDoc, with its line', () => {
	const { code, out } = gate('jsdoc-red')
	assert.equal(code, 1)
	assert.match(out, /^ts\/jsdoc-form — 1 refused\n {2}src\/bare\.mjs:3\n {4}function `bare` has no JSDoc/m)
})

test('ts/jsdoc-form : green with it', () => {
	assert.equal(gate('jsdoc-green').code, 0)
})

test('comments/colour-glyph : red on an emoji and on U+26A0, each with its line', () => {
	const { code, out } = gate('glyph-red')
	assert.equal(code, 1)
	assert.match(out, /^comments\/colour-glyph — 2 refused$/m)
	assert.match(out, /src\/glyph\.mjs:3\n {4}U\+26A0 in a comment/)
	assert.match(out, /src\/glyph\.mjs:5\n {4}U\+1F680 in a comment/)
})

test('comments/colour-glyph : green on `CAREFUL:`, and a glyph in a string is not judged', () => {
	assert.equal(gate('glyph-green').code, 0)
})

test('docs/see-anchor : red on a missing page and on a missing heading', () => {
	const { code, out } = gate('see-red')
	assert.equal(code, 1)
	assert.match(out, /src\/see\.mjs:5\n {4}docs\/missing\.md does not exist/)
	assert.match(out, /src\/see\.mjs:11\n {4}docs\/topic\.md has no heading slugging to #no-such-heading/)
})

test('docs/see-anchor : green when the heading exists', () => {
	const { code, out } = gate('see-green')
	assert.equal(code, 0)
	assert.match(out, /docs\/see-anchor {9}1 @see reference\(s\) in scope/)
})

test('docs/page-budget : red at 201 lines', () => {
	const { code, out } = gate('page-red')
	assert.equal(code, 1)
	assert.match(
		out,
		/^docs\/page-budget — 1 refused\n {2}docs\/long\.md\n {4}201 lines against a 200-line ceiling — 1 over/m,
	)
})

test('docs/page-budget : green at 200, STACK.md exempt, a waived page listed', () => {
	const { code, out } = gate('page-green')
	assert.equal(code, 0)
	assert.match(out, /docs\/page-budget {8}3 page\(s\), ceiling 200 lines/)
	assert.match(
		out,
		/docs\/page-budget {8}docs\/credits\.md {2}\(file\)\n {4}« a generated credits list, one line per library »/,
	)
})

test('lessons/entry-budget : red on a missing segment and on a long one, measured unwrapped', () => {
	const { code, out } = gate('lessons-red')
	assert.equal(code, 1)
	assert.match(out, /LESSONS\.md:4\n {4}no \*Why\* · no \*How to apply\*/)
	assert.match(out, /LESSONS\.md:5\n {4}Why 161\/80/)
})

test('lessons/entry-budget : green when each segment holds in a line once unwrapped', () => {
	const { code, out } = gate('lessons-green')
	assert.equal(code, 0)
	assert.match(out, /lessons\/entry-budget {4}2 entr\(ies\)/)
})

test('--json prints the totals the commit gate reads, and every breach', () => {
	const { code, out } = gate('jsdoc-red', ['--json'])
	const report = JSON.parse(out)
	assert.equal(code, 1)
	assert.deepEqual(report.totals, { errors: 1, warnings: 0, infos: 0 })
	assert.equal(report.breaches[0].rule, 'ts/jsdoc-form')
	assert.equal(report.breaches[0].file, 'src/bare.mjs')
	assert.equal(report.breaches[0].line, 3)
})

test('--base judges what changed : committed, staged, unstaged and untracked, nothing else', (t) => {
	const dir = tempCopy(t, 'rules/jsdoc-red')
	/** Writes a source file holding one undocumented function */
	const bare = (name) => fs.writeFileSync(path.join(dir, 'src', name), `// ${name}\n\nexport function f() {}\n`)
	git(dir, 'init', '-q')
	git(dir, 'add', '.')
	git(dir, 'commit', '-qm', 'base')
	for (const name of ['committed.mjs', 'staged.mjs', 'unstaged.mjs', 'untracked.mjs']) bare(name)
	git(dir, 'add', 'src/committed.mjs', 'src/unstaged.mjs')
	git(dir, 'commit', '-qm', 'second')
	git(dir, 'add', 'src/staged.mjs')
	fs.appendFileSync(path.join(dir, 'src/unstaged.mjs'), 'export const more = 1\n')

	const { code, out } = run(dir, PROGRAM, ['--base', 'HEAD~1', '--json'])
	const report = JSON.parse(out)
	assert.equal(code, 1)
	// src/bare.mjs breaks the rule too, and was not touched since the base.
	assert.deepEqual(
		report.breaches.map((item) => item.file),
		['src/committed.mjs', 'src/staged.mjs', 'src/unstaged.mjs', 'src/untracked.mjs'],
	)
})

test('no mode is a usage error, never a verdict', () => {
	const { code, err } = run(FIXTURES, PROGRAM)
	assert.equal(code, 2)
	assert.match(err, /--base <ref>, --staged or --all is required/)
})

test('a base that is not a commit stops the run', (t) => {
	const dir = tempCopy(t, 'rules/jsdoc-green')
	git(dir, 'init', '-q')
	const { code, err } = run(dir, PROGRAM, ['--base', 'no-such-ref'])
	assert.equal(code, 2)
	assert.match(err, /--base no-such-ref is not a commit of this repository/)
})

test('a file under tests/ is a test by its name only : a helper there is source, held to the comment ratio', (t) => {
	const dir = tempCopy(t, 'rules/comment-ratio-red')
	const chatty = fs.readFileSync(path.join(dir, 'src/chatty.mjs'), 'utf8')
	fs.mkdirSync(path.join(dir, 'tests'))
	fs.writeFileSync(path.join(dir, 'tests/helper.mjs'), chatty)
	fs.writeFileSync(path.join(dir, 'tests/chatty.test.mjs'), chatty)
	fs.rmSync(path.join(dir, 'src/chatty.mjs'))
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 1)
	assert.match(out, /^ts\/comment-ratio — 1 refused\n {2}tests\/helper\.mjs\n/m)
	assert.doesNotMatch(out, /chatty\.test\.mjs/)
})
