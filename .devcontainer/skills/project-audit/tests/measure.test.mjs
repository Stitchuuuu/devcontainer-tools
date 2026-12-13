// The six axes on the fixture app : each number asserted, not only its presence.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { before, test } from 'node:test'
import { measure, statusCells, toMarkdown } from '../measure.mjs'
import { fixtureApp, tempDir, writeTree } from './helpers.mjs'

const STATUS = `# Status

| Session | Brief | Status | Prompt |
|---|---|---|---|
| 1 | one | ✅ | — |
| 2 | two | 🚧 | [p](sessions/s2.md) |
| 3 | three | 📋 | — |
| 4 | four | ⚠ blocked | — |

Next : ⚠ not a row.
`
const DONE = '| Session | Status |\n|---|---|\n| 1 | ✅ |\n'
const HOST = '| # | Step | Status |\n|---|---|---|\n| 1 | Firewall | ✅ done |\n| 2 | Relay | asked |\n'

let result
const scope = { after: (f) => process.on('exit', f) }

before(() => {
	const app = fixtureApp(scope)
	const plans = tempDir(scope)
	const recaps = tempDir(scope)
	writeTree(plans, {
		'open/STATUS.md': STATUS,
		'open/HOST-STEPS.md': HOST,
		'open/sessions/s2.md': 'Read `docs/dev/rules/` first.\n',
		'open/sessions/s3.md': 'Build it.\n',
		'shipped/STATUS.md': DONE,
		'kept/STATUS.md': DONE,
	})
	fs.mkdirSync(path.join(recaps, 'kept'))
	result = measure(app, { plans, recaps })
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

test('the axes come in their order, every row with a source', () => {
	assert.deepEqual(
		result.axes.map((a) => a.name),
		['Rules', 'Gate', 'Docs', 'Layout', 'Tests', 'Plans'],
	)
	for (const axis of result.axes) for (const row of axis.rows) assert.ok(row.source, `${axis.name} / ${row.what}`)
})

test('Rules : no config shipped, the `;` lines counted, prompts naming a rule file', () => {
	assert.equal(value('Rules', /^Format or lint/), '0')
	assert.equal(value('Rules', /whole app/), '1 lines end with `;`, in 1 of 4 files')
	assert.equal(value('Rules', /in `src\/`/), '1 lines end with `;`, in 1 of 3 files')
	assert.equal(value('Rules', /Session prompts/), '1 of 2')
})

test('Gate : the kit run from outside, red on format and naming the `;` file', () => {
	assert.equal(result.facts.gate.code, 1)
	assert.match(value('Gate', /^Verdict/), /^RED/)
	assert.equal(value('Gate', /^Format/), "1 of 4 files not in the kit's format (prettier 3.10.2)")
	assert.deepEqual(result.facts.gate.json.steps.format.unformatted, ['src/model/sum.mjs'])
	assert.match(value('Gate', /^Tests/), /^1 pass · 0 fail · 0 skip · \d+\.\d s wall$/)
})

test('Docs : the doc set present and absent, no dead reference', () => {
	assert.equal(value('Docs', /`docs\/STACK.md`/), '3 lines (exempt)')
	assert.equal(value('Docs', /`docs\/TESTING.md`/), 'absent')
	assert.equal(value('Docs', /`docs\/WHERE.md`/), '4 lines')
	assert.equal(value('Docs', /^Dead/), '0 of 1')
})

test('Layout : the kind-named folder and the single small consumer', () => {
	assert.equal(value('Layout', /kind of code/), '1 : src/lib')
	assert.equal(value('Layout', /Single-consumer/), '2 : src/lib/pad.mjs, src/model/sum.mjs')
	assert.match(value('Layout', /^Largest/), /^src\/view\/show\.mjs 7/)
})

test('Tests : one test file, what it does not reach', () => {
	assert.equal(value('Tests', /^Test files/), '1 : tests 1')
	assert.equal(value('Tests', /no test imports/), '2 of 3')
	assert.equal(value('Tests', /no test reaches/), '2 of 3 : src 2')
	assert.deepEqual(result.facts.unreached, ['src/lib/pad.mjs', 'src/view/show.mjs'])
})

test('Plans : open rows by mark, recaps written, skipped or missing, host steps pending', () => {
	assert.equal(value('Plans', /^`open`/), '4 rows : 1 ✅ · 1 🚧 · 1 📋 · 1 ⚠ — not finished')
	assert.equal(value('Plans', /^`kept`/), '1 rows : 1 ✅ · 0 🚧 · 0 📋 · 0 ⚠ — recap written')
	assert.equal(value('Plans', /^`shipped`/), '1 rows : 1 ✅ · 0 🚧 · 0 📋 · 0 ⚠ — recap MISSING')
	assert.equal(value('Plans', /^Host steps/), '1 of 2 pending')
})

test('statusCells reads the status column only, never prose', () => {
	assert.deepEqual(statusCells(STATUS), ['✅', '🚧', '📋', '⚠ blocked'])
})

test('the Markdown page has one table per axis and escapes pipes', () => {
	const md = toMarkdown(result)
	assert.equal((md.match(/^\| What \| Value \| Source \|$/gm) ?? []).length, 6)
	assert.ok(!/[^\\]\|[^ \n-]/.test(md.split('\n').filter((l) => l.startsWith('| Format or lint'))[0]))
})

test('a file a test loads by its name counts as reached, with what it imports', (t) => {
	const app = tempDir(t)
	writeTree(app, {
		'src/Card.svelte': "<script>\nimport { label } from './label.mjs'\n</script>\n",
		'src/label.mjs': '/** A label */\nexport const label = 1\n',
		'src/alone.mjs': '/** Alone */\nexport const alone = 1\n',
		'tests/card.test.mjs': "import { test } from 'node:test'\n\ntest('renders', () => load('Card.svelte'))\n",
	})
	const gate = { code: 2, command: 'not run', json: null }
	const found = measure(app, { plans: null, gate })
	const rows = found.axes.find((a) => a.name === 'Tests').rows
	assert.equal(rows.find((r) => /no test imports/.test(r.what)).value, '3 of 3')
	assert.equal(rows.find((r) => /by import or by file name/.test(r.what)).value, '1 of 3 : src 1')
	assert.deepEqual(found.facts.unreached, ['src/alone.mjs'])
	assert.equal(found.axes.find((a) => a.name === 'Gate').rows[0].value, 'not measured (exit 2)')
})
