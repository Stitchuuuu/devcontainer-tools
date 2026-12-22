#!/usr/bin/env node
// plan-design — the pieces of a plan, picked by a program. No LLM, no
// dependency : the skill beside this file only says when to call it.
//
//   facts [--type t[,t]]                           the facts file to fill
//   pick  --type t[,t] --facts f.json [--json]     the « in / out, why » table
//   init  <plan-dir> --type … --facts … [--docs <app docs dir>] [--title …] [--force]
//                                                  writes <plan-dir>/design/DESIGN.md
//   check <DESIGN.md>                              the closing check
//   page  <plan-dir> [--pages <dir>]               the validation page of a checked DESIGN.md
//   approved <plan-dir>                            exit 0 when Kev's answers approve the plan
//   done  <plan-dir> <card-id> "<what changed>"    the card's « Fait », for Kev to re-validate
//   phases <plan-dir> [--for start|close|row:<id>] [--json]
//                                                  each phase of <plan-dir>/phases.json and its state
//   attach <plan-dir> --phase p [--row id] [--step id] [--holds r,r]
//          [--kind k --src <path|url> --label "<text>"]
//                                                  adds a document to a phase, and/or writes
//                                                  its `step` and the rows its mockup or flow
//                                                  `holds` (a call with no --src is entry-only)
//
// Exit 0 done, 1 the check found breaches or the plan is not approved, 2 a bad
// call or a bad facts file.

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PIECES, PROMOTED } from './catalogue.mjs'
import { parseTypes, readFacts, pick, renderTable, factsTemplate } from './pick.mjs'
import { check, formatBreach, parseDesign } from './check.mjs'
import {
	BASE_URL,
	PAGES,
	addToPlanPages,
	blockers,
	buildCards,
	cardsModule,
	planEntries,
	planSlug,
} from './validation.mjs'
import {
	KINDS,
	PHASE_IDS,
	attachDocument,
	entryState,
	holders,
	mergePlanEntries,
	readAnswers,
	readPhases,
	rootOf,
	writePhases,
} from './phases.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TEMPLATES = path.join(HERE, 'templates')
const USAGE = `usage :
  plan-design.mjs facts [--type t[,t]]
  plan-design.mjs pick  --type t[,t] --facts facts.json [--json]
  plan-design.mjs init  <plan-dir> --type t[,t] --facts facts.json [--docs <app docs dir>] [--title <title>] [--force]
  plan-design.mjs check <DESIGN.md>
  plan-design.mjs page <plan-dir> [--pages <review drafts dir>]
  plan-design.mjs approved <plan-dir>
  plan-design.mjs done <plan-dir> <card-id> "<what changed>"
  plan-design.mjs phases <plan-dir> [--for start|close|row:<id>] [--json]
  plan-design.mjs attach <plan-dir> --phase <phase> [--row <id>] [--step <id>] [--holds <row,row>] [--kind <kind> --src <path|url> --label "<text>"]`
const NOT_DECLARED = 'ce plan n’a pas déclaré ses phases'

/**
 * Replace every {{key}} of a template ; an unknown key is a bug of the template
 * @param {string} text
 * @param {Object<string, string>} values
 * @returns {string}
 */
export function fill(text, values) {
	return text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
		if (!(key in values)) throw new Error(`template key « ${key} » has no value`)
		return values[key]
	})
}

/**
 * The pick of a call, from its --type and --facts
 * @param {{type?: string, facts?: string}} options
 * @returns {import('./pick.mjs').Pick}
 */
function pickOf(options) {
	const { type, facts } = options
	if (!type) throw new Error('--type is needed')
	const types = parseTypes(type)
	return pick(types, facts ? readFacts(JSON.parse(fs.readFileSync(facts, 'utf8'))) : {})
}

/**
 * The DESIGN.md of a pick : the table, then one section per piece picked in
 * @param {import('./pick.mjs').Pick} result
 * @param {{title: string, docs?: string, designDir: string}} options
 * @returns {string}
 */
export function renderDesign(result, options) {
	const { title, docs, designDir } = options
	const sections = []
	for (const p of result.pieces) {
		if (p.pick !== 'in') continue
		const { id, form } = p
		const piece = PIECES[id - 1]
		const page = PROMOTED[id]
		// A promoted piece links the app's committed page, or says the link is still to write.
		let doc = ''
		if (page && docs) doc = `[${page}](${path.relative(designDir, path.join(docs, page)).split(path.sep).join('/')})`
		else if (page) doc = `TBD — the link to the app's committed \`docs/${page}\``
		const file = path.join(TEMPLATES, 'pieces', `${String(id).padStart(2, '0')}-${piece.slug}.md`)
		let text = fill(fs.readFileSync(file, 'utf8').trim(), { doc })
		if (form) text = text.replace('\n', `\n\nShort form : ${form}.\n`)
		sections.push(text)
	}
	return fill(fs.readFileSync(path.join(TEMPLATES, 'DESIGN.md'), 'utf8'), {
		title,
		types: result.types.join(' + '),
		pick_table: renderTable(result).trim(),
		pieces: sections.join('\n\n'),
		cli: path.join(HERE, 'plan-design.mjs'),
	})
}

/**
 * A plan's DESIGN.md, read and parsed, with the title of its first line
 * @param {string} planDir
 * @returns {{file: string, text: string, title: string, design: import('./check.mjs').Design}}
 */
function readDesign(planDir) {
	const file = path.resolve(planDir, 'design', 'DESIGN.md')
	if (!fs.existsSync(file)) throw new Error(`${file} does not exist — run init first`)
	const text = fs.readFileSync(file, 'utf8')
	const head = /^#\s+Design\s+—\s+(.+)$/m.exec(text)
	return { file, text, title: head ? head[1].trim() : planSlug(planDir), design: parseDesign(text) }
}

/**
 * Write the validation page of a checked plan, its stub on the review server
 * and its address in `wtf plan pages`
 * @param {string} planDir
 * @param {string} pages  The review server's drafts folder
 * @returns {number}  The exit code
 */
function writePage(planDir, pages) {
	const { file, text, title, design } = readDesign(planDir)
	const phases = readPhases(planDir)
	const breaches = check(text)
	if (breaches.length) {
		for (const breach of breaches) console.log(formatBreach(file, breach))
		console.error(`${breaches.length} breach${breaches.length > 1 ? 'es' : ''} — the plan is not shown`)
		return 1
	}
	const dir = path.join(path.dirname(file), 'validation')
	const slug = `${planSlug(planDir)}-design`
	const url = `${BASE_URL}${slug}/`
	const context = { planDir, root: rootOf(planDir), phases: phases.data }
	const cards = buildCards(design, context)
	const html = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
	fs.mkdirSync(dir, { recursive: true })
	fs.writeFileSync(path.join(dir, 'cards.mjs'), cardsModule(title, cards, context.root))
	fs.writeFileSync(
		path.join(dir, 'page.html'),
		fill(fs.readFileSync(path.join(TEMPLATES, 'validation', 'page.html'), 'utf8'), { title: html }),
	)
	fs.copyFileSync(path.join(TEMPLATES, 'validation', 'draft.mjs'), path.join(dir, 'draft.mjs'))
	const stub = path.join(pages, slug)
	fs.mkdirSync(stub, { recursive: true })
	const target = path.join(dir, 'draft.mjs')
	fs.writeFileSync(
		path.join(stub, 'draft.mjs'),
		`// The validation page of the plan « ${title.replace(/\n/g, ' ')} » : ${dir}.
import { statSync } from 'node:fs'
const PAGE = ${JSON.stringify(target)}
export async function handle(req, res, path) {
	const mod = await import(\`file://\${PAGE}?t=\${statSync(PAGE).mtimeMs}\`)
	return mod.handle(req, res, path)
}
`,
	)
	const now = new Date().toISOString()
	writePhases(phases.file, mergePlanEntries(phases.data, planEntries(cards, context), now))
	const wtf = addToPlanPages(planDir, url, title)
	// Piece 26 of DESIGN.md gets the address it was waiting for.
	if (/^- Page : TBD$/m.test(text)) fs.writeFileSync(file, text.replace(/^- Page : TBD$/m, `- Page : \`${url}\``))
	console.log(`${url}  ${cards.length} cards — ${dir}`)
	console.log(`wtf plan pages : ${wtf}`)
	console.log(`phases : ${phases.file}`)
	return 0
}

/**
 * Where a plan's cards are read from, for the cards that link outside design/
 * @param {string} planDir
 * @returns {import('./validation.mjs').Context}
 */
function contextOf(planDir) {
	return { planDir, root: rootOf(planDir), phases: readPhases(planDir).data }
}

/**
 * What holds the start, from the validation page's answers : `approved`'s lines
 * @param {string} planDir
 * @param {{v: 1, entries: object[]}|null} data  phases.json, for the start cards of the questions page
 * @returns {{lines: string[], said: string[]}}  `said` is printed, never counted
 */
function startLines(planDir, data) {
	const answers = readAnswers(planDir)
	const saved = path.resolve(planDir, 'design', 'validation', 'answers.json')
	const said = fs.existsSync(saved) ? [] : ['no answer saved yet']
	const hasDesign = fs.existsSync(path.resolve(planDir, 'design', 'DESIGN.md'))
	if (!hasDesign && !data) readDesign(planDir)
	const lines = []
	if (hasDesign) {
		const { design } = readDesign(planDir)
		const file = fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, 'utf8')) : {}
		lines.push(...blockers(design, file, contextOf(planDir)))
	}
	if (data) {
		const more = holders(data, answers, { gate: 'start', withValidation: !hasDesign })
		for (const line of more) if (!lines.includes(line)) lines.push(line)
		if (!hasDesign && answers.validation.choices.go !== 'go') lines.push('go : not ticked')
	}
	return { lines, said }
}

/**
 * The `phases` verb
 * @param {string} planDir
 * @param {{for?: string, json?: boolean}} options
 * @returns {number}  The exit code
 */
function phasesOf(planDir, options) {
	const gate = options.for
	const row = /^row:(.+)$/.exec(gate || '')
	if (gate && !row && gate !== 'start' && gate !== 'close')
		throw new Error(`--for « ${gate} » : start, close or row:<id>`)
	const { data } = readPhases(planDir)
	if (gate === 'start') {
		const { lines, said } = startLines(planDir, data)
		for (const line of [...said, ...lines]) console.log(line)
		if (!lines.length) console.log('approved')
		return lines.length ? 1 : 0
	}
	if (!data) {
		console.log(NOT_DECLARED)
		return 0
	}
	const answers = readAnswers(planDir)
	if (gate) {
		const lines = holders(data, answers, row ? { gate: 'rows', row: row[1] } : { gate: 'close' })
		for (const line of lines) console.log(line)
		if (!lines.length) console.log(row ? `row ${row[1]} : nothing holds it` : 'close : nothing holds it')
		return lines.length ? 1 : 0
	}
	const entries = data.entries.map((e) => ({ ...e, state: entryState(e, answers) }))
	for (const phase of PHASE_IDS)
		if (!entries.some((e) => e.phase === phase))
			entries.push({ phase, row: null, state: 'to-prepare', declared: false })
	if (options.json) {
		console.log(JSON.stringify({ entries }, null, '\t'))
		return 0
	}
	if (data.kind) console.log(`kind       ${data.kind}`)
	for (const e of entries) {
		let detail = e.skip || (e.declared === false ? 'non déclarée' : (e.cards || []).map((c) => c.id).join(', '))
		if (e.holds?.length) detail += ` — holds ${e.holds.join(', ')}`
		console.log(`${e.phase.padEnd(9)}  ${(e.row ?? 'plan').padEnd(4)}  ${e.state}  ${detail || '—'}`)
	}
	return 0
}

/**
 * The `attach` verb : one document into the entry (phase, row), and/or its `step` and `holds`
 * @param {string} planDir
 * @param {{phase?: string, row?: string, kind?: string, src?: string, label?: string, holds?: string, step?: string}} options
 * @returns {number}  The exit code
 */
function attach(planDir, options) {
	const { phase, row, kind, src, label, step } = options
	if (!PHASE_IDS.includes(phase)) throw new Error(`--phase is one of ${PHASE_IDS.join(', ')}`)
	const holds = options.holds === undefined ? [] : options.holds.split(',').map((one) => one.trim())
	if (options.holds !== undefined && (!holds.length || holds.includes('')))
		throw new Error('--holds is a list of row ids, comma separated')
	if (holds.length && !['mockups', 'flow'].includes(phase))
		throw new Error(`--holds is for the mockups and flow phases : ${phase} holds no row`)
	if (step !== undefined && !/^[a-z0-9][a-z0-9-]*$/.test(step)) throw new Error('--step is a slug')
	const entryOnly = src === undefined && label === undefined && kind === undefined
	if (entryOnly && !holds.length && step === undefined)
		throw new Error('attach needs --kind, --src and --label, or --holds / --step')
	if (!entryOnly) {
		if (!KINDS.includes(kind)) throw new Error(`--kind is one of ${KINDS.join(', ')}`)
		if (!src || label === undefined) throw new Error('attach needs --src and --label')
	}
	const phases = readPhases(planDir)
	const listed = (phases.data?.steps ?? []).map(({ id }) => id)
	if (step !== undefined && listed.length && !listed.includes(step))
		throw new Error(`--step ${step} : this plan's steps are ${listed.join(', ')}`)
	const root = rootOf(planDir)
	let where = src
	if (src !== undefined && !/^https?:\/\//.test(src)) {
		const tries = path.isAbsolute(src) ? [src] : [path.resolve(root, src), path.resolve(src)]
		const found = tries.find((f) => fs.existsSync(f) && !path.relative(root, f).startsWith('..'))
		if (!found) {
			console.error(`plan-design : ${src} does not exist under ${root}`)
			return 1
		}
		where = path.relative(root, found).split(path.sep).join('/')
	}
	const doc = { phase, row: row ?? null, kind, src: where, label, holds, step }
	const { data, entry } = attachDocument(phases.data, doc, new Date().toISOString())
	writePhases(phases.file, data)
	console.log(JSON.stringify(entry, null, '\t'))
	return 0
}

/**
 * Run one command line
 * @param {string[]} argv  Without node and the script
 * @returns {number}  The exit code
 */
export function main(argv) {
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			type: { type: 'string' },
			facts: { type: 'string' },
			docs: { type: 'string' },
			title: { type: 'string' },
			json: { type: 'boolean' },
			force: { type: 'boolean' },
			pages: { type: 'string' },
			for: { type: 'string' },
			phase: { type: 'string' },
			row: { type: 'string' },
			kind: { type: 'string' },
			src: { type: 'string' },
			label: { type: 'string' },
			holds: { type: 'string' },
			step: { type: 'string' },
		},
	})
	const [command, target] = positionals
	if (command === 'facts') {
		console.log(JSON.stringify(factsTemplate(values.type ? parseTypes(values.type) : undefined), null, '\t'))
		return 0
	}
	if (command === 'pick') {
		const result = pickOf(values)
		console.log(values.json ? JSON.stringify(result, null, '\t') : renderTable(result).trimEnd())
		if (!values.json) for (const note of result.notes) console.error(`note : ${note}`)
		return 0
	}
	if (command === 'init') {
		if (!target) throw new Error('init needs the plan directory')
		const designDir = path.resolve(target, 'design')
		const file = path.join(designDir, 'DESIGN.md')
		if (fs.existsSync(file) && !values.force) throw new Error(`${file} exists — --force rewrites it`)
		const result = pickOf(values)
		const docs = values.docs ? path.resolve(values.docs) : undefined
		const text = renderDesign(result, { title: values.title || path.basename(path.resolve(target)), docs, designDir })
		for (const dir of ['diagrams', 'wireframes', 'mockups'])
			fs.mkdirSync(path.join(designDir, dir), { recursive: true })
		fs.writeFileSync(file, text)
		console.log(file)
		for (const note of result.notes) console.error(`note : ${note}`)
		return 0
	}
	if (command === 'check') {
		if (!target) throw new Error('check needs the path of a DESIGN.md')
		const breaches = check(fs.readFileSync(target, 'utf8'))
		for (const breach of breaches) console.log(formatBreach(target, breach))
		if (breaches.length)
			console.error(`${breaches.length} breach${breaches.length > 1 ? 'es' : ''} — the plan is not shown`)
		return breaches.length ? 1 : 0
	}
	if (command === 'page') {
		if (!target) throw new Error('page needs the plan directory')
		return writePage(target, values.pages ? path.resolve(values.pages) : PAGES)
	}
	if (command === 'approved') {
		if (!target) throw new Error('approved needs the plan directory')
		readDesign(target)
		return phasesOf(target, { for: 'start' })
	}
	if (command === 'phases') {
		if (!target) throw new Error('phases needs the plan directory')
		return phasesOf(target, values)
	}
	if (command === 'attach') {
		if (!target) throw new Error('attach needs the plan directory')
		return attach(target, values)
	}
	if (command === 'done') {
		const [, , card, what] = positionals
		if (!target || !card || !what) throw new Error('done needs the plan directory, a card id and what changed')
		const { file, design } = readDesign(target)
		const ids = buildCards(design, contextOf(target)).map((c) => c.id)
		if (!ids.includes(card)) throw new Error(`no card « ${card} » — the cards : ${ids.join(', ')}`)
		const saved = path.join(path.dirname(file), 'validation', 'done.json')
		const done = fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, 'utf8')) : {}
		done[card] = what
		fs.mkdirSync(path.dirname(saved), { recursive: true })
		fs.writeFileSync(saved, JSON.stringify(done, null, '\t'))
		console.log(`${card} : Fait — Kev re-validates it on the page`)
		return 0
	}
	throw new Error(command ? `unknown command « ${command} »` : 'a command is needed')
}

// Run only when called as a program, not when a test imports it.
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
	try {
		process.exitCode = main(process.argv.slice(2))
	} catch (error) {
		console.error(`plan-design : ${error.message}\n\n${USAGE}`)
		process.exitCode = 2
	}
}
