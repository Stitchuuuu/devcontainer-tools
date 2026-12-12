// The pick rule on whole requests. Each test reads the why as well as the
// in / out : a pick that drops a piece with « not needed » has the right kind
// and tells Kev nothing.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pick, parseTypes, readFacts, renderTable, missingFacts, citesFact, factsTemplate, FACTS } from '../pick.mjs'

const FEATURE = JSON.parse(fs.readFileSync(new URL('./fixtures/facts-feature.json', import.meta.url), 'utf8'))

/**
 * The numbers of the pieces picked in
 * @param {import('../pick.mjs').Pick} result
 * @returns {number[]}
 */
function ins(result) {
	return result.pieces.filter((p) => p.pick === 'in').map((p) => p.id)
}

/**
 * One piece of a pick
 * @param {import('../pick.mjs').Pick} result
 * @param {number} id
 * @returns {import('../pick.mjs').Picked}
 */
function piece(result, id) {
	return result.pieces[id - 1]
}

test('a bugfix is pieces 1, 2, 17, 19, 20, 21, and its short forms are written in « Cause and fix »', () => {
	const result = pick(['bugfix'], readFacts({ 'number-decides': 'no', 'kev-only': 'no' }))
	assert.equal(result.pieces.length, 26)
	assert.deepEqual(ins(result), [1, 2, 17, 19, 20, 21])
	assert.equal(piece(result, 3).why, 'a bugfix : 1 line, written inside « Cause and fix »')
	assert.equal(piece(result, 16).why, 'a bugfix : the one test, written inside « Cause and fix »')
	assert.equal(piece(result, 24).why, "no step needs Kev's hands or eyes")
	assert.deepEqual(result.notes, [])
})

test('a bugfix alone refuses a piece it does not carry, and says to add a type', () => {
	const result = pick(
		['bugfix'],
		readFacts({
			'number-decides': 'no',
			'kev-only': 'no',
			'stored-data': { answer: 'yes', why: 'the fix renames a stored field' },
		}),
	)
	assert.deepEqual(ins(result), [1, 2, 17, 19, 20, 21])
	assert.equal(
		piece(result, 7).why,
		'a bugfix alone stays on one screen : « the fix renames a stored field » calls for a second type',
	)
	assert.equal(result.notes.length, 1)
	assert.match(result.notes[0], /stored-data.*piece 7 Data model.*--type bugfix,<type>/)
})

test('a bugfix whose number decides takes the graph in : the guard leaves its own `if` cells to the facts', () => {
	const result = pick(
		['bugfix'],
		readFacts({
			'number-decides': { answer: 'yes', why: 'the fix is chosen on the measured parse time' },
			'kev-only': 'no',
		}),
	)
	assert.deepEqual(ins(result), [1, 2, 13, 17, 19, 20, 21])
	assert.equal(piece(result, 13).why, 'the fix is chosen on the measured parse time')
})

test('feature + the stored-data fact : the data model is in, with the fact as its why', () => {
	const result = pick(['feature'], readFacts(FEATURE))
	assert.equal(piece(result, 7).pick, 'in')
	assert.equal(piece(result, 7).why, 'adds the `Loan.photo` field to the stored document')
	assert.deepEqual(ins(result), [1, 3, 5, 7, 9, 10, 16, 17, 18, 19, 20, 21, 24, 26])
})

test('a fact answered no turns an `if` out, and the why is that fact', () => {
	const result = pick(['feature'], readFacts(FEATURE))
	assert.equal(piece(result, 8).cell, 'if')
	assert.equal(piece(result, 8).pick, 'out')
	assert.equal(piece(result, 8).why, 'one part, no async work, no object with states')
	// The why written in the facts file wins over the catalogue's sentence.
	assert.equal(piece(result, 12).why, 'the look does not change, the field reuses the existing input')
	// Two facts on one piece, both no : both are cited.
	assert.equal(piece(result, 22).why, 'no existing data must be converted ; every step can be undone')
})

test('a fact overrides the default in both directions', () => {
	const result = pick(['feature'], readFacts(FEATURE))
	// `in` by default, taken out by a no.
	assert.equal(piece(result, 4).cell, 'in')
	assert.equal(piece(result, 4).pick, 'out')
	assert.equal(piece(result, 4).why, 'only one viable way')
	// `—` by default, brought in by a yes.
	const docs = pick(
		['docs'],
		readFacts({
			'stored-data': { answer: 'yes', why: 'the page documents a new export format' },
			'data-converted': 'no',
		}),
	)
	assert.equal(piece(docs, 7).cell, '—')
	assert.equal(piece(docs, 7).pick, 'in')
	assert.equal(piece(docs, 7).why, 'the page documents a new export format')
})

test('feature + migration is the union : the migration brings in what the feature left to a fact', () => {
	const facts = readFacts({
		screen: 'no',
		'part-moved': 'no',
		interface: 'no',
		'number-decides': 'no',
		'new-dependency': 'no',
		'new-folder': 'no',
		'kev-only': 'no',
		'personal-data': 'no',
	})
	assert.deepEqual(missingFacts(['feature', 'migration'], facts), [])
	const union = pick(['feature', 'migration'], facts)
	assert.deepEqual(union.types, ['feature', 'migration'])
	assert.deepEqual(ins(union), [1, 3, 4, 5, 7, 8, 16, 17, 18, 19, 20, 21, 22, 23, 26])
	for (const id of [7, 8, 22, 23])
		assert.equal(piece(union, id).why, 'in the default set of type migration', `piece ${id}`)
	// The feature alone cannot decide those four without their facts.
	assert.deepEqual(
		missingFacts(['feature'], facts).map((f) => f.id),
		['stored-data', 'exchange', 'irreversible', 'multi-session'],
	)
	assert.throws(() => pick(['feature'], facts), /fact needed[\s\S]*stored-data/)
})

test('bugfix + feature : the feature lifts the guard and the short forms become whole pieces', () => {
	const result = pick(['bugfix', 'feature'], readFacts(FEATURE))
	assert.deepEqual(ins(result), [1, 2, 3, 5, 7, 9, 10, 16, 17, 18, 19, 20, 21, 24, 26])
	assert.equal(piece(result, 3).form, undefined)
})

test('research keeps its short form : the solution is the question', () => {
	const result = pick(['research'], readFacts({ 'number-decides': 'no', 'multi-session': 'no' }))
	assert.deepEqual(ins(result), [1, 3, 5, 18, 19, 20, 21])
	assert.equal(piece(result, 5).form, 'the question')
	assert.equal(piece(result, 5).why, 'short form for type research : the question')
	assert.equal(piece(result, 17).why, 'a study : no shipped code for a rule to check')
})

test('an app with no screen drops the wireframes, the mockups and the style question on that fact', () => {
	const facts = readFacts({
		screen: { answer: 'no', why: 'a command-line program, no screen' },
		'number-decides': 'no',
		'kev-only': 'no',
		'personal-data': 'no',
	})
	const result = pick(['app'], facts)
	for (const id of [10, 11, 12]) {
		assert.equal(piece(result, id).pick, 'out', `piece ${id}`)
		assert.equal(piece(result, id).why, 'a command-line program, no screen', `piece ${id}`)
	}
	// With a screen the style question is back, on the app's default.
	const ui = pick(
		['app'],
		readFacts({ screen: 'yes', 'new-look': 'yes', 'number-decides': 'no', 'kev-only': 'no', 'personal-data': 'no' }),
	)
	assert.equal(piece(ui, 11).pick, 'in')
	assert.equal(piece(ui, 12).why, 'the look itself is new')
})

test('the validation page of a refactor follows the pictures', () => {
	const no = {
		'several-ways': 'no',
		'stored-data': 'no',
		exchange: 'no',
		interface: 'no',
		'number-decides': 'no',
		irreversible: 'no',
		'multi-session': 'no',
		'kev-only': 'no',
	}
	const text = pick(['refactor'], readFacts({ ...no, 'part-moved': 'no' }))
	assert.equal(piece(text, 26).pick, 'out')
	assert.equal(piece(text, 26).why, 'no visual piece is in : a text-only plan')
	const drawn = pick(['refactor'], readFacts(no))
	assert.equal(piece(drawn, 26).pick, 'in')
	assert.equal(piece(drawn, 26).why, 'a picture to validate : Architecture diagram')
})

test('no out line reads « not needed » : every why cites a fact, for every type', () => {
	const yes = {}
	const no = {}
	for (const fact of FACTS) {
		yes[fact.id] = 'yes'
		no[fact.id] = 'no'
	}
	const types = ['bugfix', 'feature', 'app', 'refactor', 'migration', 'research', 'ops', 'docs']
	let outs = 0
	for (const type of types) {
		for (const answers of [yes, no]) {
			for (const p of pick([type], readFacts(answers)).pieces) {
				assert.ok(p.why.length > 0, `${type}, piece ${p.id}`)
				if (p.pick !== 'out') continue
				outs++
				assert.doesNotMatch(p.why, /not needed/i, `${type}, piece ${p.id}`)
				assert.ok(citesFact(p.why), `${type}, piece ${p.id} : « ${p.why} »`)
			}
		}
	}
	assert.ok(outs > 150)
	// The type's own default, when the fact is silent, is still a sentence about the request.
	assert.equal(
		pick(['docs'], {}).pieces[6].why,
		'type docs, by default : no stored data or object is added or changes shape',
	)
})

test('a second fact is only asked when the first is yes, and a no on the first answers it', () => {
	const base = { ...FEATURE }
	delete base['data-converted']
	assert.deepEqual(
		missingFacts(['feature'], readFacts(base)).map((f) => f.id),
		['data-converted'],
	)
	base['stored-data'] = 'no'
	assert.deepEqual(missingFacts(['feature'], readFacts(base)), [])
	assert.equal(
		piece(pick(['feature'], readFacts(base)), 22).why,
		'no stored data or object is added or changes shape ; every step can be undone',
	)
})

test('a facts file is refused on an unknown fact, a bad answer, or a why that cites nothing', () => {
	assert.throws(() => readFacts({ 'stored-datas': 'yes' }), /unknown fact « stored-datas »/)
	assert.throws(() => readFacts({ screen: 'maybe' }), /fact « screen » : answer must be yes or no/)
	assert.throws(() => readFacts({ screen: { answer: 'no', why: 'not needed' } }), /must cite a fact/)
	assert.deepEqual(readFacts({ screen: true, exchange: { answer: null, why: '' } }), {
		screen: { answer: true, why: '' },
	})
})

test('the types are validated and deduplicated', () => {
	assert.deepEqual(parseTypes('feature, migration,feature'), ['feature', 'migration'])
	assert.throws(() => parseTypes('feature,epic'), /unknown type « epic »/)
	assert.throws(() => parseTypes(''), /unknown type/)
})

test('the table holds one line per piece, the types in its heading, and a pipe in a why escaped', () => {
	const table = renderTable(
		pick(
			['feature', 'migration'],
			readFacts({ ...FEATURE, exchange: { answer: 'yes', why: 'the store answers a|b later' } }),
		),
	)
	const lines = table.trim().split('\n')
	assert.equal(lines[0], '## Pieces of this plan  (type : feature + migration)')
	assert.equal(lines.length, 4 + 26)
	assert.equal(lines[4], '| 1 Brief | in | always |')
	assert.equal(lines[11], '| 8 Sequence or state diagram | in | the store answers a\\|b later |')
})

test('the facts template lists the 15 facts unanswered, feeds back into readFacts, and marks what a type needs', () => {
	const template = factsTemplate(['bugfix'])
	assert.equal(Object.keys(template).length, 15)
	assert.deepEqual(
		Object.keys(template).filter((id) => template[id].needed),
		['number-decides', 'kev-only'],
	)
	assert.equal(template['new-look'].askedWhen, '« screen » is yes')
	assert.deepEqual(readFacts(template), {})
})
