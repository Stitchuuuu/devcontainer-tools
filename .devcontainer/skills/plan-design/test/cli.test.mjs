// The program as it is called : pick, init and check through the command
// line, in a temp dir. One fixture per breach of the closing check, each cut
// from the clean one, so a breach that stops being seen fails by name.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { check, parseDesign } from '../check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLI = path.join(HERE, '..', 'plan-design.mjs')
const FACTS = path.join(HERE, 'fixtures', 'facts-feature.json')
const CLEAN = fs.readFileSync(path.join(HERE, 'fixtures', 'clean.md'), 'utf8')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-design-'))
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }))

/**
 * Run the program
 * @param {...string} args
 * @returns {{status: number, stdout: string, stderr: string}}
 */
function run(...args) {
	const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
	return { status, stdout, stderr }
}

/**
 * The clean fixture with one passage replaced, checked through the program
 * @param {string} name  File name of the broken fixture
 * @param {string} from  A passage that is in the clean fixture exactly once
 * @param {string} to
 * @returns {{status: number, lines: string[], line: number}}  `line` is where the passage started
 */
function broken(name, from, to) {
	assert.equal(CLEAN.split(from).length, 2, `« ${from} » must be in the clean fixture exactly once`)
	const file = path.join(TMP, name)
	fs.writeFileSync(file, CLEAN.replace(from, to))
	const { status, stdout } = run('check', file)
	return { status, lines: stdout.trim().split('\n'), line: CLEAN.slice(0, CLEAN.indexOf(from)).split('\n').length }
}

test('pick prints the table, and --json the same pick for a program', () => {
	const table = run('pick', '--type', 'feature', '--facts', FACTS)
	assert.equal(table.status, 0)
	assert.match(table.stdout, /^## Pieces of this plan {2}\(type : feature\)\n\n\| Piece \| In \/ out \| Why \|/)
	assert.match(table.stdout, /\n\| 7 Data model \| in \| adds the `Loan\.photo` field to the stored document \|\n/)
	const json = JSON.parse(run('pick', '--type', 'feature', '--facts', FACTS, '--json').stdout)
	assert.equal(json.pieces.length, 26)
	assert.deepEqual(json.pieces[6], {
		id: 7,
		name: 'Data model',
		pick: 'in',
		why: 'adds the `Loan.photo` field to the stored document',
		cell: 'if',
	})
})

test('a call that cannot be answered exits 2 and names what is missing', () => {
	const noFacts = run('pick', '--type', 'bugfix')
	assert.equal(noFacts.status, 2)
	assert.match(noFacts.stderr, /fact needed[\s\S]*number-decides[\s\S]*kev-only/)
	assert.equal(run('pick', '--type', 'epic').status, 2)
	assert.equal(run('pick').status, 2)
	assert.equal(run('bake').status, 2)
})

test('facts prints the file to fill, and that file is accepted back', () => {
	const file = path.join(TMP, 'facts.json')
	const printed = run('facts', '--type', 'docs')
	assert.equal(printed.status, 0)
	fs.writeFileSync(file, printed.stdout)
	assert.equal(Object.keys(JSON.parse(printed.stdout)).length, 15)
	assert.equal(run('pick', '--type', 'docs', '--facts', file).status, 0)
})

test('init writes design/DESIGN.md with the table, a section per piece picked in, and no {{ left', () => {
	const plan = path.join(TMP, 'plans', 'prets-photo')
	const docs = path.join(TMP, 'apps', 'prets', 'docs')
	const made = run('init', plan, '--type', 'feature', '--facts', FACTS, '--docs', docs)
	assert.equal(made.status, 0, made.stderr)
	const file = path.join(plan, 'design', 'DESIGN.md')
	assert.equal(made.stdout.trim(), file)
	const text = fs.readFileSync(file, 'utf8')
	assert.ok(!text.includes('{{') && !text.includes('}}'))
	assert.match(text, /^# Design — prets-photo\n/)
	const design = parseDesign(text)
	assert.equal(design.rows.length, 26)
	assert.deepEqual(design.types, ['feature'])
	const ins = design.rows.filter((r) => r.pick === 'in').map((r) => r.id)
	assert.deepEqual(Object.keys(design.sections).map(Number), ins)
	// The data model is a committed page of the app : the plan links it, by a relative path.
	assert.ok(text.includes('- Page : [DATA.md](../../../apps/prets/docs/DATA.md)'))
	for (const dir of ['diagrams', 'wireframes', 'mockups'])
		assert.ok(fs.statSync(path.join(plan, 'design', dir)).isDirectory())
	// Fresh from the templates, nothing is designed yet : the check refuses it, piece by piece.
	const fresh = run('check', file)
	assert.equal(fresh.status, 1)
	assert.match(fresh.stdout, /DESIGN\.md:\d+ piece 1 Brief : « TBD » inside an in piece/)
	// A second init does not overwrite what was written since.
	assert.equal(run('init', plan, '--type', 'feature', '--facts', FACTS).status, 2)
	assert.equal(run('init', plan, '--type', 'feature', '--facts', FACTS, '--force').status, 0)
})

test('init for an app : the five pieces that outlive the plan each ask for their committed page, and layout keeps its slot', () => {
	const plan = path.join(TMP, 'plans', 'new-app')
	const facts = path.join(TMP, 'app-facts.json')
	fs.writeFileSync(
		facts,
		JSON.stringify({
			screen: 'yes',
			'new-look': 'yes',
			'number-decides': 'no',
			'kev-only': 'no',
			'personal-data': 'no',
		}),
	)
	assert.equal(run('init', plan, '--type', 'app', '--facts', facts, '--title', 'A new app').status, 0)
	const text = fs.readFileSync(path.join(plan, 'design', 'DESIGN.md'), 'utf8')
	assert.ok(!text.includes('{{'))
	for (const page of ['ARCHITECTURE.md', 'DATA.md', 'FLOWS.md', 'STACK.md', 'WHERE.md']) {
		assert.ok(text.includes(`- Page : TBD — the link to the app's committed \`docs/${page}\``), page)
	}
	// The maintainability defaults fill the slot, as plain lines the check reads.
	assert.match(
		text,
		/<!-- maintainability-defaults:start -->\n### Documentation of this app\n[\s\S]*\n### Layout of this app\n[\s\S]*\n### Web pages of this app\n[\s\S]*\n<!-- maintainability-defaults:end -->/,
	)
})

test('init for a research plan writes the short form under the heading', () => {
	const plan = path.join(TMP, 'plans', 'study')
	const facts = path.join(TMP, 'study-facts.json')
	fs.writeFileSync(facts, JSON.stringify({ 'number-decides': 'no', 'multi-session': 'no' }))
	assert.equal(run('init', plan, '--type', 'research', '--facts', facts).status, 0)
	assert.match(
		fs.readFileSync(path.join(plan, 'design', 'DESIGN.md'), 'utf8'),
		/## 5 · Technical solution, simply\n\nShort form : the question\.\n/,
	)
})

test('every piece has its template, named after its number and slug, starting with its heading', async () => {
	const { PIECES } = await import('../catalogue.mjs')
	const dir = path.join(HERE, '..', 'templates', 'pieces')
	assert.equal(fs.readdirSync(dir).length, 26)
	for (const piece of PIECES) {
		const text = fs.readFileSync(path.join(dir, `${String(piece.id).padStart(2, '0')}-${piece.slug}.md`), 'utf8')
		assert.ok(text.startsWith(`## ${piece.id} · ${piece.name}\n`), `piece ${piece.id}`)
	}
})

test('the clean fixture passes', () => {
	const clean = run('check', path.join(HERE, 'fixtures', 'clean.md'))
	assert.equal(clean.stdout, '')
	assert.equal(clean.status, 0)
})

test('breach : a piece is missing from the pick table', () => {
	const { status, lines } = broken(
		'missing-piece.md',
		'| 13 Graph of numbers | out | no measurement decides anything here |\n',
		'',
	)
	assert.equal(status, 1)
	assert.equal(lines.length, 1)
	assert.match(lines[0], /missing-piece\.md:6 piece 13 Graph of numbers : missing from the pick table$/)
})

test('breach : no pick table at all', () => {
	const { status, lines } = broken('no-table.md', '## Pieces of this plan  (type : feature)', '## The pieces')
	assert.equal(status, 1)
	assert.match(lines[0], /no-table\.md:1 pick table : no « ## Pieces of this plan » table$/)
})

test('breach : « TBD », « to be designed » or « first session will design it » inside an in piece', () => {
	const tbd = broken('tbd.md', '- Expected waivers : none', '- Expected waivers : TBD')
	assert.equal(tbd.status, 1)
	assert.equal(tbd.lines.length, 1)
	assert.equal(tbd.lines[0], `${path.join(TMP, 'tbd.md')}:${tbd.line} piece 17 Rule gate : « TBD » inside an in piece`)
	const later = broken(
		'to-be-designed.md',
		'- the store : unchanged, the document only grows',
		'- the store : to be designed',
	)
	assert.match(
		later.lines[0],
		new RegExp(`:${later.line} piece 5 Technical solution, simply : « to be designed » inside an in piece$`),
	)
	const first = broken('first-session.md', '- JPEG only, quality 0.8.', '- The format : first session will design it.')
	assert.match(
		first.lines[0],
		new RegExp(
			`:${first.line} piece 21 Open questions and assumptions : « first session will design it » inside an in piece$`,
		),
	)
})

test('breach : a piece picked in has no section, or an empty one', () => {
	const none = broken('no-section.md', '## 19 · Out of scope', '## Out of scope')
	assert.equal(none.status, 1)
	assert.match(
		none.lines[0],
		/no-section\.md:28 piece 19 Out of scope : picked in, and no « ## 19 · Out of scope » section$/,
	)
	const empty = broken('empty-section.md', '- Take a photo from the installed app on the iPhone.\n', '')
	assert.match(
		empty.lines[0],
		new RegExp(`:${empty.line - 5} piece 24 Host steps and Kev-only checks : picked in, and its section is empty$`),
	)
})

test('breach : an out why that cites no fact', () => {
	const { status, lines, line } = broken(
		'not-needed.md',
		'| 14 Stack and stack doc | out | no new dependency, no new runtime |',
		'| 14 Stack and stack doc | out | not needed here at all |',
	)
	assert.equal(status, 1)
	assert.equal(lines.length, 1)
	assert.match(
		lines[0],
		new RegExp(
			`:${line} piece 14 Stack and stack doc : the out why cites no fact about the request \\(« not needed here at all »\\)$`,
		),
	)
	const blank = broken(
		'blank-why.md',
		'| 23 Sessions, models, cost | out | a single session |',
		'| 23 Sessions, models, cost | out | |',
	)
	assert.match(blank.lines[0], /piece 23 Sessions, models, cost : the out why cites no fact/)
	const neither = broken(
		'maybe.md',
		'| 25 Security and privacy note | out |',
		'| 25 Security and privacy note | later |',
	)
	assert.match(neither.lines[0], /piece 25 Security and privacy note : « in » or « out » expected, got « later »$/)
})

test("breach : an acceptance line that names no check, or Kev's eyes with no reason", () => {
	const bare = broken(
		'acceptance.md',
		'- the gate passes — check : `node tools/gate/gate.mjs --base main`',
		'- the gate passes',
	)
	assert.equal(bare.status, 1)
	assert.equal(bare.lines.length, 1)
	assert.match(bare.lines[0], new RegExp(`:${bare.line} piece 20 Acceptance : acceptance line names neither its check`))
	const eyes = broken(
		'eyes.md',
		" — Kev's eyes : a machine cannot judge whether the object is recognisable",
		" — Kev's eyes",
	)
	assert.match(eyes.lines[0], /piece 20 Acceptance : « Kev's eyes » without its reason/)
})

test('breach : an open question that is neither a card nor owned by a named spike session', () => {
	const loose = broken(
		'question.md',
		'- Keep the original picture as well → card : photo-original',
		'- Keep the original picture as well ?',
	)
	assert.equal(loose.status, 1)
	assert.equal(loose.lines.length, 1)
	assert.match(
		loose.lines[0],
		new RegExp(`:${loose.line} piece 21 Open questions and assumptions : open question is neither a card`),
	)
	const unnamed = broken('spike.md', 'an installed page → spike : session 1', 'an installed page → spike : later')
	assert.match(unnamed.lines[0], /piece 21 .* open question is neither a card/)
	const absent = broken('no-list.md', '### Open questions', '### Questions')
	assert.match(absent.lines[0], /piece 21 .* no « ### Open questions » list/)
})

test('no open question is said, not left blank', () => {
	const said = CLEAN.replace(/### Open questions\n\n[\s\S]*?\n\n## 24/, '### Open questions\n\n- none\n\n## 24')
	assert.notEqual(said, CLEAN)
	assert.deepEqual(check(said), [])
	const blank = CLEAN.replace(/### Open questions\n\n[\s\S]*?\n\n## 24/, '### Open questions\n\n## 24')
	assert.deepEqual(
		check(blank).map((b) => b.message),
		['« ### Open questions » is empty (« - none » when there is none)'],
	)
})

test('guidance in an HTML comment is not plan text, and a pick row may carry the name alone', () => {
	assert.deepEqual(check(CLEAN.replace('## 1 · Brief\n', '## 1 · Brief\n\n<!-- TBD : to be designed -->\n')), [])
	assert.deepEqual(check(CLEAN.replace('| 1 Brief | in |', '| Brief | in |')), [])
})

test('a bad call prints the usage, which lists phases and attach', () => {
	const { status, stderr } = run('later')
	assert.equal(status, 2)
	assert.match(stderr, /unknown command « later »/)
	assert.match(stderr, /plan-design\.mjs phases <plan-dir> \[--for start\|close\|row:<id>\] \[--json\]/)
	assert.match(
		stderr,
		/plan-design\.mjs attach <plan-dir> --phase <phase> \[--row <id>\] \[--step <id>\] \[--holds <row,row>\] \[--kind <kind> --src <path\|url> --label "<text>"\]/,
	)
})
