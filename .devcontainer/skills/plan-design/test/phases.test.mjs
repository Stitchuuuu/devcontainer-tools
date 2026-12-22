// The record of a plan's phases : the state of an entry, one case per line of
// the state table, through `entryState` ; then `phases` and `attach` through
// the command line, on the shared example copied into a temp plan, and `page`
// merging into a file a session already wrote.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { entryState, problemOf } from '../phases.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLI = path.join(HERE, '..', 'plan-design.mjs')
const EXAMPLE = path.join(HERE, 'fixtures', 'phases', 'example.json')
const STEPS = path.join(HERE, 'fixtures', 'phases', 'example-steps.json')
const CLEAN = fs.readFileSync(path.join(HERE, 'fixtures', 'clean.md'), 'utf8')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-design-phases-'))
const PAGES = path.join(TMP, 'pages')
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }))

/**
 * Run the program from `cwd`
 * @param {string[]} args
 * @param {string} [cwd]
 * @returns {{status: number, stdout: string, stderr: string, lines: string[]}}
 */
function run(args, cwd = TMP) {
	const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd })
	return { status, stdout, stderr, lines: stdout.trim().split('\n') }
}

/**
 * A plan folder TMP/<name>/plans/demo, its phases.json the shared example
 * @param {string} name
 * @returns {string}
 */
function example(name) {
	const dir = path.join(TMP, name, 'plans', 'demo')
	fs.mkdirSync(dir, { recursive: true })
	fs.copyFileSync(EXAMPLE, path.join(dir, 'phases.json'))
	return dir
}

/**
 * Write a JSON file, its folders made
 * @param {string} file
 * @param {unknown} value
 */
function put(file, value) {
	fs.mkdirSync(path.dirname(file), { recursive: true })
	fs.writeFileSync(file, JSON.stringify(value))
}

/** Answers with nothing said */
const none = () => ({ validation: { choices: {}, notes: {} }, done: {}, questions: {} })

/**
 * Answers where the validation page said `choices`, with the « Fait » of `done`
 * @param {Object<string, string>} choices
 * @param {Object<string, string>} [done]
 */
const said = (choices, done = {}) => ({ ...none(), validation: { choices, notes: {} }, done })

/** A card reference of an entry */
const card = (id, where = 'validation') => ({ id, in: where })

test('the state table : sans objet, à préparer, montrée, à changer, refaite, ok', () => {
	const one = { phase: 'mockups', row: null, cards: [card('piece-10')] }
	assert.equal(entryState({ phase: 'flow', row: null, skip: 'aucun échange' }, none()), 'skipped')
	assert.equal(entryState({ phase: 'flow', row: null }, none()), 'to-prepare')
	assert.equal(entryState({ phase: 'flow', row: null, cards: [] }, none()), 'to-prepare')
	assert.equal(entryState(one, none()), 'shown')
	for (const verdict of ['change', 'question', 'move-in'])
		assert.equal(entryState(one, said({ 'piece-10': verdict })), 'to-change', verdict)
	assert.equal(entryState(one, said({ 'piece-10': 'change' }, { 'piece-10': 'le bouton remonte' })), 'redone')
	for (const verdict of ['ok', 'go', 'tried'])
		assert.equal(entryState(one, said({ 'piece-10': verdict })), 'ok', verdict)
	assert.equal(entryState({ ...one, phase: 'final' }, said({ 'piece-10': 'seen' })), 'ok')
	assert.equal(entryState({ ...one, phase: 'test' }, said({ 'piece-10': 'seen' })), 'shown')
})

test('several cards : à changer wins over refaite, refaite over montrée, montrée over ok', () => {
	const entry = { phase: 'predesign', row: null, cards: ['a', 'b', 'c', 'd'].map((id) => card(id)) }
	const all = { a: 'ok', b: 'change', c: 'question', d: 'ok' }
	assert.equal(entryState(entry, said(all, { c: 'fait' })), 'to-change')
	assert.equal(entryState(entry, said({ ...all, b: 'ok' }, { c: 'fait' })), 'redone')
	assert.equal(entryState(entry, said({ a: 'ok', b: 'ok', c: 'change' }, { c: 'fait' })), 'redone')
	assert.equal(entryState(entry, said({ a: 'ok', b: 'ok', c: 'ok' })), 'shown')
	assert.equal(entryState(entry, said({ a: 'ok', b: 'ok', c: 'ok', d: 'ok' })), 'ok')
})

test('a card of the questions page is read by its id, from either answer file', () => {
	const final = { phase: 'final', row: '3', cards: [card('3-final', 'questions')] }
	const test5 = { ...final, phase: 'test' }
	/** Answers where the questions page said `answer` on 3-final */
	const q = (answer) => ({ ...none(), questions: { '3-final': answer } })
	assert.equal(entryState(final, q({ choice: 'tried' })), 'ok')
	assert.equal(entryState(test5, q({ choice: 'tried' })), 'ok')
	assert.equal(entryState(final, q({ choice: 'seen' })), 'ok')
	assert.equal(entryState(test5, q({ choice: 'seen' })), 'shown')
	assert.equal(entryState(final, q({ choice: 'change' })), 'to-change')
	assert.equal(entryState(test5, q({ choice: 'question', done: true })), 'redone')
	assert.equal(entryState(final, said({ '3-final': 'tried' })), 'shown', 'never the validation page answer')
})

test('phases --json on the shared example : the state of each entry', () => {
	const dir = example('json')
	const { status, stdout } = run(['phases', dir, '--json'])
	assert.equal(status, 0)
	assert.deepEqual(
		JSON.parse(stdout).entries.map((e) => [e.phase, e.row, e.state]),
		[
			['predesign', null, 'shown'],
			['mockups', null, 'shown'],
			['flow', null, 'skipped'],
			['final', '3', 'shown'],
			['test', '3', 'shown'],
		],
	)
})

test('phases lists one line per entry, and a phase the file never declared', () => {
	const dir = example('list')
	const file = path.join(dir, 'phases.json')
	const data = JSON.parse(fs.readFileSync(file, 'utf8'))
	data.entries = data.entries.filter((e) => e.phase !== 'test')
	fs.writeFileSync(file, JSON.stringify(data))
	const { status, lines } = run(['phases', dir])
	assert.equal(status, 0)
	assert.deepEqual(lines, [
		'predesign  plan  shown  rules, scope',
		'mockups    plan  shown  piece-12 — holds 3',
		'flow       plan  skipped  une seule étape pour Kev',
		'final      3     shown  3-final',
		'test       plan  to-prepare  non déclarée',
	])
})

test('phases --for : start waits on go, a row on its mockups, the close on every test', () => {
	const dir = example('for')
	const answers = path.join(dir, 'design', 'validation', 'answers.json')
	const start = run(['phases', dir, '--for', 'start'])
	assert.equal(start.status, 1)
	assert.deepEqual(start.lines, ['no answer saved yet', 'go : not ticked'])
	put(answers, { choices: { go: 'go', 'piece-12': 'change' }, notes: { 'piece-12': 'Le bandeau\ntrop haut' } })
	assert.equal(run(['phases', dir, '--for', 'start']).status, 0, 'a mockup on « à changer » no longer holds go')
	const row = run(['phases', dir, '--for', 'row:3'])
	assert.equal(row.status, 1)
	assert.deepEqual(row.lines, ['piece-12 : à changer — « Le bandeau trop haut »'])
	assert.equal(run(['phases', dir, '--for', 'row:4']).status, 0, 'a row nothing names starts')
	put(answers, { choices: { go: 'go' } })
	assert.equal(run(['phases', dir, '--for', 'row:3']).status, 0, 'an unanswered mockup is covered by go')
	const close = run(['phases', dir, '--for', 'close'])
	assert.equal(close.status, 1)
	assert.deepEqual(close.lines, ['3-final : sans réponse'])
	put(path.join(dir, 'questions', 'answers', '3-final.json'), { v: 1, id: '3-final', choice: 'tried' })
	assert.equal(run(['phases', dir, '--for', 'close']).status, 0)
})

test('phases on a plan with no phases.json : start reads the validation page, the others pass', () => {
	const dir = path.join(TMP, 'bare', 'plans', 'demo')
	fs.mkdirSync(path.join(dir, 'design'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'DESIGN.md'), CLEAN)
	const close = run(['phases', dir, '--for', 'close'])
	assert.equal(close.status, 0)
	assert.deepEqual(close.lines, ['ce plan n’a pas déclaré ses phases'])
	assert.equal(run(['phases', dir]).status, 0)
	const start = run(['phases', dir, '--for', 'start'])
	assert.equal(start.status, 1)
	assert.deepEqual(start.lines, run(['approved', dir]).lines)
	assert.deepEqual(start.lines, ['no answer saved yet', 'go : not ticked'])
})

test('a broken phases.json is a bad call naming the file and why', () => {
	const dir = example('broken')
	const file = path.join(dir, 'phases.json')
	fs.writeFileSync(file, '{ "v": 1, "entries": [')
	let out = run(['phases', dir])
	assert.equal(out.status, 2)
	assert.match(out.stderr, new RegExp(`${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} : not JSON`))
	fs.writeFileSync(file, JSON.stringify({ v: 1, entries: [{ phase: 'later', row: null }] }))
	out = run(['phases', dir])
	assert.equal(out.status, 2)
	assert.match(out.stderr, /entries\[0\]\.phase « later » is not one of predesign, mockups, flow, final, test/)
	fs.writeFileSync(
		file,
		JSON.stringify({
			v: 1,
			entries: [
				{ phase: 'flow', row: null },
				{ phase: 'flow', row: null },
			],
		}),
	)
	assert.match(run(['phases', dir]).stderr, /entries\[1\] : a second entry for flow, plan/)
	assert.equal(run(['phases', dir, '--for', 'tomorrow']).status, 2)
})

test('attach adds a document, keeps one per src, refuses a path that does not exist', () => {
	const dir = example('attach')
	const root = path.join(TMP, 'attach')
	fs.mkdirSync(path.join(dir, 'design', 'mockups'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'mockups', 'list.html'), '<p>list</p>')
	const src = 'plans/demo/design/mockups/list.html'
	const args = ['attach', dir, '--phase', 'mockups', '--kind', 'mockup', '--src', src, '--label', 'La liste']
	const first = run(args)
	assert.equal(first.status, 0, first.stderr)
	assert.deepEqual(JSON.parse(first.stdout).documents.at(-1), { kind: 'mockup', src, label: 'La liste' })
	run([...args.slice(0, -1), 'La liste, 1280'])
	const file = JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8'))
	const docs = file.entries.find((e) => e.phase === 'mockups').documents
	assert.deepEqual(
		docs.map((d) => d.label),
		["L'accueil", 'La liste, 1280'],
	)
	// From the plan folder, a path of the plan folder is the same document.
	run(
		['attach', '.', '--phase', 'mockups', '--kind', 'mockup', '--src', 'design/mockups/list.html', '--label', 'x'],
		dir,
	)
	assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8')).entries[1].documents.length, 2)
	const row = run([
		'attach',
		dir,
		'--phase',
		'final',
		'--row',
		'4',
		'--kind',
		'target',
		'--src',
		'http://localhost:5173/',
		'--label',
		'L’app',
	])
	assert.equal(row.status, 0, row.stderr)
	assert.deepEqual(JSON.parse(row.stdout).row, '4')
	const missing = run([
		'attach',
		dir,
		'--phase',
		'mockups',
		'--kind',
		'mockup',
		'--src',
		'plans/demo/nope.html',
		'--label',
		'x',
	])
	assert.equal(missing.status, 1)
	assert.match(missing.stderr, /plans\/demo\/nope\.html does not exist under /)
	assert.ok(fs.existsSync(path.join(root, 'plans', 'demo', 'phases.json')))
	assert.equal(run(['attach', dir, '--phase', 'mockups', '--kind', 'poster', '--src', src, '--label', 'x']).status, 2)
})

test('attach --holds and --step : rows merged without a duplicate, an entry-only call needs no --src', () => {
	const dir = example('holds')
	const merged = run(['attach', dir, '--phase', 'mockups', '--holds', '3,4'])
	assert.equal(merged.status, 0, merged.stderr)
	assert.deepEqual(JSON.parse(merged.stdout).holds, ['3', '4'])
	run(['attach', dir, '--phase', 'mockups', '--holds', '4,5'])
	/** The phases file, read again */
	const file = () => JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8'))
	/** Its mockups entry */
	const mockups = () => file().entries.find((e) => e.phase === 'mockups')
	assert.deepEqual(mockups().holds, ['3', '4', '5'])
	assert.equal(mockups().documents.length, 1, 'no document added')
	assert.equal(run(['attach', dir, '--phase', 'mockups', '--step', 'mockups']).status, 0)
	assert.equal(mockups().step, 'mockups')
	const row4 = run(['phases', dir, '--for', 'row:4'])
	assert.equal(row4.status, 1, 'the mockups card holds row 4')
	assert.match(row4.stdout, /piece-12/)
	for (const bad of [
		['--phase', 'final', '--row', '3', '--holds', '4'],
		['--phase', 'test', '--row', '3', '--holds', '4'],
		['--phase', 'mockups', '--holds', '3,,4'],
		['--phase', 'mockups', '--step', 'No Slug'],
		['--phase', 'mockups'],
	])
		assert.equal(run(['attach', dir, ...bad]).status, 2, bad.join(' '))
	assert.match(run(['attach', dir, '--phase', 'final', '--row', '3', '--holds', '4']).stderr, /holds no row/)
})

test('attach --step names a step of the plan when the file lists its own', () => {
	const dir = withSteps('step')
	const ok = run(['attach', dir, '--phase', 'mockups', '--step', 'ask'])
	assert.equal(ok.status, 0, ok.stderr)
	const refused = run(['attach', dir, '--phase', 'mockups', '--step', 'nowhere'])
	assert.equal(refused.status, 2)
	assert.match(refused.stderr, /--step nowhere : this plan's steps are /)
})

test('page twice keeps an attached document and an entry of row 3 : merge, never clobber', () => {
	const dir = example('merge')
	fs.mkdirSync(path.join(dir, 'design', 'mockups'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'DESIGN.md'), CLEAN)
	fs.writeFileSync(path.join(dir, 'design', 'mockups', 'add.html'), '<p>add</p>')
	fs.mkdirSync(path.join(dir, 'design', 'wireframes'))
	fs.writeFileSync(path.join(dir, 'design', 'wireframes', 'add-phone.svg'), '<svg/>')
	assert.equal(run(['page', dir, '--pages', PAGES]).status, 0)
	const src = 'plans/demo/design/mockups/add.html'
	assert.equal(
		run(['attach', dir, '--phase', 'mockups', '--kind', 'mockup', '--src', src, '--label', 'Ajout']).status,
		0,
	)
	assert.equal(run(['page', dir, '--pages', PAGES]).status, 0)
	const { entries } = JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8'))
	/** The entry (phase, row) */
	const of = (phase, row = null) => entries.find((e) => e.phase === phase && e.row === row)
	assert.deepEqual(
		of('predesign').cards.map((c) => c.id),
		['pick', 'rules', 'solution', 'piece-7', 'stack', 'scope'],
		'the attached stack document brings its card',
	)
	assert.deepEqual(of('mockups').cards, [card('piece-10')])
	assert.ok(of('mockups').documents.some((d) => d.src === src && d.label === 'Ajout'))
	assert.deepEqual(
		of('mockups').documents.map((d) => d.label),
		["L'accueil", 'phone', 'Ajout'],
		'the files the card links that exist, the attached one kept',
	)
	assert.deepEqual(of('mockups').holds, ['3'])
	assert.equal(of('flow').skip, 'aucun échange à montrer')
	assert.equal(of('final', '3').by, 'session 3')
	assert.equal(of('test', '3').target, 'home')
	assert.equal(entries.length, 5)
})

/**
 * A plan folder TMP/<name>/plans/demo, its phases.json the example with a kind and its steps
 * @param {string} name
 * @returns {string}
 */
function withSteps(name) {
	const dir = path.join(TMP, name, 'plans', 'demo')
	fs.mkdirSync(dir, { recursive: true })
	fs.copyFileSync(STEPS, path.join(dir, 'phases.json'))
	return dir
}

/**
 * The text of a phases.json from its `"kind"` key up to its `"entries"` key : the kind, the
 * batch and the steps, as written
 * @param {string} dir
 * @returns {string}
 */
function stepsText(dir) {
	const text = fs.readFileSync(path.join(dir, 'phases.json'), 'utf8')
	return text.slice(text.indexOf('\t"kind"'), text.indexOf('\t"entries"'))
}

test('a phases.json with a kind, steps and a batch is read ; a bad kind or a step id twice is refused', () => {
	const data = JSON.parse(fs.readFileSync(STEPS, 'utf8'))
	assert.equal(problemOf(data), '')
	assert.equal(problemOf({ ...data, v: 2 }), '', 'a v: 2 file is the same shape')
	assert.match(problemOf({ ...data, kind: 'poster' }), /^kind « poster » is not one of feature, fix, app, release/)
	const twice = { ...data, steps: [...data.steps, data.steps[0]] }
	assert.equal(problemOf(twice), 'steps[8] : a second step « bilan »')
	assert.equal(
		problemOf({ ...data, steps: [{ id: 'Bad Id', label: 'x' }] }),
		'steps[0] : each is { id: <slug>, label }',
	)
	assert.equal(problemOf({ ...data, includes: [{ plan: 1 }] }), 'includes[0] : each is { plan } or { row }')
})

test('attach and page keep the kind, the batch, the steps and every field they do not know', () => {
	const dir = withSteps('keep')
	const before = stepsText(dir)
	assert.ok(before.includes('"notes-en"'), 'the fixture carries an added step')
	fs.mkdirSync(path.join(dir, 'design', 'mockups'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'DESIGN.md'), CLEAN)
	fs.writeFileSync(path.join(dir, 'design', 'mockups', 'add.html'), '<p>add</p>')
	const src = 'plans/demo/design/mockups/add.html'
	const out = run(['attach', dir, '--phase', 'mockups', '--kind', 'mockup', '--src', src, '--label', 'Ajout'])
	assert.equal(out.status, 0, out.stderr)
	assert.equal(stepsText(dir), before, 'attach')
	assert.equal(run(['page', dir, '--pages', PAGES]).status, 0)
	assert.equal(stepsText(dir), before, 'page')
	const data = JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8'))
	assert.equal(data.notes, 'a top-level field plan-design does not know')
	const test5 = data.entries.find((e) => e.phase === 'test')
	assert.deepEqual([test5.step, test5.seenBy], ['test', 'a field plan-design does not know'])
})

test('phases prints the kind on its first line when the file names one', () => {
	const { status, lines } = run(['phases', withSteps('kind')])
	assert.equal(status, 0)
	assert.equal(lines[0], 'kind       release')
	assert.equal(lines[1], 'predesign  plan  shown  rules, scope')
})
