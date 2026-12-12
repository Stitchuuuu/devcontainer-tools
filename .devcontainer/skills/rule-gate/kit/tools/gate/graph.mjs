// The import graph of an app : which file imports which, read from the source
// text, and what a change reaches through it.
//
// Two kinds of specifier are edges : relative ones (`./a.mjs`) and the
// app's own `#name` imports of package.json. A bare package name is outside
// the app and is no edge. No parser : the code view of `scan` (comments and
// string contents blanked) finds the statements, so an import written in a
// comment or a string is never one ; the specifier is read from the raw text
// at the same offsets.

import fs from 'node:fs'
import path from 'node:path'
import { scan } from './comments.mjs'
import { JS_EXT, kindOf, normalise, walk } from './files.mjs'

// Each one ends on the opening quote of the specifier.
const STATEMENTS = [
	// `import x from '…'`, `export { a } from '…'`, `export * from '…'`, over several lines
	/(?:^|\n)[ \t]*(?:import|export)\b[^'"=;()]*?\bfrom\s*['"]/g,
	// `import '…'` : a side effect is a real consumer
	/(?:^|\n)[ \t]*import\s*['"]/g,
	// `import('…')` and `require('…')` : expressions, anywhere on a line
	/\b(?:import|require)\s*\(\s*['"]/g,
]

// `import './a.js'` names the TypeScript file `a.ts` in a TS app.
const TS_TWIN = { '.js': '.ts', '.mjs': '.mts', '.cjs': '.cts', '.jsx': '.tsx' }

/**
 * @typedef {object} Graph
 * @property {string[]} files Every source file of the roots, relative to the app
 * @property {Record<string, string[]>} imports The files each file imports
 * @property {Record<string, string[]>} dependants The files that import each file
 * @property {[string, string][]} unresolved A local specifier and its file, when no file answers it
 */

/**
 * The specifiers one source imports, in order.
 * @param {string} text
 * @returns {string[]}
 */
export function readSpecifiers(text) {
	const code = scan(text).code
	const found = []
	for (const pattern of STATEMENTS) {
		for (const m of code.matchAll(pattern)) {
			const open = m.index + m[0].length - 1
			const close = code.indexOf(code[open], open + 1)
			if (close !== -1) found.push({ at: open, spec: text.slice(open + 1, close) })
		}
	}
	return found.sort((a, b) => a.at - b.at).map((item) => item.spec)
}

/**
 * The file a path names : itself, with an extension added, its TS twin, or
 * the index of the folder.
 * @param {string} base
 * @returns {string | null}
 */
function firstExisting(base) {
	/** A file, not a folder */
	const hit = (candidate) => fs.existsSync(candidate) && !fs.statSync(candidate).isDirectory()
	const ext = path.extname(base)
	const tries = [base, ...JS_EXT.map((add) => base + add)]
	if (TS_TWIN[ext] !== undefined) tries.push(base.slice(0, -ext.length) + TS_TWIN[ext])
	tries.push(...JS_EXT.map((add) => path.join(base, `index${add}`)))
	for (const candidate of tries) {
		if (hit(candidate)) return normalise(path.normalize(candidate))
	}
	return null
}

/**
 * The target of a `#name` specifier in package.json's `imports` : an exact
 * key, or a key with one `*`. A conditional target takes `import`, `node`
 * or `default`, in that order.
 * @param {string} spec
 * @param {Record<string, unknown>} imports
 * @returns {string | null}
 */
function fromImports(spec, imports) {
	/** The path a target gives, conditions resolved */
	const target = (value) => {
		if (typeof value === 'string') return value
		if (value === null || typeof value !== 'object') return null
		for (const condition of ['import', 'node', 'default']) {
			const found = target(value[condition])
			if (found !== null) return found
		}
		return null
	}
	if (imports[spec] !== undefined) return target(imports[spec])
	for (const key in imports) {
		const star = key.indexOf('*')
		if (star === -1) continue
		const head = key.slice(0, star)
		const tail = key.slice(star + 1)
		if (!spec.startsWith(head) || !spec.endsWith(tail) || spec.length < key.length - 1) continue
		const found = target(imports[key])
		if (found !== null) return found.replace('*', spec.slice(head.length, spec.length - tail.length))
	}
	return null
}

/**
 * The file a specifier names, relative to the app ; null for a bare package
 * or a local specifier no file answers.
 * @param {string} from The importing file
 * @param {string} spec
 * @param {Record<string, unknown>} imports package.json's `imports`
 * @returns {string | null}
 */
export function resolveSpecifier(from, spec, imports) {
	if (spec.startsWith('#')) {
		const target = fromImports(spec, imports)
		return target === null ? null : firstExisting(target)
	}
	if (spec === '.' || spec === '..' || spec.startsWith('./') || spec.startsWith('../'))
		return firstExisting(path.join(path.dirname(from), spec))
	return null
}

/**
 * The whole graph of the app in the current folder : always whole, since the
 * files that import a change live elsewhere than the change.
 * @param {import('./files.mjs').Config} config
 * @returns {Graph}
 */
export function buildGraph(config) {
	let imports = {}
	try {
		imports = JSON.parse(fs.readFileSync('package.json', 'utf8')).imports ?? {}
	} catch {
		imports = {}
	}
	const files = walk(config.roots)
		.filter((file) => kindOf(file, config) === 'source')
		.sort()
	const graph = { files, imports: {}, dependants: {}, unresolved: [] }
	for (const file of files) {
		const targets = []
		for (const spec of readSpecifiers(fs.readFileSync(file, 'utf8'))) {
			const target = resolveSpecifier(file, spec, imports)
			if (target === null) {
				if (spec.startsWith('.') || spec.startsWith('#')) graph.unresolved.push([file, spec])
				continue
			}
			if (target === file || targets.includes(target)) continue
			targets.push(target)
			;(graph.dependants[target] ??= []).push(file)
		}
		graph.imports[file] = targets
	}
	return graph
}

/**
 * Every file that imports one of `changed`, directly or through other files,
 * with the changed file it reaches. A deleted file is reached through the
 * specifiers that no longer resolve to anything.
 * @param {Graph} graph
 * @param {string[]} changed
 * @param {string[]} deleted
 * @returns {Record<string, string>} Dependant → the changed file it reaches
 */
export function dependantsOf(graph, changed, deleted = []) {
	const reached = {}
	/** Walks up from one file, crediting every importer to `origin` */
	const climb = (start, origin) => {
		const queue = [start]
		while (queue.length > 0) {
			for (const importer of graph.dependants[queue.shift()] ?? []) {
				if (reached[importer] !== undefined || importer === origin) continue
				reached[importer] = origin
				queue.push(importer)
			}
		}
	}
	for (const file of changed) climb(file, file)
	for (const gone of deleted) {
		for (const [file, spec] of graph.unresolved) {
			const named = normalise(path.normalize(path.join(path.dirname(file), spec)))
			if (gone !== named && !gone.startsWith(`${named}.`) && !gone.startsWith(`${named}/index.`)) continue
			if (reached[file] === undefined) reached[file] = gone
			climb(file, gone)
		}
	}
	return reached
}
