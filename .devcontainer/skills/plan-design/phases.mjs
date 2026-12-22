// The record of a plan's phases, `<plan>/phases.json` : what each phase of the
// plan, or of one row, declared — its cards, its documents, or « sans objet ».
// Written by sessions (`page`, `attach`, or by hand), never by a page. A
// phase's state is computed here from the answers, read by card id ; no
// verdict is ever copied into the file.

import fs from 'node:fs'
import path from 'node:path'
import { PHASES } from './catalogue.mjs'

export const FILE = 'phases.json'
export const PHASE_IDS = PHASES.map((p) => p.id)
export const KINDS = ['plan', 'rules', 'design', 'stack', 'mockup', 'flow', 'capture', 'changes', 'target']

// The kinds of work a plan names in `kind` : vigIA's src/phases/steps.defaults.json holds
// each one's default steps (vigIA's tests check this list equals that file's). plan-design
// reads and keeps `kind`, `steps` and `includes` ; it never computes a step.
export const WORK_KINDS = ['feature', 'fix', 'app', 'release', 'research', 'refactor', 'restyle', 'rules']
const SLUG = /^[a-z0-9][a-z0-9-]*$/

// What each phase holds when the file says nothing : the start, the rows its
// `holds` names, the close of the orchestration, or nothing.
export const BLOCKS = { predesign: 'start', mockups: 'rows', flow: 'rows', final: 'none', test: 'close' }
const BLOCK_VALUES = ['start', 'rows', 'close', 'none']

// The states of an entry, as the page names them.
export const STATES = {
	skipped: 'sans objet',
	'to-prepare': 'à préparer',
	shown: 'montrée',
	'to-change': 'à changer',
	redone: 'refaite, à revalider',
	ok: 'ok',
}
// The answers that send a card back, and how a line names them.
const OPEN = { change: 'à changer', question: 'question', 'move-in': 'en rentrer une' }
// Several cards : the first of this list that one of them is in.
const RANK = ['to-change', 'redone', 'shown', 'ok']

/**
 * @typedef {object} Entry
 * @property {string} phase
 * @property {string|null} row
 * @property {{id: string, in: 'validation'|'questions'}[]} [cards]
 * @property {{kind: string, src: string, label: string}[]} [documents]
 * @property {string} [skip]
 * @property {string[]} [holds]
 * @property {string} [target]
 * @property {string} [addedAt]
 * @property {string} [by]
 */

/**
 * @typedef {object} Answers  Every answer a plan's cards can have, by card id
 * @property {{choices: Object<string, string|string[]>, notes: Object<string, string>}} validation
 * @property {Object<string, string>} done  The « Fait » of the validation page
 * @property {Object<string, {choice?: string, note?: string, done?: boolean}>} questions
 */

/**
 * A JSON file, or `fallback` when it is absent or unreadable : the pages' own
 * files are read as they are, a bad one is no answer
 * @param {string} file
 * @param {unknown} fallback
 * @returns {any}
 */
function readLoose(file, fallback) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'))
	} catch {
		return fallback
	}
}

/**
 * The repository a plan lives in : the nearest folder up with a `.git`, else
 * the folder above its `plans/`, else the plan folder itself
 * @param {string} planDir
 * @returns {string}
 */
export function rootOf(planDir) {
	const full = path.resolve(planDir)
	for (let dir = full; ; dir = path.dirname(dir)) {
		if (fs.existsSync(path.join(dir, '.git'))) return dir
		if (path.dirname(dir) === dir) break
	}
	const at = full.lastIndexOf(`${path.sep}plans${path.sep}`)
	return at < 0 ? full : full.slice(0, at) || path.sep
}

/**
 * Why the `steps` and `includes` of a phases.json are not lists of steps and of included
 * plans or rows, or '' when they are
 * @param {any} data
 * @returns {string}
 */
function stepsProblem(data) {
	const { steps, includes } = data
	if (steps !== undefined) {
		if (!Array.isArray(steps)) return 'steps is not a list'
		const ids = []
		for (let i = 0; i < steps.length; i++) {
			const { id, label } = steps[i] ?? {}
			const named = typeof label === 'string' || (typeof label?.fr === 'string' && typeof label?.en === 'string')
			if (typeof id !== 'string' || !SLUG.test(id) || !named) return `steps[${i}] : each is { id: <slug>, label }`
			if (ids.includes(id)) return `steps[${i}] : a second step « ${id} »`
			ids.push(id)
		}
	}
	if (includes !== undefined) {
		if (!Array.isArray(includes)) return 'includes is not a list'
		for (let i = 0; i < includes.length; i++) {
			const { plan, row } = includes[i] ?? {}
			if ((typeof plan === 'string') === (typeof row === 'string'))
				return `includes[${i}] : each is { plan } or { row }`
		}
	}
	return ''
}

/**
 * Why a phases.json value is not one, or '' when it is
 * @param {any} data
 * @returns {string}
 */
export function problemOf(data) {
	if (!data || typeof data !== 'object' || Array.isArray(data)) return 'not a JSON object'
	// A file written after the pre-phase proposal may say `v: 2` : the same shape.
	if (data.v !== 1 && data.v !== 2) return `v is ${JSON.stringify(data.v)}, not 1`
	if (data.kind !== undefined && !WORK_KINDS.includes(data.kind))
		return `kind « ${data.kind} » is not one of ${WORK_KINDS.join(', ')}`
	const stepProblem = stepsProblem(data)
	if (stepProblem) return stepProblem
	if (data.blocks !== undefined) {
		if (!data.blocks || typeof data.blocks !== 'object') return 'blocks is not an object'
		for (const phase in data.blocks) {
			if (!PHASE_IDS.includes(phase)) return `blocks.${phase} : not a phase`
			if (!BLOCK_VALUES.includes(data.blocks[phase])) return `blocks.${phase} is not one of ${BLOCK_VALUES.join(', ')}`
		}
	}
	if (!Array.isArray(data.entries)) return 'entries is not a list'
	const seen = []
	for (let i = 0; i < data.entries.length; i++) {
		const e = data.entries[i]
		const at = `entries[${i}]`
		if (!e || typeof e !== 'object') return `${at} is not an object`
		if (!PHASE_IDS.includes(e.phase)) return `${at}.phase « ${e.phase} » is not one of ${PHASE_IDS.join(', ')}`
		if (e.row !== null && typeof e.row !== 'string') return `${at}.row is neither a string nor null`
		const key = `${e.phase}, ${e.row ?? 'plan'}`
		if (seen.includes(key)) return `${at} : a second entry for ${key}`
		seen.push(key)
		const { cards, documents, holds } = e
		if (cards !== undefined) {
			if (!Array.isArray(cards)) return `${at}.cards is not a list`
			for (const c of cards)
				if (typeof c?.id !== 'string' || !['validation', 'questions'].includes(c.in))
					return `${at}.cards : each is { id, in: validation | questions }`
		}
		if (documents !== undefined) {
			if (!Array.isArray(documents)) return `${at}.documents is not a list`
			for (const d of documents) {
				if (!KINDS.includes(d?.kind)) return `${at}.documents : kind « ${d?.kind} » is not one of ${KINDS.join(', ')}`
				if (typeof d.src !== 'string' || !d.src || typeof d.label !== 'string')
					return `${at}.documents : each has a src and a label`
			}
		}
		for (const key of ['skip', 'target', 'addedAt', 'by'])
			if (e[key] !== undefined && typeof e[key] !== 'string') return `${at}.${key} is not a string`
		if (holds !== undefined && (!Array.isArray(holds) || holds.some((h) => typeof h !== 'string')))
			return `${at}.holds is not a list of row ids`
	}
	return ''
}

/**
 * A plan's phases.json, checked ; `data` is null when the plan has none
 * @param {string} planDir
 * @returns {{file: string, data: {v: 1, blocks?: Object<string, string>, entries: Entry[]}|null}}
 * @throws {Error}  `<file> : <why>` when it exists and is not one
 */
export function readPhases(planDir) {
	const file = path.resolve(planDir, FILE)
	if (!fs.existsSync(file)) return { file, data: null }
	let data
	try {
		data = JSON.parse(fs.readFileSync(file, 'utf8'))
	} catch (error) {
		throw new Error(`${file} : not JSON (${error.message})`)
	}
	const problem = problemOf(data)
	if (problem) throw new Error(`${file} : ${problem}`)
	return { file, data }
}

// The fields of an entry plan-design knows, in the file's order ; any other one is kept after them.
const ENTRY_KEYS = ['phase', 'row', 'cards', 'documents', 'skip', 'holds', 'step', 'target', 'addedAt', 'by']

/**
 * An entry with its fields in the file's order, the empty ones left out, the fields
 * plan-design does not know (vigIA's `step`…) kept after them as they were
 * @param {Entry} e
 * @returns {Entry}
 */
function tidy(e) {
	const out = { phase: e.phase, row: e.row ?? null }
	for (const key of ENTRY_KEYS.slice(2)) {
		const value = e[key]
		if (value === undefined || (Array.isArray(value) && !value.length && key !== 'cards')) continue
		if (key === 'cards' && (!value.length || e.skip)) continue
		out[key] = value
	}
	for (const key in e) if (!ENTRY_KEYS.includes(key) && e[key] !== undefined) out[key] = e[key]
	return out
}

/**
 * Write phases.json in one step (a temp file renamed), so a reader never sees half of it ;
 * every top-level field is kept where it was (`kind`, `steps`, `includes`, one it does not know)
 * @param {string} file
 * @param {{v: 1, entries: Entry[]}} data
 */
export function writePhases(file, data) {
	const temp = `${file}.${process.pid}.tmp`
	const out = { v: 1, ...data, entries: data.entries.map(tidy) }
	fs.writeFileSync(temp, `${JSON.stringify(out, null, '\t')}\n`)
	fs.renameSync(temp, file)
}

/**
 * Every answer of a plan : the validation page's (`design/validation/`), and the
 * questions page's by card id — the hub's `answers/<id>.json`, which wins, and
 * the older `answers.json`. A hub card's « Fait » is its `done` field.
 * @param {string} planDir
 * @returns {Answers}
 */
export function readAnswers(planDir) {
	const validation = path.resolve(planDir, 'design', 'validation')
	const saved = readLoose(path.join(validation, 'answers.json'), {})
	const questions = {}
	const dir = path.resolve(planDir, 'questions')
	const older = readLoose(path.join(dir, 'answers.json'), {})
	const { choices = {}, notes = {} } = older && typeof older === 'object' ? older : {}
	for (const id in choices) questions[id] = { choice: choices[id], note: notes[id] }
	const hub = path.join(dir, 'answers')
	for (const name of fs.existsSync(hub) ? fs.readdirSync(hub) : []) {
		if (!name.endsWith('.json')) continue
		const id = name.slice(0, -5)
		const one = readLoose(path.join(hub, name), null)
		if (!one) continue
		const card = readLoose(path.join(dir, 'cards', name), {})
		questions[id] = { choice: one.choice, note: one.note, done: Boolean(card?.done) }
	}
	return {
		validation: { choices: saved.choices || {}, notes: saved.notes || {} },
		done: readLoose(path.join(validation, 'done.json'), {}) || {},
		questions,
	}
}

/**
 * One card's state in a phase, with the answer it comes from
 * @param {{id: string, in: string}} card
 * @param {string} phase
 * @param {Answers} answers
 * @returns {{state: string, choice?: string|string[], note: string}}
 */
export function cardState(card, phase, answers) {
	let choice
	let note
	let done
	if (card.in === 'questions') {
		const said = answers.questions[card.id]
		choice = said?.choice
		note = said?.note
		done = said?.done
	} else {
		choice = answers.validation.choices[card.id]
		note = answers.validation.notes[card.id]
		done = Boolean(answers.done[card.id])
	}
	note = (note || '').trim().replace(/\s+/g, ' ')
	let state = 'ok'
	if (choice === undefined || choice === null || choice === '' || choice === 'wait') state = 'shown'
	else if (OPEN[choice]) state = done ? 'redone' : 'to-change'
	// « Vu, ça me va » judges the screen, not the try : the real test stays open.
	else if (choice === 'seen' && phase === 'test') state = 'shown'
	return { state, choice, note }
}

/**
 * An entry's state : sans objet, à préparer, or the worst of its cards
 * @param {Entry} entry
 * @param {Answers} answers
 * @returns {string}  A key of STATES
 */
export function entryState(entry, answers) {
	if (entry.skip) return 'skipped'
	const cards = entry.cards || []
	if (!cards.length) return 'to-prepare'
	let worst = RANK.length - 1
	for (const card of cards) worst = Math.min(worst, RANK.indexOf(cardState(card, entry.phase, answers).state))
	return RANK[worst]
}

/**
 * What holds one gate, one line per card or entry : `<card-id> : <verdict>[ — « note »]`
 * ; `scope.withValidation` false leaves the validation page's cards to `blockers`
 * @param {{blocks?: Object<string, string>, entries: Entry[]}} data
 * @param {Answers} answers
 * @param {{gate: 'start'|'rows'|'close', row?: string, withValidation?: boolean}} scope
 * @returns {string[]}
 */
export function holders(data, answers, scope) {
	const blocks = { ...BLOCKS, ...data.blocks }
	const gone = answers.validation.choices.go === 'go'
	const lines = []
	/** Add a line once */
	const add = (line) => lines.includes(line) || lines.push(line)
	for (const entry of data.entries) {
		if (blocks[entry.phase] !== scope.gate || entry.skip) continue
		if (scope.gate === 'rows' && !(entry.holds || []).includes(scope.row)) continue
		const cards = entry.cards || []
		if (!cards.length) add(`${entry.phase} ${entry.row ?? 'plan'} : à préparer`)
		for (const card of cards) {
			if (card.in === 'validation' && scope.withValidation === false) continue
			const { state, choice, note } = cardState(card, entry.phase, answers)
			const said = note ? ` — « ${note} »` : ''
			if (state === 'to-change') add(`${card.id} : ${OPEN[choice]}${said}`)
			else if (state === 'redone') add(`${card.id} : refaite, à revalider`)
			else if (state === 'shown' && scope.gate !== 'start') {
				// « go » covers what the validation page showed and Kev left unanswered.
				if (card.in === 'validation' && gone) continue
				add(`${card.id} : ${choice === 'seen' ? 'vu, pas encore essayé' : 'sans réponse'}`)
			}
		}
	}
	return lines
}

/**
 * Put the plan-level entries `page` computed into the file : its cards replace
 * the old validation ones, its documents join those there (an `attach` may have
 * added some) ; `holds`, other rows' entries and questions-page cards stay
 * @param {{v: 1, entries: Entry[]}|null} data
 * @param {Entry[]} fresh  One per phase of the page, `row` null
 * @param {string} now
 * @returns {{v: 1, entries: Entry[]}}
 */
export function mergePlanEntries(data, fresh, now) {
	const out = data ? { ...data, entries: [...data.entries] } : { v: 1, entries: [] }
	for (const entry of fresh) {
		const at = out.entries.findIndex((e) => e.phase === entry.phase && e.row === null)
		const old = at < 0 ? { addedAt: now, by: 'plan-design' } : out.entries[at]
		const documents = [...(old.documents || [])]
		for (const doc of entry.documents || []) if (!documents.some((d) => d.src === doc.src)) documents.push(doc)
		const cards = [...(entry.cards || []), ...(old.cards || []).filter((c) => c.in === 'questions')]
		const next = {
			...old,
			phase: entry.phase,
			row: null,
			cards,
			documents,
			skip: cards.length ? undefined : entry.skip,
		}
		if (at < 0) out.entries.push(next)
		else out.entries[at] = next
	}
	return out
}

/**
 * Add one document to the entry (phase, row), made if absent ; one per `src`, the label updated.
 * Without a `src`, only the entry's `holds` (rows merged, no duplicate) and `step` are written.
 * @param {{v: 1, entries: Entry[]}|null} data
 * @param {{phase: string, row: string|null, kind?: string, src?: string, label?: string, holds?: string[], step?: string}} doc
 * @param {string} now
 * @returns {{data: {v: 1, entries: Entry[]}, entry: Entry}}
 */
export function attachDocument(data, doc, now) {
	const out = data ? { ...data, entries: [...data.entries] } : { v: 1, entries: [] }
	const { phase, row, kind, src, label, holds, step } = doc
	let at = out.entries.findIndex((e) => e.phase === phase && e.row === row)
	if (at < 0) at = out.entries.push({ phase, row, addedAt: now, by: 'plan-design attach' }) - 1
	const entry = { ...out.entries[at] }
	if (src !== undefined) {
		const documents = (entry.documents || []).filter((d) => d.src !== src)
		const same = (entry.documents || []).findIndex((d) => d.src === src)
		if (same < 0) documents.push({ kind, src, label })
		else documents.splice(same, 0, { kind, src, label })
		entry.documents = documents
	}
	if (holds?.length) entry.holds = [...new Set([...(entry.holds || []), ...holds])]
	if (step !== undefined) entry.step = step
	out.entries[at] = entry
	return { data: out, entry: tidy(entry) }
}
