// The catalogue against the proposal it was copied from : the counts, the
// shape of every piece, and cells read by id and value. A cell typed wrong
// here silently drops a piece from every plan of that type.

import test from 'node:test'
import assert from 'node:assert/strict'
import { PIECES, PHASES, TYPES, TRIGGERS, SHORT_FORMS, PROMOTED, VISUAL, cell } from '../catalogue.mjs'

test('26 pieces, numbered 1 to 26, each with a name, a what, a tool and a slug', () => {
	assert.equal(PIECES.length, 26)
	for (let i = 0; i < PIECES.length; i++) {
		const piece = PIECES[i]
		assert.equal(piece.id, i + 1)
		for (const key of ['name', 'what', 'tool', 'slug'])
			assert.ok(piece[key].length > 0, `piece ${piece.id} has no ${key}`)
	}
	const slugs = PIECES.map((p) => p.slug)
	assert.deepEqual(
		slugs.filter((slug, i) => slugs.indexOf(slug) !== i),
		[],
	)
})

test('every piece has a French name, all distinct', () => {
	const names = PIECES.map((p) => p.nameFr)
	for (const piece of PIECES)
		assert.ok(piece.nameFr && piece.nameFr.trim().length > 0, `piece ${piece.id} has no nameFr`)
	assert.deepEqual(
		names.filter((n, i) => names.indexOf(n) !== i),
		[],
	)
})

test('8 types', () => {
	assert.deepEqual(TYPES, ['bugfix', 'feature', 'app', 'refactor', 'migration', 'research', 'ops', 'docs'])
})

test('every cell of the default table is present and is a known value', () => {
	const known = ['in', '—', 'if', ...SHORT_FORMS]
	let cells = 0
	for (const piece of PIECES) {
		assert.equal(piece.cells.length, TYPES.length, `piece ${piece.id}`)
		for (const c of piece.cells) {
			assert.ok(known.includes(c), `piece ${piece.id} : « ${c} »`)
			cells++
		}
	}
	assert.equal(cells, 208)
})

test('cells, spot-checked against the table by id and value', () => {
	const expected = [
		[1, 'docs', 'in'],
		[2, 'bugfix', 'in'],
		[2, 'feature', '—'],
		[3, 'bugfix', '1 line'],
		[3, 'app', '—'],
		[4, 'refactor', 'if'],
		[5, 'bugfix', '2 lines'],
		[5, 'research', 'the question'],
		[5, 'docs', '—'],
		[7, 'migration', 'in'],
		[10, 'feature', 'if'],
		[11, 'app', 'in'],
		[13, 'docs', '—'],
		[15, 'docs', 'in'],
		[16, 'bugfix', 'the one test'],
		[17, 'research', '—'],
		[22, 'migration', 'in'],
		[22, 'app', '—'],
		[23, 'research', 'if'],
		[24, 'ops', 'in'],
		[25, 'app', 'if'],
		[26, 'refactor', 'if'],
		[26, 'bugfix', '—'],
	]
	for (const [id, type, value] of expected) assert.equal(cell(id, type), value, `piece ${id}, ${type}`)
})

test('how many pieces each type takes in by default', () => {
	const count = {}
	for (const type of TYPES) count[type] = PIECES.filter((p) => cell(p.id, type) === 'in').length
	assert.deepEqual(count, {
		bugfix: 6,
		feature: 11,
		app: 20,
		refactor: 11,
		migration: 15,
		research: 6,
		ops: 10,
		docs: 7,
	})
})

test('13 triggers, two of them with a second fact, every piece they name in the catalogue', () => {
	assert.equal(TRIGGERS.length, 13)
	assert.deepEqual(
		TRIGGERS.filter((t) => t.and).map((t) => [t.id, t.and.id]),
		[
			['stored-data', 'data-converted'],
			['screen', 'new-look'],
		],
	)
	const byId = {}
	for (const t of TRIGGERS) {
		byId[t.id] = t.pieces
		for (const id of [...t.pieces, ...(t.gates || []), ...(t.and ? t.and.pieces : [])]) assert.ok(id >= 1 && id <= 26)
		assert.ok(t.yes && t.no)
	}
	assert.deepEqual(byId, {
		'stored-data': [7],
		screen: [10],
		exchange: [8],
		'part-moved': [6],
		interface: [9],
		'several-ways': [4],
		'number-decides': [13],
		'new-dependency': [14],
		'new-folder': [15],
		irreversible: [22],
		'kev-only': [24],
		'personal-data': [25],
		'multi-session': [23],
	})
	assert.deepEqual(TRIGGERS[0].and.pieces, [22])
	assert.deepEqual(TRIGGERS[1].and.pieces, [12])
})

test('a piece left out by a type with no trigger to speak carries the fact to cite', () => {
	const triggered = TRIGGERS.flatMap((t) => [...t.pieces, ...(t.and ? t.and.pieces : [])])
	for (const piece of PIECES) {
		if (triggered.includes(piece.id) || !piece.cells.includes('—')) continue
		assert.ok(piece.out, `piece ${piece.id} ${piece.name}`)
	}
})

test('the promoted pieces are the five that outlive the plan, the visual ones the eight with a picture', () => {
	assert.deepEqual(Object.keys(PROMOTED).map(Number), [6, 7, 8, 14, 15])
	assert.deepEqual(VISUAL, [4, 6, 7, 8, 10, 11, 12, 13])
})

test('every piece sits in one of the five phases : 10, 11, 12 the mockups, 8 the flow, the rest pre-design', () => {
	assert.deepEqual(
		PHASES.map((p) => [p.id, p.nameFr]),
		[
			['predesign', 'Pré-conception'],
			['mockups', 'Maquettes'],
			['flow', 'Parcours'],
			['final', 'Affichage final'],
			['test', 'Vrai test'],
		],
	)
	for (const piece of PIECES)
		assert.ok(
			PHASES.slice(0, 3).some((p) => p.id === piece.phase),
			`piece ${piece.id} has no phase of the plan`,
		)
	/** The pieces of one phase */
	const of = (phase) => PIECES.filter((p) => p.phase === phase).map((p) => p.id)
	assert.deepEqual(of('mockups'), [10, 11, 12])
	assert.deepEqual(of('flow'), [8])
	assert.equal(PIECES[0].phase, 'predesign')
	assert.equal(of('predesign').length, 22)
})
