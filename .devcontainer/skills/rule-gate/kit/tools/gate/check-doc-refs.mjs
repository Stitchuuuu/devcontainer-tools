#!/usr/bin/env node
// The doc references : every `path:NN` still points at a file with at least NN
// lines, every relative Markdown link (inline, or a `[r]: ./x.md` definition) at a file that exists, and no link goes
// into `plans/` — plans are not shipped with the app, so such a link rots.
//
//   check-doc-refs.mjs --all     every page of the config's `docRefs`
//
// `--base` and `--staged` check every page as well : a change to a source file
// breaks a reference in a page nobody touched.
//
// A `path:NN` resolves at the first hit : from the app's root, from the page's
// folder, then a bare file name onto a namesake inside the page's package. The
// first two are exact paths ; the third is a search kept narrow, and printed
// as NEAR, since a stranger answering would pass the very rot this check is for.
//
// Exit 0 every reference resolves, 1 one does not, 2 the run could not start.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fail, loadConfig, normalise, parseArgs, saveReport, under, walk } from './files.mjs'

const PROGRAM = 'check-doc-refs.mjs'

const HELP = `check-doc-refs.mjs <--base <ref> | --staged | --all> [--json] [--config <file>]

  Checks every page of the config's \`docRefs\`, whatever the mode : a change to a
  source file breaks a reference in a page nobody touched.

  --json            { "totals": { "errors", "warnings", "infos" }, "failures", "near" }
  --config <file>   Another rules config than the rules.config.mjs beside this file.
  --help
`

const REF =
	/(?:^|[\s`([])((?:[\w.-]+\/)*[\w.-]+\.(?:ts|vue|svelte|js|mjs|cjs|jsx|tsx|yml|yaml|json|sql|md|css|html))(?::(\d+))(?:-\d+)?/g

// `[text](target)` ; an image `![alt](target)` too.
const LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g

// A reference-style definition `[label]: target`, alone on its line.
const DEFINITION = /^ {0,3}\[[^\]\n]+\]:[ \t]*<?([^\s>]+)>?(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/gm

// A target with a scheme, or only an anchor, is not a file of the app.
const EXTERNAL = /^([a-z][a-z0-9+.-]*:|#|\/\/)/i

/**
 * A page with its fenced blocks and inline code blanked, line breaks kept :
 * a pasted log is not a reference, and neither is a link written as code.
 * @param {string} text
 * @param {boolean} inline Blank inline code too
 * @returns {string}
 */
function blankCode(text, inline) {
	/** The same length of spaces, line breaks kept */
	const blank = (part) => part.replace(/[^\n]/g, ' ')
	const fenced = text.replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[^\n]*$/gm, blank)
	return inline ? fenced.replace(/`[^`\n]*`/g, blank) : fenced
}

/**
 * The line an offset of a text sits on, from 1.
 * @param {string} text
 * @param {number} at
 * @returns {number}
 */
const lineAt = (text, at) => text.slice(0, at).split('\n').length

/**
 * The pages to check : the top-level `.md` files and every `.md` under the
 * folders, ignored and skipped paths left out.
 * @param {import('./files.mjs').Config} config
 * @returns {string[]}
 */
function pages(config) {
	const refs = config.docRefs
	const found = refs.folders.length > 0 ? walk(refs.folders) : []
	if (refs.top) {
		for (const entry of fs.readdirSync('.', { withFileTypes: true })) {
			if (entry.isFile()) found.push(entry.name)
		}
	}
	const kept = {}
	for (const file of found) {
		if (path.extname(file) !== '.md') continue
		if (refs.skip.some((dir) => file === normalise(dir) || under(dir, file))) continue
		if (config.ignore.some((dir) => under(dir, file))) continue
		kept[normalise(file)] = true
	}
	return Object.keys(kept).sort()
}

/**
 * The folder of the package around `dir` : the nearest one holding a
 * package.json, inside the app ; null when there is none below the root.
 * @param {string} dir
 * @returns {string | null}
 */
function packageOf(dir) {
	let current = dir
	while (current !== '.' && current !== '') {
		if (fs.existsSync(path.join(current, 'package.json'))) return current
		current = path.dirname(current)
	}
	return null
}

/**
 * Resolves a `path:NN` reference to a file of the app, or null.
 * @param {string} page
 * @param {string} ref
 * @param {Record<string, string[]>} byName Every file of the app, by base name
 * @returns {string | null}
 */
function resolveRef(page, ref, byName) {
	/** An existing file, not a folder */
	const hit = (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()
	if (hit(ref)) return normalise(ref)
	const dir = path.dirname(page)
	const local = path.join(dir, ref)
	if (hit(local)) return normalise(path.normalize(local))
	// A reference with a folder in it says where the file lives : a namesake
	// elsewhere would pass the very move this check is for.
	if (ref.includes('/') || dir === '.') return null
	const region = packageOf(dir) ?? dir
	let best = null
	let depth = Infinity
	for (const candidate of byName[ref] ?? []) {
		const at = path.dirname(candidate)
		if (at !== region && !at.startsWith(`${region}/`)) continue
		const level = at.split('/').length
		if (level < depth) {
			best = candidate
			depth = level
		}
	}
	return best
}

/**
 * Does a path, relative to the app, go into a top-level `plans/` folder : the
 * app's own, or one above it ? A `plans` folder deeper in the app is not one.
 * @param {string} target
 * @returns {boolean}
 */
const intoPlans = (target) => target.split('/').find((part) => part !== '..') === 'plans'

/**
 * Checks every page and returns what failed, and what resolved only by name.
 * @param {import('./files.mjs').Config} config
 * @returns {{ pages: number, refs: number, links: number, failures: object[], near: object[] }}
 */
function check(config) {
	const byName = {}
	for (const file of walk(['.'])) (byName[path.basename(file)] ??= []).push(file)
	const result = { pages: 0, refs: 0, links: 0, failures: [], near: [] }
	const failures = result.failures
	for (const page of pages(config)) {
		result.pages++
		const raw = fs.readFileSync(page, 'utf8')
		const text = blankCode(raw, false)
		for (const m of text.matchAll(REF)) {
			const [, ref, nn] = m
			const at = lineAt(text, m.index)
			const target = resolveRef(page, ref, byName)
			const line = Number(nn)
			const item = { page, line: at, ref: `${ref}:${line}` }
			result.refs++
			if (target === null) {
				failures.push({ ...item, detail: 'the file does not exist' })
				continue
			}
			if (intoPlans(target)) failures.push({ ...item, detail: 'a reference into plans/ — plans are not shipped' })
			if (target !== normalise(ref) && target !== normalise(path.join(path.dirname(page), ref)))
				result.near.push({ ...item, resolved: target })
			const count = fs.readFileSync(target, 'utf8').split('\n').length
			if (line > count) failures.push({ ...item, detail: `${target} has only ${count} lines` })
		}
		const prose = blankCode(raw, true)
		for (const m of [...prose.matchAll(LINK), ...prose.matchAll(DEFINITION)]) {
			const href = m[1]
			if (EXTERNAL.test(href)) continue
			let target = href.split('#')[0].split('?')[0]
			try {
				target = decodeURIComponent(target)
			} catch {
				// A malformed escape stays as written : the file check reports it.
			}
			if (target === '') continue
			result.links++
			const resolved = target.startsWith('/') ? target.slice(1) : path.join(path.dirname(page), target)
			const rel = normalise(path.normalize(resolved))
			const item = { page, line: lineAt(prose, m.index), ref: href }
			if (intoPlans(rel))
				failures.push({ ...item, detail: 'a link into plans/ — plans are not shipped, the link rots' })
			else if (!fs.existsSync(resolved)) failures.push({ ...item, detail: 'no such file' })
		}
	}
	return result
}

/**
 * Reads the command line, checks, reports.
 * @returns {Promise<void>}
 */
async function main() {
	const args = parseArgs(PROGRAM, HELP)
	const config = await loadConfig(PROGRAM, args.config)
	if (config.docRefs === undefined) fail(PROGRAM, 'the rules config has no `docRefs` entry — copy it from the kit')
	const result = check(config)
	const failures = result.failures
	const errors = failures.length
	const report = { totals: { errors, warnings: 0, infos: 0 }, ...result }
	saveReport(report)
	if (args.json) process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
	else {
		const out = []
		for (const item of failures) out.push(`FAIL  ${item.page}:${item.line} -> ${item.ref} — ${item.detail}`)
		for (const item of result.near)
			out.push(`NEAR  ${item.page}:${item.line} -> ${item.ref} — resolved to ${item.resolved}`)
		if (out.length > 0) out.push('')
		const scope = `${result.pages} page(s), ${result.refs} path:NN reference(s), ${result.links} link(s)`
		out.push(errors === 0 ? `doc refs : ${scope} — all resolve` : `doc refs — ${errors} refused, in ${scope}`)
		process.stdout.write(`${out.join('\n')}\n`)
	}
	process.exitCode = errors > 0 ? 1 : 0
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
