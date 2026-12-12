// The comment counter and the JSDoc check, on one fixture per case.
//
// A miscount here is silent everywhere else : the ratio rule would refuse a
// clean file, or pass a file whose comments sit in what it took for a string.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { checkJsdoc, countComments, scan } from '../kit/tools/gate/comments.mjs'
import { FIXTURES } from './helpers.mjs'

const LIMITS = { proseLines: 3, oneLine: 80 }

/** Reads a fixture of tests/fixtures */
const fixture = (name) => fs.readFileSync(path.join(FIXTURES, name), 'utf8')

/** The JSDoc breaches of a fixture */
const jsdoc = (name) => checkJsdoc(scan(fixture(name)), LIMITS)

test('each kind of comment is counted once, the header, JSDoc and separator apart', () => {
	const counts = countComments(fixture('comments/header.mjs'))
	assert.equal(counts.code, 3)
	assert.equal(counts.comment, 7)
	assert.equal(counts.header, 2)
	assert.equal(counts.jsdoc, 1)
	assert.equal(counts.separators, 1)
	// The `//` after a blank line, the trailing one and the block.
	assert.deepEqual(counts.bodyLines, [4, 6, 9])
	assert.equal(counts.body, 3)
})

test('a `//` inside a string or a regex is not a comment', () => {
	const counts = countComments(fixture('comments/string.mjs'))
	assert.equal(counts.code, 4)
	assert.deepEqual(counts.bodyLines, [1])
})

test('a template literal spanning lines is code, through a nested `${ }`', () => {
	const counts = countComments(fixture('comments/template.mjs'))
	assert.equal(counts.code, 7)
	assert.equal(counts.comment, 1)
	assert.deepEqual(counts.bodyLines, [7])
})

test('a header after a shebang is still the header', () => {
	const counts = countComments(fixture('comments/shebang.mjs'))
	assert.equal(counts.header, 1)
	assert.equal(counts.code, 1)
	assert.equal(counts.body, 0)
})

test('the code view keeps every line and blanks comments and string contents', () => {
	const source = "const a = 'x // y' // z\n/* b */ const c = `d ${a} e`\n"
	const { code, comments } = scan(source)
	assert.equal(code, "const a = '      '     \n        const c = `  ${a}  `\n")
	assert.deepEqual(
		comments.map(({ kind, line, own, text }) => ({ kind, line, own, text })),
		[
			{ kind: 'line', line: 1, own: false, text: '// z' },
			{ kind: 'block', line: 2, own: true, text: '/* b */' },
		],
	)
})

test('a function, a method and a class without JSDoc are refused, each with its line', () => {
	const found = jsdoc('jsdoc/missing.mjs')
	assert.deepEqual(
		found.map((item) => item.line),
		[3, 4, 5, 6, 10, 11, 12, 13],
	)
	assert.match(found[0].detail, /^function `plain` has no JSDoc/)
	assert.match(found[3].detail, /^function `multi` has no JSDoc/)
	assert.match(found[4].detail, /^class `Box` has no JSDoc/)
	assert.match(found[7].detail, /^method `#make` has no JSDoc/)
})

test('documented declarations pass : a setter after its getter, a note before a method', () => {
	assert.deepEqual(jsdoc('jsdoc/documented.mjs'), [])
})

test('a JSDoc out of shape is refused with what is wrong', () => {
	const found = jsdoc('jsdoc/form.mjs').map((item) => `${item.line} ${item.detail}`)
	assert.equal(found.length, 5)
	assert.match(found[0], /^3 a one-line JSDoc holds a description of 80 characters at most, no tag/)
	assert.match(found[1], /^6 prose after `\/\*\*`/)
	assert.match(found[2], /^7 `\*\/` must be alone on its line/)
	assert.match(found[3], /^10 4 lines of JSDoc prose — 3 max/)
	assert.match(found[4], /^18 markdown in a comment/)
})
