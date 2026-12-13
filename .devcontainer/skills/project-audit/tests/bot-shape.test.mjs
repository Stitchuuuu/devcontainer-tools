// A bot's shape : packages in sub-folders, an archive of old code, a preload the
// kit's runner skips, plans with copies and folders without a STATUS.md.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { before, test } from 'node:test'
import { measure } from '../measure.mjs'
import { pickFiles } from '../page.mjs'
import { cli, tempDir, writeTree } from './helpers.mjs'

const LONG = `# Bot\n\n${'A line.\n'.repeat(208)}`
const OLD = 'var a = 1;\n'.repeat(400)
const GATE = {
	code: 1,
	command: 'fake gate',
	json: {
		verdict: 'RED',
		totals: { errors: 6, warnings: 0 },
		steps: {
			format: { checked: 4, prettier: '3.10.2', unformatted: ['archive/old/big.js', 'content/ex.js'] },
			style: {
				breaches: [
					{ rule: 'ts/jsdoc-form', file: 'archive/old/big.js', line: 1 },
					{ rule: 'ts/jsdoc-form', file: 'archive/old/big.js', line: 2 },
					{ rule: 'ts/jsdoc-form', file: 'archive/old/big.js', line: 3 },
					{ rule: 'ts/jsdoc-form', file: 'bot/lib/a.mjs', line: 1 },
				],
				exceptions: [],
				not_asserted: [],
			},
			'doc refs': { pages: 2, refs: 0, links: 0, failures: [] },
			tests: {
				totals: { pass: 1, fail: 0, skip: 0, ms: 2000 },
				layers: { L1: { title: 'Unit', files: ['bot/test/a.test.mjs'], pass: 1, fail: 0, skip: 0, ms: 5000 } },
				failures: [],
			},
		},
	},
}

let result
const scope = { after: (f) => process.on('exit', f) }

before(() => {
	const app = tempDir(scope)
	writeTree(app, {
		'package.json':
			'{ "type": "module", "scripts": { "test": "node --test --experimental-test-coverage bot/test/*.test.mjs" } }\n',
		'README.md': '# App\n',
		'bot/package.json':
			'{ "type": "module", "scripts": { "pretest": "node prep.mjs", "test": "node --test --import ./test/setup.mjs test/*.test.mjs" } }\n',
		'bot/README.md': LONG,
		'bot/lib/a.mjs': "/** A */\nexport const a = () => {\n  return 'a'\n}\n",
		'bot/test/a.test.mjs':
			"import { test } from 'node:test'\nimport { a } from '../lib/a.mjs'\n\ntest('a', () => a())\n",
		'content/ex.js': 'function f() {\n\treturn 1;\n}\n',
		'archive/old/big.js': OLD,
		'archive/old/b.js': "import './big.js'\n",
	})
	const plans = tempDir(scope)
	writeTree(plans, {
		'live/STATUS.md': '| # | Status |\n|---|---|\n| 1 | 🚧 |\n',
		'live/backup-2026/plans-snapshot/STATUS.md': '| # | Status |\n|---|---|\n| 1 | 📋 |\n',
		'untracked/sessions/s.md': 'Do it.\n',
		'site-backup-tool/STATUS.md': '| # | Status |\n|---|---|\n| 1 | ✅ |\n',
		'live/sessions/a.md': 'Do it.\n',
		'live/backup-2026/plans-snapshot/sessions/b.md': 'Read eslint.\n',
	})
	result = measure(app, { plans, recaps: tempDir(scope), gate: GATE })
})

/**
 * The value of one row of one axis
 * @param {string} axis
 * @param {RegExp} what
 * @returns {string}
 */
function value(axis, what) {
	const row = result.axes.find((a) => a.name === axis).rows.find((r) => what.test(r.what))
	assert.ok(row, `${axis} has a row ${what}`)
	return row.value
}

test('archived code is counted apart : not the largest, not untested, not the live style', () => {
	assert.equal(value('Layout', /^Kept code/), '2 files, 401 lines : archive')
	assert.match(value('Layout', /^Largest/), /^bot\/lib\/a\.mjs 4 · bot\/test\/a\.test\.mjs 4 · content\/ex\.js 3$/)
	assert.equal(value('Tests', /no test reaches/), '1 of 2 : content 1')
	assert.equal(value('Rules', /live code/), '1 lines end with `;`, in 1 of 3 files')
	assert.equal(value('Rules', /whole app/), '401 lines end with `;`, in 2 of 5 files')
	assert.deepEqual(Object.keys(result.facts.lines).sort(), ['bot/lib/a.mjs', 'bot/test/a.test.mjs', 'content/ex.js'])
	assert.ok(pickFiles(result.facts, 1).every((p) => !p.file.startsWith('archive/')))
})

test('the gate rows say how much of a count sits in kept folders', () => {
	assert.equal(
		value('Gate', /^Format/),
		"2 of 4 files not in the kit's format (prettier 3.10.2), 1 files in kept folders",
	)
	assert.equal(
		value('Gate', /^Style `ts\/jsdoc-form`/),
		'4 breaches in 2 files, 3 breaches in kept folders, 1 files in kept folders',
	)
})

test('indentation is read per folder', () => {
	assert.equal(value('Rules', /^Indented lines by folder/), 'archive 0 / 0 · bot 0 / 1 · content 1 / 0')
})

test('test time : the run wall clock beside the per-file sum', () => {
	assert.equal(value('Gate', /^Tests/), '1 pass · 0 fail · 0 skip · 2.0 s wall')
	assert.match(value('Tests', /^Layer L1/), /5\.0 s summed over test files$/)
})

test("a package's test setup the kit's runner skips is named", () => {
	assert.equal(
		value('Tests', /setup the kit's runner skips/),
		'2 : bot/package.json (pretest `node prep.mjs` ; --import ./test/setup.mjs) · package.json (--experimental-test-coverage)',
	)
})

test("each package's README is a doc page, measured against the cap", () => {
	assert.match(value('Docs', /^Pages over 200/), /^1 : bot\/README\.md$/)
	assert.equal(value('Docs', /^Pages \(/), '2')
})

test('plans : a backup copy is not a plan, a folder with no STATUS.md is named, no host file is a 0', () => {
	assert.ok(!result.axes[5].rows.some((r) => r.what.startsWith('`live/backup')))
	assert.equal(value('Plans', /^Copies not counted/), '1 : live/backup-2026/plans-snapshot/STATUS.md')
	assert.equal(value('Plans', /^Plan folders with no STATUS/), '1 : untracked')
	assert.equal(value('Plans', /^Host step files/), '0')
	assert.match(value('Plans', /^`site-backup-tool`/), /^1 rows/)
	assert.equal(value('Rules', /^Session prompts/), '0 of 2')
})

test('measure --measures renders a saved run without running the gate again', (t) => {
	const file = path.join(tempDir(t), 'measures.json')
	fs.writeFileSync(file, JSON.stringify(result))
	const r = cli(['measure', result.app, '--measures', file])
	assert.equal(r.code, 0, r.err)
	assert.match(r.out, /^# Measures — /)
	assert.match(r.out, /fake gate/)
	assert.equal((r.out.match(/^\| What \| Value \| Source \|$/gm) ?? []).length, 6)
})
