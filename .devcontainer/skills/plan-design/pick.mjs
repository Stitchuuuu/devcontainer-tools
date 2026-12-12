// The pick rule : from the request's types and its answered facts, every
// catalogue piece gets `in` or `out` and a why. The type gives the default, a
// fact overrides it in both directions, and an `out` always cites a fact. Only
// an `if` waits for its fact : an `in` or a `—` stands on the type when the
// fact is silent.
//
// A bugfix alone is under the scale guard : its short forms are written inside
// « Cause and fix », and a yes on a piece it does not carry raises a note
// instead of adding the piece.

import { PIECES, TYPES, TRIGGERS, SHORT_FORMS, VISUAL, BUGFIX_HOME, cell } from './catalogue.mjs'

/**
 * @typedef {object} Fact
 * @property {string}   id
 * @property {number[]} pieces  Pieces a yes brings in and a no takes out
 * @property {number[]} gates   Pieces a no takes out, a yes leaves alone
 * @property {string}   yes     Sentence cited on a yes
 * @property {string}   no      Sentence cited on a no
 * @property {string}   [parent]  The fact that must be yes for this one to be asked
 */

/**
 * @typedef {object} Answer
 * @property {string}  id
 * @property {boolean} answer
 * @property {string}  why
 */

/**
 * @typedef {object} Picked
 * @property {number} id
 * @property {string} name
 * @property {'in'|'out'} pick
 * @property {string} why
 * @property {string} cell    The default the types gave
 * @property {string} [form]  The short form, when the piece is written reduced
 */

/**
 * @typedef {object} Pick
 * @property {string[]} types
 * @property {Picked[]} pieces
 * @property {string[]} notes  What the pick refused to decide alone
 */

// A why made of one of these says nothing about the request.
const EMPTY_WHY = /not needed|no need|unnecessary|not necessary|not required|not applicable|not relevant|\bn\/a\b/i
// From the weakest cell to the strongest : the union of two types keeps the strongest.
const RANK = { '—': 0, if: 1, short: 2, in: 3 }

/**
 * The 13 triggers and their second facts, flat.
 * @type {Fact[]}
 */
export const FACTS = []
for (const t of TRIGGERS) {
	const and = t.and
	FACTS.push({ id: t.id, pieces: t.pieces, gates: t.gates || [], yes: t.yes, no: t.no })
	if (and) FACTS.push({ id: and.id, pieces: and.pieces, gates: [], yes: and.yes, no: and.no, parent: t.id })
}

/**
 * Whether a why says something about the request
 * @param {string} why
 * @returns {boolean}
 */
export function citesFact(why) {
	const text = why.trim()
	return text.split(/\s+/).length >= 3 && !EMPTY_WHY.test(text)
}

/**
 * Split and validate a --type value
 * @param {string} value  'feature' or 'feature,migration'
 * @returns {string[]}
 */
export function parseTypes(value) {
	const types = []
	for (const raw of String(value || '').split(',')) {
		const type = raw.trim()
		if (!TYPES.includes(type)) throw new Error(`unknown type « ${type} » — one of : ${TYPES.join(', ')}`)
		if (!types.includes(type)) types.push(type)
	}
	return types
}

/**
 * Validate a facts file : { id: 'yes' | 'no' | true | false | { answer, why } }
 * @param {object} raw
 * @returns {Object<string, {answer: boolean, why: string}>}
 */
export function readFacts(raw) {
	const facts = {}
	for (const id in raw) {
		const fact = FACTS.find((f) => f.id === id)
		if (!fact) throw new Error(`unknown fact « ${id} » — \`plan-design.mjs facts\` lists them`)
		const value = raw[id]
		// An unanswered entry of the template stays unanswered.
		if (value === null || (typeof value === 'object' && value.answer === null)) continue
		const given = typeof value === 'object' ? value.answer : value
		const why = typeof value === 'object' && value.why ? String(value.why).trim() : ''
		let answer
		if (given === true || given === 'yes') answer = true
		else if (given === false || given === 'no') answer = false
		else throw new Error(`fact « ${id} » : answer must be yes or no, got ${JSON.stringify(given)}`)
		if (why && !citesFact(why))
			throw new Error(`fact « ${id} » : the why must cite a fact about the request, got « ${why} »`)
		facts[id] = { answer, why }
	}
	return facts
}

/**
 * The answer to one fact, a no on its parent standing for it
 * @param {Fact} fact
 * @param {Object<string, {answer: boolean, why: string}>} facts
 * @returns {Answer|undefined}
 */
function answerOf(fact, facts) {
	const parent = fact.parent
	if (parent) {
		const above = answerOf(
			FACTS.find((f) => f.id === parent),
			facts,
		)
		if (above && !above.answer) return above
	}
	const given = facts[fact.id]
	if (!given) return undefined
	const answer = given.answer
	return { id: fact.id, answer, why: given.why || (answer ? fact.yes : fact.no) }
}

/**
 * The strongest default the types give a piece, and the type that gives it
 * @param {number} id
 * @param {string[]} types
 * @returns {{cell: string, type: string}}
 */
function unionCell(id, types) {
	let best
	for (const type of types) {
		const c = cell(id, type)
		const rank = RANK[c] ?? RANK.short
		if (!best || rank > best.rank) best = { cell: c, type, rank }
	}
	return best
}

/**
 * The facts the pick cannot decide without, still unanswered : those an `if`
 * cell waits for. An `in` or a `—` stands on its type when its fact is silent.
 * @param {string[]} types
 * @param {Object<string, {answer: boolean, why: string}>} facts
 * @returns {Fact[]}
 */
export function missingFacts(types, facts) {
	/** True when an `if` cell of these types waits for this fact */
	const waits = (fact) => fact.pieces.some((id) => unionCell(id, types).cell === 'if')
	const missing = []
	for (const fact of FACTS) {
		if (facts[fact.id]) continue
		const parent = fact.parent
		if (parent) {
			if (facts[parent] && facts[parent].answer && waits(fact)) missing.push(fact)
			continue
		}
		// A first fact is also needed when its second one decides an `if`.
		const second = FACTS.find((f) => f.parent === fact.id)
		if (waits(fact) || (second && waits(second))) missing.push(fact)
	}
	return missing
}

/**
 * Decide one piece ; undefined when it waits for the other pieces
 * @param {object} piece  A catalogue piece
 * @param {string[]} types
 * @param {Object<string, {answer: boolean, why: string}>} facts
 * @param {string[]} notes  Receives what the scale guard refused
 * @returns {Picked|undefined}
 */
function resolve(piece, types, facts, notes) {
	const { id, name } = piece
	const { cell: c, type } = unionCell(id, types)
	const short = SHORT_FORMS.includes(c)
	const guard = types.length === 1 && type === 'bugfix'
	const about = []
	let asked = 0
	let gate
	for (const fact of FACTS) {
		const on = fact.pieces.includes(id)
		if (on) asked++
		const a = on || fact.gates.includes(id) ? answerOf(fact, facts) : undefined
		if (!a) continue
		if (on) about.push(a)
		else if (!a.answer) gate = a
	}
	const yes = about.find((a) => a.answer)
	// Two facts answered by the same parent cite it once.
	const whys = []
	for (const a of about) if (!a.answer && !whys.includes(a.why)) whys.push(a.why)
	const noWhy = whys.join(' ; ')
	/** This piece, out, with its why */
	const out = (why) => ({ id, name, pick: 'out', why, cell: c })
	/** This piece, in, with its why and its short form if any */
	const into = (why) =>
		short ? { id, name, pick: 'in', why, cell: c, form: c } : { id, name, pick: 'in', why, cell: c }

	// The scale guard : a bugfix alone stays on its six pieces.
	if (guard && short) return out(`a bugfix : ${c}, written inside « ${PIECES[BUGFIX_HOME - 1].name} »`)
	if (guard && c === '—' && yes) {
		notes.push(
			`fact « ${yes.id} » is yes, and a bugfix alone does not carry piece ${id} ${name} : add a second type (--type bugfix,<type>) if the plan needs it`,
		)
		return out(`a bugfix alone stays on one screen : « ${yes.why} » calls for a second type`)
	}
	if (gate) return out(gate.why)
	if (yes) return into(yes.why)
	if (asked > 0 && about.length === asked) return out(noWhy)
	if (c === 'if') {
		if (asked === 0) return undefined
		throw new Error(`piece ${id} ${name} waits for a fact that is not answered`)
	}
	if (c === '—' && noWhy) return out(noWhy)
	if (c === '—' && asked > 0)
		return out(`type ${types.join(' + ')}, by default : ${FACTS.find((f) => f.pieces.includes(id)).no}`)
	if (c === '—') return out((piece.outFor && piece.outFor[type]) || piece.out)
	if (short) return into(`short form for type ${type} : ${c}`)
	return into(piece.cells.every((x) => x === 'in') ? 'always' : `in the default set of type ${type}`)
}

/**
 * The pick : every catalogue piece, in or out, with its why
 * @param {string[]} types  From parseTypes
 * @param {Object<string, {answer: boolean, why: string}>} facts  From readFacts
 * @returns {Pick}
 */
export function pick(types, facts) {
	const missing = missingFacts(types, facts)
	if (missing.length) {
		throw new Error(
			'fact needed, answer yes or no in the facts file :\n' + missing.map((f) => `  ${f.id} — ${f.yes} ?`).join('\n'),
		)
	}
	const notes = []
	const pieces = PIECES.map((piece) => resolve(piece, types, facts, notes))
	// An `if` no fact answers is the validation page : it follows the pictures.
	const pictures = pieces.filter((p) => p && p.pick === 'in' && VISUAL.includes(p.id)).map((p) => p.name)
	for (let i = 0; i < pieces.length; i++) {
		if (pieces[i]) continue
		const { id, name } = PIECES[i]
		pieces[i] = pictures.length
			? { id, name, pick: 'in', why: `a picture to validate : ${pictures.join(', ')}`, cell: 'if' }
			: { id, name, pick: 'out', why: 'no visual piece is in : a text-only plan', cell: 'if' }
	}
	return { types, pieces, notes }
}

/**
 * The « Pieces of this plan » table, as markdown
 * @param {Pick} result
 * @returns {string}
 */
export function renderTable(result) {
	const lines = [
		`## Pieces of this plan  (type : ${result.types.join(' + ')})`,
		'',
		'| Piece | In / out | Why |',
		'|---|---|---|',
	]
	for (const p of result.pieces) lines.push(`| ${p.id} ${p.name} | ${p.pick} | ${p.why.replace(/\|/g, '\\|')} |`)
	return lines.join('\n') + '\n'
}

/**
 * The facts file to fill : every fact, unanswered, with its question
 * @param {string[]} [types]  Marks the facts these types need
 * @returns {object}
 */
export function factsTemplate(types) {
	const needed = types ? missingFacts(types, {}).map((f) => f.id) : null
	const template = {}
	for (const fact of FACTS) {
		const parent = fact.parent
		const entry = { answer: null, why: '', question: `${fact.yes} ?`, pieces: fact.pieces }
		if (parent) entry.askedWhen = `« ${parent} » is yes`
		else if (needed) entry.needed = needed.includes(fact.id)
		template[fact.id] = entry
	}
	return template
}
