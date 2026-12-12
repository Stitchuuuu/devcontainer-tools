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
import { BASE_URL, PAGES, addToPlanPages, blockers, buildCards, cardsModule, planSlug } from './validation.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TEMPLATES = path.join(HERE, 'templates')
const USAGE = `usage :
  plan-design.mjs facts [--type t[,t]]
  plan-design.mjs pick  --type t[,t] --facts facts.json [--json]
  plan-design.mjs init  <plan-dir> --type t[,t] --facts facts.json [--docs <app docs dir>] [--title <title>] [--force]
  plan-design.mjs check <DESIGN.md>
  plan-design.mjs page <plan-dir> [--pages <review drafts dir>]
  plan-design.mjs approved <plan-dir>
  plan-design.mjs done <plan-dir> <card-id> "<what changed>"`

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
	const breaches = check(text)
	if (breaches.length) {
		for (const breach of breaches) console.log(formatBreach(file, breach))
		console.error(`${breaches.length} breach${breaches.length > 1 ? 'es' : ''} — the plan is not shown`)
		return 1
	}
	const dir = path.join(path.dirname(file), 'validation')
	const slug = `${planSlug(planDir)}-design`
	const url = `${BASE_URL}${slug}/`
	const cards = buildCards(design)
	const html = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
	fs.mkdirSync(dir, { recursive: true })
	fs.writeFileSync(path.join(dir, 'cards.mjs'), cardsModule(title, cards))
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
	const wtf = addToPlanPages(planDir, url, title)
	// Piece 26 of DESIGN.md gets the address it was waiting for.
	if (/^- Page : TBD$/m.test(text)) fs.writeFileSync(file, text.replace(/^- Page : TBD$/m, `- Page : \`${url}\``))
	console.log(`${url}  ${cards.length} cards — ${dir}`)
	console.log(`wtf plan pages : ${wtf}`)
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
		const { file, design } = readDesign(target)
		const saved = path.join(path.dirname(file), 'validation', 'answers.json')
		const answers = fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, 'utf8')) : {}
		if (!fs.existsSync(saved)) console.log('no answer saved yet')
		const lines = blockers(design, answers)
		for (const line of lines) console.log(line)
		if (!lines.length) console.log('approved')
		return lines.length ? 1 : 0
	}
	if (command === 'done') {
		const [, , card, what] = positionals
		if (!target || !card || !what) throw new Error('done needs the plan directory, a card id and what changed')
		const { file, design } = readDesign(target)
		const ids = buildCards(design).map((c) => c.id)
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
