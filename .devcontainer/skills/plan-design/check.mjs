// The closing check of a plan's DESIGN.md, run before the plan is shown : the
// pick table lists the 26 pieces, an `in` piece is written with nothing left
// to design, an `out` cites a fact, an acceptance line names its check, an
// open question has an owner.
//
// HTML comments are blanked first : the templates' guidance lives in them and
// is never read as plan text.

import { PIECES } from './catalogue.mjs'
import { citesFact } from './pick.mjs'

/**
 * @typedef {object} Row
 * @property {number} line
 * @property {number} id
 * @property {string} pick  'in', 'out', or whatever was written
 * @property {string} why
 */

/**
 * @typedef {object} Section
 * @property {number} line  Line of the « ## N · Name » heading
 * @property {{line: number, text: string}[]} body
 */

/**
 * @typedef {object} Design
 * @property {number} tableLine  0 when there is no pick table
 * @property {string[]} types
 * @property {Row[]} rows
 * @property {Object<number, Section>} sections
 */

/**
 * @typedef {object} Breach
 * @property {number} line
 * @property {number} piece  0 for the pick table as a whole
 * @property {string} message
 */

// What an `in` piece must not carry : the design is not done.
const UNDESIGNED = [/\bTBD\b/i, /to be designed/i, /first session will design it/i]
const ITEM = /^\s*[-*]\s+(.*)$/
const CHECK = /\bcheck\s*:\s*\S/i
const EYES = /Kev['’]s eyes/i
// « Kev's eyes » and at least two words of reason after it.
const EYES_REASON = /Kev['’]s eyes\s*:\s*\S+\s+\S+/i
const OWNED = /(?:→|->)\s*(?:card\s*:\s*\S|spike\s*:\s*session\s+\S)/i

/**
 * Read a DESIGN.md : its pick table and its piece sections
 * @param {string} text
 * @returns {Design}
 */
export function parseDesign(text) {
	const lines = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')).split(/\r?\n/)
	const design = { tableLine: 0, types: [], rows: [], sections: {} }
	let inTable = false
	let section
	for (let i = 0; i < lines.length; i++) {
		const text = lines[i]
		const line = i + 1
		if (/^##\s/.test(text)) {
			const title = /^##\s+Pieces of this plan\s*(?:\(type\s*:\s*(.*?)\))?/.exec(text)
			const head = /^##\s+(\d+)\s*·/.exec(text)
			inTable = Boolean(title) && !design.tableLine
			section = undefined
			if (inTable) {
				design.tableLine = line
				if (title[1]) design.types = title[1].split('+').map((t) => t.trim())
			} else if (head) {
				section = design.sections[Number(head[1])] = { line, body: [] }
			}
			continue
		}
		if (inTable && text.startsWith('|')) {
			const cells = text.split(/(?<!\\)\|/).map((c) => c.trim())
			const name = cells[1] || ''
			const first = /^(\d+)\b/.exec(name)
			// A row written by hand may carry the name alone.
			const known = first ? null : PIECES.find((p) => p.name === name)
			const id = first ? Number(first[1]) : known ? known.id : 0
			if (id) design.rows.push({ line, id, pick: cells[2] || '', why: (cells[3] || '').replace(/\\\|/g, '|') })
		} else if (section && text.trim()) {
			section.body.push({ line, text })
		}
	}
	return design
}

/**
 * The acceptance lines that name neither a check nor Kev's eyes with a reason
 * @param {Section} section
 * @returns {Breach[]}
 */
function checkAcceptance(section) {
	const breaches = []
	let items = 0
	for (const { line, text } of section.body) {
		const item = ITEM.exec(text)
		if (!item) continue
		items++
		if (EYES.test(text)) {
			if (!EYES_REASON.test(text))
				breaches.push({
					line,
					piece: 20,
					message: "« Kev's eyes » without its reason (« Kev's eyes : <why a machine cannot> »)",
				})
		} else if (!CHECK.test(text)) {
			breaches.push({
				line,
				piece: 20,
				message:
					"acceptance line names neither its check (« — check : <command or test> ») nor « Kev's eyes : <reason> »",
			})
		}
	}
	if (!items) breaches.push({ line: section.line, piece: 20, message: 'no acceptance line (a « - » item per check)' })
	return breaches
}

/**
 * The open questions that are neither a card nor owned by a named spike session
 * @param {Section} section
 * @returns {Breach[]}
 */
function checkQuestions(section) {
	const breaches = []
	let open = false
	let found = false
	let items = 0
	for (const { line, text } of section.body) {
		if (/^###\s/.test(text)) {
			open = /^###\s+Open questions/i.test(text)
			found = found || open
			continue
		}
		const item = open && ITEM.exec(text)
		if (!item) continue
		items++
		if (/^none\b/i.test(item[1]) || OWNED.test(text)) continue
		breaches.push({
			line,
			piece: 21,
			message:
				'open question is neither a card (« → card : <id> ») nor owned by a spike session (« → spike : session <id> »)',
		})
	}
	if (!found)
		breaches.push({
			line: section.line,
			piece: 21,
			message: 'no « ### Open questions » list (« - none » when there is none)',
		})
	else if (!items)
		breaches.push({
			line: section.line,
			piece: 21,
			message: '« ### Open questions » is empty (« - none » when there is none)',
		})
	return breaches
}

/**
 * Every breach of a DESIGN.md, in line order
 * @param {string} text
 * @returns {Breach[]}
 */
export function check(text) {
	const design = parseDesign(text)
	const { tableLine, rows, sections } = design
	if (!tableLine) return [{ line: 1, piece: 0, message: 'no « ## Pieces of this plan » table' }]
	const breaches = []
	for (const { id } of PIECES) {
		if (!rows.some((r) => r.id === id))
			breaches.push({ line: tableLine, piece: id, message: 'missing from the pick table' })
	}
	for (const row of rows) {
		const { line, id, pick, why } = row
		const section = sections[id]
		if (id < 1 || id > PIECES.length) {
			breaches.push({ line, piece: 0, message: `piece ${id} is not in the catalogue (1 to ${PIECES.length})` })
		} else if (pick === 'out') {
			if (!citesFact(why))
				breaches.push({ line, piece: id, message: `the out why cites no fact about the request (« ${why} »)` })
		} else if (pick !== 'in') {
			breaches.push({ line, piece: id, message: `« in » or « out » expected, got « ${pick} »` })
		} else if (!section) {
			breaches.push({ line, piece: id, message: `picked in, and no « ## ${id} · ${PIECES[id - 1].name} » section` })
		} else if (!section.body.length) {
			breaches.push({ line: section.line, piece: id, message: 'picked in, and its section is empty' })
		} else {
			for (const { line, text } of section.body) {
				const found = UNDESIGNED.map((re) => re.exec(text)).find(Boolean)
				if (found) breaches.push({ line, piece: id, message: `« ${found[0]} » inside an in piece` })
			}
			if (id === 20) breaches.push(...checkAcceptance(section))
			if (id === 21) breaches.push(...checkQuestions(section))
		}
	}
	return breaches.sort((a, b) => a.line - b.line || a.piece - b.piece)
}

/**
 * One breach as a line of the report
 * @param {string} file
 * @param {Breach} breach
 * @returns {string}
 */
export function formatBreach(file, breach) {
	const { line, piece, message } = breach
	const who = piece >= 1 && piece <= PIECES.length ? `piece ${piece} ${PIECES[piece - 1].name}` : 'pick table'
	return `${file}:${line} ${who} : ${message}`
}
