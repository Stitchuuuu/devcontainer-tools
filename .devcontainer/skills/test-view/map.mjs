// What is tested, by feature : one bar per feature (its code files a test reaches), then the
// files no test reaches, then what the project's TESTING.md says is not tested.
//
// The features come, in this order, from : `docs/features/features.json` (`{ features: { <name>:
// { files: [file | folder/] } }, shared? }`), else the test folders (`test/<feature>/` : a
// feature is what its tests reach), else the top folders of the code. A file is reached when a
// test imports it (directly or through others), or names it — its path, or its base name in
// quotes (a jsdom test reads `web/app.js` by name) — or a named file imports it. A feature's
// tests are its `test/<feature>/` folder, else the tests that import or name one of its files.

import path from 'node:path'
import { projectOf } from './view.mjs'
import {
	importGraph,
	isCode,
	isKept,
	isOther,
	isTestSide,
	listFiles,
	read,
	reached,
	FIXTURES,
} from '../project-audit/tree.mjs'

const MAP = 'docs/features/features.json'
const TESTING = ['docs/TESTING.md', 'TESTING.md', 'docs/TESTING.fr.md']
const NOT_TESTED = /not tested|non test[ée]|pas test[ée]/i
const BAR = 16

/**
 * Whether a file is a test, whatever its language.
 * @param {string} rel
 * @returns {boolean}
 */
export const isAnyTest = (rel) => /\.(test|spec)\.[cm]?[jt]sx?$|\.test\.sh$|(^|\/)test_[^/]*\.py$|_test\.py$/.test(rel)

/**
 * The test folder a test sits in under `test/` or `tests/` : `test/chat/a.test.mjs` → `chat`.
 * @param {string} rel
 * @returns {string | null}
 */
export const testFolder = (rel) => /^tests?\/([^/]+)\//.exec(rel)?.[1] ?? null

/**
 * The statements of a TESTING page under a « not tested » heading : one per bullet, its first
 * sentence.
 * @param {string} text
 * @returns {string[]}
 */
export function notTestedOf(text) {
	const bullets = []
	let inside = false
	for (const line of text.split('\n')) {
		const heading = /^#{1,6}\s+(.*)/.exec(line)
		if (heading) inside = NOT_TESTED.test(heading[1])
		else if (!inside || line.trim() === '') continue
		else if (/^[-*]\s+/.test(line)) bullets.push(line.replace(/^[-*]\s+/, ''))
		else if (bullets.length > 0 && /^\s/.test(line)) bullets[bullets.length - 1] += ` ${line.trim()}`
	}
	return bullets.map((b) =>
		b
			.replace(/\*\*/g, '')
			.split(/(?<=\.)\s/)[0]
			.trim(),
	)
}

/**
 * The map of an app.
 * @param {string} app
 * @returns {{ app: string, from: string, features: { name: string, files: { file: string, tests: string[] }[], tests: string[] }[], unreached: string[], notTested: { from: string, items: string[] } | null, tests: number }}
 */
export function mapOf(app) {
	const all = listFiles(app).filter((f) => !isKept(f) && !f.split('/').some((part) => FIXTURES.includes(part)))
	const code = all.filter(isCode)
	const tests = all.filter(isAnyTest)
	const sources = all.filter((f) => (isCode(f) || isOther(f)) && !isTestSide(f))
	const graph = importGraph(app, code)

	// Which tests reach each source, and which aim at it : import it or name it themselves.
	const reachedBy = {}
	const aimedBy = {}
	for (const file of sources) {
		reachedBy[file] = []
		aimedBy[file] = []
	}
	for (const test of tests) {
		const text = read(app, test)
		const named = sources.filter(
			(f) => text.includes(f) || new RegExp(`['"\`/]${escape(path.posix.basename(f))}['"\`]`).test(text),
		)
		for (const file of [...named, ...(graph.imports[test] ?? [])])
			if (!aimedBy[file]?.includes(test)) aimedBy[file]?.push(test)
		for (const file in reached(graph.imports, [test, ...named])) reachedBy[file]?.push(test)
	}

	const groups = featuresOf(app, sources, tests, reachedBy)
	const features = []
	for (const name in groups.files) {
		const files = groups.files[name].map((file) => ({ file, tests: reachedBy[file] }))
		const own = tests.filter((t) => testFolder(t) === name)
		const reaching = [...new Set(groups.files[name].flatMap((f) => aimedBy[f]))]
		features.push({ name, files, tests: own.length > 0 ? own : reaching })
	}
	let notTested = null
	for (const page of TESTING) {
		const text = read(app, page)
		if (text !== '') {
			notTested = { from: page, items: notTestedOf(text) }
			break
		}
	}
	return {
		app,
		from: groups.from,
		features,
		unreached: sources.filter((f) => reachedBy[f].length === 0),
		notTested,
		tests: tests.length,
	}
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The features and their files : from the map, else the test folders, else the top folders.
 * @param {string} app
 * @param {string[]} sources
 * @param {string[]} tests
 * @param {Record<string, string[]>} reachedBy
 * @returns {{ from: string, files: Record<string, string[]> }}
 */
function featuresOf(app, sources, tests, reachedBy) {
	const text = read(app, MAP)
	if (text !== '') {
		const map = JSON.parse(text)
		const entries = { ...map.features, ...(map.shared ? { shared: map.shared } : {}) }
		const files = {}
		const owned = {}
		for (const name in entries) {
			const own = entries[name].files ?? []
			files[name] = sources.filter((f) =>
				own.some((entry) => (entry.endsWith('/') ? f.startsWith(entry) : f === entry)),
			)
			for (const f of files[name]) owned[f] = true
		}
		const rest = sources.filter((f) => !owned[f])
		if (rest.length > 0) files['(hors carte)'] = rest
		return { from: MAP, files }
	}
	const folders = [...new Set(tests.map(testFolder).filter((f) => f !== null))]
	if (folders.length > 0) {
		const files = {}
		const owned = {}
		for (const folder of folders) {
			files[folder] = sources.filter((f) => reachedBy[f].some((t) => testFolder(t) === folder))
			for (const f of files[folder]) owned[f] = true
		}
		const rest = sources.filter((f) => !owned[f])
		if (rest.length > 0) files['(aucun dossier de test)'] = rest
		return { from: 'test/<dossier>/', files }
	}
	const files = {}
	for (const f of sources) (files[f.includes('/') ? f.split('/')[0] : '(racine)'] ??= []).push(f)
	return { from: 'dossiers du code', files }
}

/**
 * The map as one screen of text : the bars, then the files no test reaches, then the « not tested » page.
 * @param {ReturnType<typeof mapOf>} map
 * @param {number} width
 * @returns {string}
 */
export function renderMap(map, width) {
	const name = projectOf(map.app)
	const pad = Math.max(...map.features.map((f) => f.name.length), 8)
	const out = [
		`${name} — ce qui est testé, par fonctionnalité (d’après ${map.from}) · ${map.tests} fichiers de test`,
		'',
	]
	for (const feature of map.features) {
		const total = feature.files.length
		const hit = feature.files.filter((f) => f.tests.length > 0).length
		const full = total === 0 ? 0 : Math.round((hit / total) * BAR)
		if (total === 0) {
			out.push(`${feature.name.padEnd(pad)}  ${' '.repeat(BAR)}  aucun fichier de code (pages, données)`)
			continue
		}
		out.push(
			`${feature.name.padEnd(pad)}  ${'█'.repeat(full)}${'░'.repeat(BAR - full)}  ${String(hit).padStart(3)}/${String(total).padEnd(3)} fichiers atteints · ${feature.tests.length} fichiers de test`,
		)
	}
	out.push('', `pas atteints par un test (${map.unreached.length}) :`)
	if (map.unreached.length === 0) out.push('  aucun')
	for (const feature of map.features) {
		const missing = feature.files.filter((f) => f.tests.length === 0).map((f) => f.file)
		if (missing.length > 0) out.push(cut(`  ${feature.name.padEnd(pad)}  ${missing.join(', ')}`, width))
	}
	if (map.notTested !== null) {
		out.push('', `dit « non testé » (${map.notTested.from}) :`)
		for (const item of map.notTested.items) out.push(cut(`  - ${item}`, width))
		if (map.notTested.items.length === 0) out.push('  (la page n’a pas de partie « Not tested » / « Non testé »)')
	}
	return `${out.join('\n')}\n`
}

const cut = (line, width) => (line.length > width ? `${line.slice(0, width - 1)}…` : line)
