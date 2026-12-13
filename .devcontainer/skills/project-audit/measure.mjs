// The six axes of an audit — Rules, Gate, Docs, Layout, Tests, Plans — each
// line a number with where it was read. The Gate axis is the rule kit's own
// `--all` run from outside the app ; nothing is installed or written in it.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	git,
	importGraph,
	isCode,
	isKept,
	KEPT,
	isTest,
	isTestSide,
	lastChanged,
	lineCount,
	listFiles,
	read,
	reached,
} from './tree.mjs'

export const RULE_GATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../rule-gate/rule-gate.mjs')
export const RECAPS = '/workspace/notes/recaps'
const STYLE_FILES =
	/(^|\/)(\.prettierrc[^/]*|prettier\.config\.[^/]+|\.editorconfig|biome\.jsonc?|\.eslintrc[^/]*|eslint\.config\.[^/]+|\.stylelintrc[^/]*)$/
const AGENT_RULES = /(^|\/)(CLAUDE\.md|\.claude\/rules\/[^/]+\.md|LESSONS\.md)$/
const RULE_NAMED = /docs\/dev\/rules|\.prettierrc|\.editorconfig|eslint|code-style\.md|CLAUDE-dev|LESSONS\.md/i
const KIND_NAMES = ['utils', 'util', 'helpers', 'helper', 'common', 'shared', 'misc', 'lib']
const AGREED_TOP = ['src', 'tests', 'docs', 'tools', 'public', 'assets']
const NOT_TESTED = /not tested|non test[ée]|pas test[ée]/i
const SMALL = 30
const COPY = /^backup|snapshot$/i
const RUNNER_FLAGS = /(?:^|\s)(--(?:loader|env-file)(?:[= ]\S+)?|--experimental-[\w-]+(?:=\S+)?)/g
const DOC_SET = [
	['README.md', 'what the app is, how to run and test it'],
	['docs/STACK.md', 'the stack, exempt from the cap'],
	['docs/STACK.fr.md', 'the stack in French, exempt'],
	['docs/WHERE.md', 'where is what'],
	['docs/DATA.md', 'the stored model'],
	['docs/TESTING.md', 'what is tested at which layer'],
	['docs/dev/rules', 'the rules the gate checks'],
	['docs/history', 'what was tried and dropped'],
]

/**
 * One measured line
 * @typedef {{ what: string, value: string, source: string }} Row
 * @typedef {{ name: string, rows: Row[] }} Axis
 */

/**
 * Runs the kit's gate on the whole app from outside, with the skill's copy
 * @param {string} app
 * @returns {{ code: number, command: string, json: object | null }}
 */
export function runGate(app) {
	const command = `node ${RULE_GATE} check ${app} --all --json`
	const run = spawnSync(process.execPath, [RULE_GATE, 'check', app, '--all', '--json'], {
		encoding: 'utf8',
		maxBuffer: 256 << 20,
	})
	const out = run.stdout ?? ''
	let json = null
	try {
		json = JSON.parse(out.slice(out.indexOf('{')))
	} catch {
		json = null
	}
	return { code: run.status ?? 2, command, json }
}

/**
 * Counts by key, as an object
 * @param {string[]} keys
 * @returns {Object<string, number>}
 */
function tally(keys) {
	const out = {}
	for (const k of keys) out[k] = (out[k] ?? 0) + 1
	return out
}

/**
 * The first folder of a relative path, or `.` for a top-level file
 * @param {string} rel
 * @returns {string}
 */
function top(rel) {
	const at = rel.indexOf('/')
	return at < 0 ? '.' : rel.slice(0, at)
}

/**
 * The rows of one STATUS.md table : its status cells
 * @param {string} text
 * @returns {string[]}
 */
export function statusCells(text) {
	const cells = []
	let column = -1
	for (const line of text.split('\n')) {
		if (!line.startsWith('|')) {
			column = -1
			continue
		}
		const parts = line.split('|').map((c) => c.trim())
		const named = parts.findIndex((c) => /^status$/i.test(c))
		if (named > 0) column = named
		else if (column > 0 && !/^-+$/.test(parts[1] ?? '')) cells.push(parts[column] ?? '')
	}
	return cells
}

/**
 * Each code file's lines, its `;` line ends and its indentation
 * @param {string} app
 * @param {string[]} code
 * @returns {Object<string, { lines: number, semi: number, tab: number, spaces: number }>}
 */
function codeStats(app, code) {
	const out = {}
	for (const f of code) {
		const text = read(app, f)
		const lines = text.split('\n')
		out[f] = {
			lines: lineCount(text),
			semi: lines.filter((l) => /;\s*$/.test(l)).length,
			tab: lines.filter((l) => l.startsWith('\t')).length,
			spaces: lines.filter((l) => l.startsWith('  ')).length,
		}
	}
	return out
}

/**
 * Lines ending with `;` over a group of files, as a sentence
 * @param {string[]} files
 * @param {Object<string, { semi: number }>} stats
 * @returns {string}
 */
function semiLine(files, stats) {
	const lines = files.reduce((n, f) => n + stats[f].semi, 0)
	const touched = files.filter((f) => stats[f].semi > 0).length
	return `${lines} lines end with \`;\`, in ${touched} of ${files.length} files`
}

/**
 * The Rules axis : is the style written in a file the app ships, and is it named to the sessions
 * @param {object} ctx
 * @returns {Axis}
 */
function rulesAxis({ files, code, live, stats, prompts, plans }) {
	const style = files.filter((f) => STYLE_FILES.test(f))
	const agent = files.filter((f) => AGENT_RULES.test(f))
	const rulesDir = files.filter((f) => f.startsWith('docs/dev/rules/'))
	const rows = [
		{
			what: 'Format or lint config shipped',
			value: style.length ? `${style.length} : ${style.join(', ')}` : '0',
			source: `the app's files matching \`${STYLE_FILES.source}\``,
		},
		{
			what: 'Rule pages (`docs/dev/rules/`)',
			value: String(rulesDir.length),
			source: "the app's files under docs/dev/rules/",
		},
		{
			what: 'Agent rule files (CLAUDE.md, .claude/rules, LESSONS.md)',
			value: agent.length ? `${agent.length} : ${agent.join(', ')}` : '0',
			source: "the app's files",
		},
	]
	const groups = {}
	for (const f of code) {
		const t = top(f)
		;(groups[t] ??= []).push(f)
		const src = `${t}/src/`
		if (f.startsWith(src)) (groups[`${t}/src`] ??= []).push(f)
	}
	rows.push({
		what: 'Code style in use, whole app',
		value: semiLine(code, stats),
		source: '`/;\\s*$/` over every code file (`.js .mjs .cjs .ts .svelte .vue …`)',
	})
	rows.push({
		what: `Code style in use, live code (${KEPT.join(', ')} out)`,
		value: semiLine(live, stats),
		source: 'same count, the kept folders out',
	})
	const sorted = Object.keys(groups).sort()
	for (const g of sorted)
		rows.push({ what: `  … in \`${g}/\``, value: semiLine(groups[g], stats), source: 'same count, this folder' })
	/** Indented lines of a group of files, tab / two spaces */
	const indent = (fs) => `${fs.reduce((n, f) => n + stats[f].tab, 0)} / ${fs.reduce((n, f) => n + stats[f].spaces, 0)}`
	rows.push({
		what: 'Indented lines : tab / two spaces',
		value: indent(code),
		source: 'line starts over every code file',
	})
	rows.push({
		what: 'Indented lines by folder : tab / two spaces',
		value: sorted
			.filter((g) => !g.endsWith('/src'))
			.map((g) => `${g} ${indent(groups[g])}`)
			.join(' · '),
		source: 'same count, by top-level folder',
	})
	const named = prompts.filter((p) => RULE_NAMED.test(read('/', p)))
	rows.push({
		what: 'Session prompts naming a rule or style file',
		value: plans ? `${named.length} of ${prompts.length}` : 'no plans folder',
		source: plans ? `\`${plans}/**/sessions/*.md\`, pattern \`${RULE_NAMED.source}\`` : '—',
	})
	return { name: 'Rules', rows }
}

/**
 * The Gate axis : the kit's `--all` verdict, step by step and rule by rule
 * @param {object} ctx
 * @returns {Axis}
 */
function gateAxis({ gate, code }) {
	const source = `\`${gate.command}\` (exit ${gate.code})`
	if (!gate.json) return { name: 'Gate', rows: [{ what: 'Gate', value: `not measured (exit ${gate.code})`, source }] }
	const { verdict, totals, steps } = gate.json
	const rows = [
		{ what: 'Verdict', value: `${verdict} — ${totals.errors} errors · ${totals.warnings} warnings`, source },
	]
	/** How many entries of a list of files sit in kept folders, as a suffix */
	const kept = (fs, unit) => {
		const n = fs.filter(isKept).length
		return n ? `, ${n} ${unit} in kept folders` : ''
	}
	const format = steps.format
	if (format)
		rows.push({
			what: 'Format (Prettier, check mode)',
			value: `${format.unformatted?.length ?? 0} of ${format.checked ?? 0} files not in the kit's format (prettier ${format.prettier ?? '?'})${kept(format.unformatted ?? [], 'files')}`,
			source: 'steps.format of the run above — `format.mjs --all`, no `--write`',
		})
	const style = steps.style
	if (style) {
		const byRule = tally((style.breaches ?? []).map((b) => b.rule))
		for (const rule of Object.keys(byRule).sort((a, b) => byRule[b] - byRule[a])) {
			const hits = style.breaches.filter((b) => b.rule === rule).map((b) => b.file)
			rows.push({
				what: `Style \`${rule}\``,
				value: `${byRule[rule]} breaches in ${new Set(hits).size} files${kept(hits, 'breaches')}${kept([...new Set(hits)], 'files')}`,
				source: 'steps.style.breaches',
			})
		}
		rows.push({
			what: 'Waivers (`gate-ignore`)',
			value: String(style.exceptions?.length ?? 0),
			source: 'steps.style.exceptions',
		})
	}
	const refs = steps['doc refs']
	if (refs)
		rows.push({
			what: 'Doc refs',
			value: `${refs.failures?.length ?? 0} refused, of ${refs.refs ?? 0} references and ${refs.links ?? 0} links in ${refs.pages ?? 0} pages`,
			source: 'steps["doc refs"]',
		})
	const tests = steps.tests
	if (tests)
		rows.push({
			what: 'Tests (node:test, whole suite)',
			value: `${tests.totals.pass} pass · ${tests.totals.fail} fail · ${tests.totals.skip} skip${tests.totals.ms === undefined ? '' : ` · ${(tests.totals.ms / 1000).toFixed(1)} s wall`}`,
			source: 'steps.tests.totals',
		})
	const unjudged = code.filter((f) => /\.(svelte|vue)$/.test(f)).length
	rows.push({
		what: '`.svelte` / `.vue` files the core does not judge',
		value: String(unjudged),
		source: "the app's code files ; the kit has no stack pack for them",
	})
	return { name: 'Gate', rows }
}

/**
 * The Docs axis : the doc set of the maintainability defaults, and dead references
 * @param {object} ctx
 * @returns {Axis}
 */
function docsAxis({ app, files, gate }) {
	const rows = []
	for (const [doc, role] of DOC_SET) {
		const isDir = files.some((f) => f.startsWith(`${doc}/`))
		const isFile = files.includes(doc)
		let value = 'absent'
		if (isDir) value = `present, ${files.filter((f) => f.startsWith(`${doc}/`)).length} files`
		else if (isFile) {
			const lines = lineCount(read(app, doc))
			const exempt = doc.startsWith('docs/STACK')
			value = `${lines} lines${exempt ? ' (exempt)' : lines > 200 ? ` — ${lines - 200} over the 200 cap` : ''}`
		}
		rows.push({ what: `\`${doc}\` — ${role}`, value, source: isFile ? doc : "the app's files" })
	}
	const packages = files.filter((f) => path.posix.basename(f) === 'package.json').map((f) => path.posix.dirname(f))
	const pages = files.filter(
		(f) =>
			f.endsWith('.md') &&
			(f.startsWith('docs/') ||
				!f.includes('/') ||
				(path.posix.basename(f) === 'README.md' && packages.includes(path.posix.dirname(f)))),
	)
	const over = pages.filter((f) => !/STACK(\.fr)?\.md$/.test(f) && lineCount(read(app, f)) > 200)
	const withFiles = pages.filter((f) => /^## Files\s*$/m.test(read(app, f)))
	rows.push({
		what: 'Pages (top level, `docs/`, each package README)',
		value: String(pages.length),
		source: "the app's `.md` files",
	})
	rows.push({
		what: 'Pages over 200 lines (STACK exempt)',
		value: over.length ? `${over.length} : ${over.join(', ')}` : '0',
		source: '`wc -l` of each page',
	})
	rows.push({
		what: 'Pages opening with a `## Files` list',
		value: `${withFiles.length} of ${pages.length}`,
		source: '`/^## Files$/m` in each page',
	})
	const refs = gate.json?.steps?.['doc refs']
	rows.push({
		what: 'Dead references and links',
		value: refs ? `${refs.failures.length} of ${refs.refs + refs.links}` : 'not measured',
		source: 'the Gate axis, steps["doc refs"]',
	})
	return { name: 'Docs', rows }
}

/**
 * The Layout axis : files per folder, the largest, kind-named folders, single consumers
 * @param {object} ctx
 * @returns {Axis}
 */
function layoutAxis({ files, code, live, stats, graph }) {
	const rows = []
	const perTop = tally(files.map(top))
	const tops = Object.keys(perTop).sort((a, b) => perTop[b] - perTop[a])
	rows.push({
		what: 'Files per top-level folder',
		value: tops.map((t) => `${t} ${perTop[t]}`).join(' · '),
		source: "the app's file list : `git ls-files --cached --others --exclude-standard`, else a walk",
	})
	const folders = tally(files.map((f) => path.posix.dirname(f)))
	const busiest = Object.keys(folders)
		.sort((a, b) => folders[b] - folders[a])
		.slice(0, 5)
	rows.push({
		what: 'Folders with the most files (direct)',
		value: busiest.map((d) => `${d}/ ${folders[d]}`).join(' · '),
		source: 'same list, by folder',
	})
	const keptCode = code.filter(isKept)
	if (keptCode.length) {
		const roots = []
		for (const f of keptCode) {
			const parts = f.split('/')
			const root = parts.slice(0, parts.findIndex((p) => KEPT.includes(p)) + 1).join('/')
			if (!roots.includes(root)) roots.push(root)
		}
		rows.push({
			what: 'Kept code (archive, vendored) — out of the live counts',
			value: `${keptCode.length} files, ${keptCode.reduce((n, f) => n + stats[f].lines, 0)} lines : ${roots.join(', ')}`,
			source: `code files under a folder named ${KEPT.join(', ')}`,
		})
	}
	const largest = [...live].sort((a, b) => stats[b].lines - stats[a].lines).slice(0, 5)
	rows.push({
		what: 'Largest code files (lines)',
		value: largest.map((f) => `${f} ${stats[f].lines}`).join(' · '),
		source: 'line count of each live code file',
	})
	const kind = Object.keys(folders).filter((d) => d.split('/').some((p) => KIND_NAMES.includes(p)))
	rows.push({
		what: 'Folders named for a kind of code',
		value: kind.length ? `${kind.length} : ${kind.join(', ')}` : '0',
		source: `folder names in ${KIND_NAMES.join(', ')}`,
	})
	const outside = tops.filter((t) => t !== '.' && !AGREED_TOP.includes(t))
	rows.push({
		what: 'Top-level folders outside the default tree',
		value: outside.length ? `${outside.length} : ${outside.join(', ')}` : '0',
		source: `default tree ${AGREED_TOP.join(', ')}`,
	})
	const single = live.filter((f) => {
		const users = graph.importers[f].filter((u) => !isTestSide(u))
		return !isTestSide(f) && users.length === 1 && stats[f].lines <= SMALL
	})
	rows.push({
		what: `Single-consumer files of ${SMALL} lines or less`,
		value: single.length ? `${single.length} : ${single.slice(0, 8).join(', ')}${single.length > 8 ? ' …' : ''}` : '0',
		source: 'relative imports of every code file (one non-test importer)',
	})
	return { name: 'Layout', rows }
}

/**
 * The Tests axis : layers, counts, time, what no test reaches, « not tested » stated
 * @param {object} ctx
 * @returns {Axis}
 */
function testsAxis({ app, files, code, live, gate, packages, byImport, unreached }) {
	const rows = []
	const tests = live.filter(isTest)
	const perTop = tally(tests.map(top))
	rows.push({
		what: 'Test files (`*.test.*`, `*.spec.*`)',
		value: `${tests.length} : ${Object.keys(perTop)
			.map((t) => `${t} ${perTop[t]}`)
			.join(' · ')}`,
		source: "the app's code files",
	})
	const skips = []
	for (const pkg of packages) {
		let scripts = {}
		try {
			scripts = JSON.parse(read(app, pkg)).scripts ?? {}
		} catch {
			scripts = {}
		}
		const script = scripts.test
		rows.push({ what: `\`test\` script of ${pkg}`, value: script ? `\`${script}\`` : 'none', source: pkg })
		const said = [...(script ?? '').matchAll(RUNNER_FLAGS)].map((m) => m[1].trim())
		if (scripts.pretest) said.unshift(`pretest \`${scripts.pretest}\``)
		if (said.length) skips.push(`${pkg} (${said.join(' ; ')})`)
	}
	rows.push({
		what: "Test setup the kit's runner skips (pretest, node flags)",
		value: skips.length ? `${skips.length} : ${skips.join(' · ')}` : '0',
		source:
			"each package's `scripts.test` and `scripts.pretest` ; the kit runs the files with `node:test` `run()` and passes `--import` / `--require`, no other flag",
	})
	const run = gate.json?.steps?.tests
	if (run) {
		for (const id of Object.keys(run.layers)) {
			const l = run.layers[id]
			rows.push({
				what: `Layer ${id} ${l.title}`,
				value: l.absent
					? 'absent'
					: `${l.files.length} files · ${l.pass} pass · ${l.fail} fail · ${l.skip} skip · ${(l.ms / 1000).toFixed(1)} s summed over test files`,
				source: 'Gate axis, steps.tests.layers',
			})
		}
		for (const f of run.failures ?? [])
			rows.push({
				what: `Failure \`${f.file}\``,
				value: f.message.split('\n')[0].slice(0, 160),
				source: 'steps.tests.failures',
			})
	}
	const sources = live.filter((f) => !isTestSide(f))
	const byTop = tally(unreached.map(top))
	rows.push({
		what: 'Code files no test imports (transitively)',
		value: `${byImport.length} of ${sources.length}`,
		source: 'relative imports from every test file',
	})
	rows.push({
		what: 'Code files no test reaches, by import or by file name',
		value: `${unreached.length} of ${sources.length} : ${Object.keys(byTop)
			.map((t) => `${t} ${byTop[t]}`)
			.join(' · ')}`,
		source:
			'the above, less the files a test names in its text (a loader compiling `X.svelte` by name) and what they import',
	})
	const testing = files.includes('docs/TESTING.md')
	rows.push({ what: '`docs/TESTING.md`', value: testing ? 'present' : 'absent', source: "the app's files" })
	const pages = files.filter((f) => f.endsWith('.md') && !f.includes('node_modules'))
	const stated = pages.filter((f) => NOT_TESTED.test(read(app, f)))
	rows.push({
		what: '« Not tested » stated',
		value: stated.length ? `${stated.length} pages : ${stated.slice(0, 5).join(', ')}` : '0 pages',
		source: `\`${NOT_TESTED.source}\` over the app's \`.md\``,
	})
	return { name: 'Tests', rows }
}

/**
 * The Plans axis : open rows, missing recaps, host steps pending
 * @param {object} ctx
 * @returns {Axis}
 */
function plansAxis({ plans, recaps }) {
	if (!plans)
		return { name: 'Plans', rows: [{ what: 'Plans folder', value: 'none given or found', source: '--plans' }] }
	const rows = []
	const all = listFiles(plans, false)
	const skip = read(recaps, 'skip.txt')
		.split('\n')
		.map((l) => l.trim())
	const statuses = all.filter((f) => path.posix.basename(f) === 'STATUS.md')
	const copies = statuses.filter((f) =>
		path.posix
			.dirname(f)
			.split('/')
			.some((p) => COPY.test(p)),
	)
	for (const status of statuses.filter((f) => !copies.includes(f))) {
		const dir = path.posix.dirname(status)
		const cells = statusCells(read(plans, status))
		/** The rows whose status holds one mark */
		const count = (mark) => cells.filter((c) => c.includes(mark)).length
		const open = count('🚧') + count('📋') + count('⚠')
		const name = path.posix.basename(dir === '.' ? plans : dir)
		let recap = 'not finished'
		if (!open)
			recap = fs.existsSync(path.join(recaps, name))
				? 'recap written'
				: skip.includes(name)
					? 'recap skipped (skip.txt)'
					: 'recap MISSING'
		rows.push({
			what: `\`${dir}\``,
			value: `${cells.length} rows : ${count('✅')} ✅ · ${count('🚧')} 🚧 · ${count('📋')} 📋 · ${count('⚠')} ⚠ — ${recap}`,
			source: `${status} (status column) ; ${recaps}/${name}`,
		})
	}
	if (copies.length)
		rows.push({
			what: 'Copies not counted (a folder named backup… or …snapshot)',
			value: `${copies.length} : ${copies.join(', ')}`,
			source: `STATUS.md under a folder matching \`${COPY.source}\``,
		})
	const firsts = []
	for (const f of all) if (f.includes('/') && !firsts.includes(f.split('/')[0])) firsts.push(f.split('/')[0])
	const untracked = firsts.filter((d) => !statuses.some((s) => s.startsWith(`${d}/`)))
	rows.push({
		what: 'Plan folders with no STATUS.md',
		value: untracked.length ? `${untracked.length} : ${untracked.join(', ')}` : '0',
		source: 'first-level folders of the plans folder holding files, none of them a STATUS.md',
	})
	const hosts = all.filter((f) => /(^|\/)(HOST-STEPS|HOST-CHECKS|POST-REBOOT)\.md$/.test(f))
	if (!hosts.length)
		rows.push({
			what: 'Host step files',
			value: '0',
			source: 'HOST-STEPS.md, HOST-CHECKS.md, POST-REBOOT.md in the plans folder',
		})
	for (const host of hosts) {
		const text = read(plans, host)
		const rowsOf = text.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l))
		const pending = rowsOf.filter((l) => !/✅|\bdone\b/i.test(l))
		const boxes = (text.match(/^\s*- \[ \]/gm) ?? []).length
		rows.push({
			what: `Host steps \`${host}\``,
			value: `${pending.length} of ${rowsOf.length} pending${boxes ? `, ${boxes} unticked boxes` : ''}`,
			source: `${host} (numbered rows without ✅ / done)`,
		})
	}
	return { name: 'Plans', rows }
}

/**
 * Measures an app on the six axes
 * @param {string} app
 * @param {{ plans?: string | null, recaps?: string, gate?: { code: number, command: string, json: object | null } }} [options]
 * @returns {{ app: string, head: string | null, axes: Axis[], facts: object }}
 */
export function measure(app, options = {}) {
	const root = path.resolve(app)
	const guess = path.join('/workspace/plans', path.basename(root))
	const plans = options.plans === undefined ? (fs.existsSync(guess) ? guess : null) : options.plans
	const recaps = options.recaps ?? RECAPS
	const files = listFiles(root)
	const code = files.filter(isCode)
	const live = code.filter((f) => !isKept(f))
	const stats = codeStats(root, code)
	const graph = importGraph(root, code)
	const gate = options.gate ?? runGate(root)
	const prompts = plans
		? listFiles(plans, false)
				.filter((f) => /(^|\/)sessions\/[^/]+\.md$/.test(f))
				.filter(
					(f) =>
						!path.posix
							.dirname(f)
							.split('/')
							.some((p) => COPY.test(p)),
				)
				.map((f) => path.join(plans, f))
		: []
	const packages = files.filter((f) => path.posix.basename(f) === 'package.json')
	const tests = live.filter(isTest)
	const sources = live.filter((f) => !isTestSide(f))
	const byImport = sources.filter((f) => !reached(graph.imports, tests)[f])
	const testText = tests.map((f) => read(root, f)).join('\n')
	const named = sources.filter((f) => testText.includes(path.posix.basename(f)))
	const seen = reached(graph.imports, [...tests, ...named])
	const unreached = sources.filter((f) => !seen[f])
	const ctx = {
		app: root,
		files,
		code,
		live,
		stats,
		graph,
		gate,
		prompts,
		plans,
		recaps,
		packages,
		byImport,
		unreached,
	}
	const axes = [rulesAxis(ctx), gateAxis(ctx), docsAxis(ctx), layoutAxis(ctx), testsAxis(ctx), plansAxis(ctx)]
	const head = git(root, ['rev-parse', 'HEAD'])?.trim() ?? null
	const changed = lastChanged(root)
	const lines = {}
	for (const f of live) lines[f] = stats[f].lines
	const importers = {}
	for (const f of live) importers[f] = graph.importers[f].length
	return {
		app: root,
		head,
		axes,
		facts: { files, lines, importers, changed, unreached, gate },
	}
}

/**
 * The measures as a Markdown page : one table per axis
 * @param {{ app: string, head: string | null, axes: Axis[] }} result
 * @returns {string}
 */
export function toMarkdown({ app, head, axes }) {
	/** One table cell : no pipe, no line break */
	const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
	const out = [
		`# Measures — ${path.basename(app)}`,
		'',
		`App \`${app}\` at \`${head ?? 'no git'}\`, measured ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by \`project-audit.mjs measure\`.`,
		'',
	]
	for (const axis of axes) {
		out.push(`## ${axis.name}`, '', '| What | Value | Source |', '|---|---|---|')
		for (const r of axis.rows) out.push(`| ${cell(r.what)} | ${cell(r.value)} | ${cell(r.source)} |`)
		out.push('')
	}
	return out.join('\n')
}
