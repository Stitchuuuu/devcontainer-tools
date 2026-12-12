#!/usr/bin/env node
// plan-design — the pieces of a plan, picked by a program. No LLM, no
// dependency : the skill beside this file only says when to call it.
//
//   facts [--type t[,t]]                           the facts file to fill
//   pick  --type t[,t] --facts f.json [--json]     the « in / out, why » table
//   init  <plan-dir> --type … --facts … [--docs <app docs dir>] [--title …] [--force]
//                                                  writes <plan-dir>/design/DESIGN.md
//   check <DESIGN.md>                              the closing check
//
// Exit 0 done, 1 the check found breaches, 2 a bad call or a bad facts file.

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PIECES, PROMOTED } from './catalogue.mjs'
import { parseTypes, readFacts, pick, renderTable, factsTemplate } from './pick.mjs'
import { check, formatBreach } from './check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TEMPLATES = path.join(HERE, 'templates')
const USAGE = `usage :
  plan-design.mjs facts [--type t[,t]]
  plan-design.mjs pick  --type t[,t] --facts facts.json [--json]
  plan-design.mjs init  <plan-dir> --type t[,t] --facts facts.json [--docs <app docs dir>] [--title <title>] [--force]
  plan-design.mjs check <DESIGN.md>`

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
