#!/usr/bin/env node
// The test runner : the app's tests through `node:test`, by layer, either all
// of them or the ones a change reaches.
//
//   run-tests.mjs --changed <ref>   the tests a change since <ref> reaches
//   run-tests.mjs --staged          the tests the next commit reaches
//   run-tests.mjs --release <ref>   the whole suite or the scoped one, by rule
//   run-tests.mjs --all             the whole suite
//
// A test file is `*.test.*` or `*.spec.*`. A file that fails to load counts as
// failed, and a run where no test ran is a failure, never a pass.
//
// Exit 0 every test passed, 1 a test failed or none ran, 2 the run could not start.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { run } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { changedFiles, fail, git, isTest, kindOf, loadConfig, normalise, parseArgs, saveReport } from './files.mjs'
import { buildGraph, dependantsOf } from './graph.mjs'

const PROGRAM = 'run-tests.mjs'

// The test view's node adapter, when the tool is installed : a run then also shows in
// `wtf test watch`. `TEST_VIEW_ADAPTER` points elsewhere ; empty turns it off.
const VIEW_ADAPTER = '/workspace/.devcontainer/skills/test-view/adapters/node.mjs'

const HELP = `run-tests.mjs <--changed <ref> | --staged | --release <ref> | --all> [--json] [--config <file>]

  --changed <ref>   Run the tests a change since <ref> reaches : the changed test
                    files, the tests that import a changed file (directly or
                    through other files), the tests a config \`map\` line ties to
                    a changed path. Prints what it chose, why, and what it left out.
  --staged          The same, for what the next commit holds.
  --release <ref>   The whole suite when a changed path is \`wide\` in the config,
                    when a changed file is reached by no test, or on the first
                    release (no tag yet) ; else the scoped run. Prints which, and why.
  --all             The whole suite.
  --json            { "totals": { "pass", "fail", "skip" }, "layers", "failures", "selection" }
  --config <file>   Another rules config than the rules.config.mjs beside this file.
  --help
`

// Names kept from Symptems' runner, so the two read the same.
const LAYERS = { L1: 'Unit', L2: 'Integration', L3: 'Screens', L4: 'Browser' }

/**
 * Is `file` the path `entry` or inside it ?
 * @param {string} entry
 * @param {string} file
 * @returns {boolean}
 */
const covers = (entry, file) => {
	const at = normalise(entry)
	return at === '.' || file === at || file.startsWith(`${at}/`)
}

/**
 * The layer of a test file : the first whose folders hold it, else L1.
 * @param {string} file
 * @param {Record<string, string[]>} layers
 * @returns {string}
 */
function layerOf(file, layers) {
	for (const layer in layers) {
		if (layers[layer].some((dir) => covers(dir, file))) return layer
	}
	return 'L1'
}

/**
 * Names a list of paths in a line : three of them at most.
 * @param {string[]} files
 * @returns {string}
 */
function nameFew(files) {
	const shown = files.slice(0, 3).map((file) => `\`${file}\``)
	return files.length > 3 ? `${shown.join(', ')} and ${files.length - 3} more` : shown.join(', ')
}

/**
 * The tests a change reaches, each with why, and the changed sources no test
 * reaches.
 * @param {string[]} suite Every test file
 * @param {object} graph
 * @param {string[]} changed Changed paths on disk
 * @param {string[]} deleted Deleted paths
 * @param {import('./files.mjs').Config} config
 * @returns {{ chosen: Record<string, { why: string, via: string }>, uncovered: string[] }}
 */
function scope(suite, graph, changed, deleted, config) {
	const chosen = {}
	for (const file of changed) {
		if (suite.includes(file)) chosen[file] = { why: 'changed', via: file }
	}
	const reached = dependantsOf(graph, changed, deleted)
	for (const file of suite) {
		if (chosen[file] === undefined && reached[file] !== undefined) chosen[file] = { why: 'imports', via: reached[file] }
	}
	const map = config.tests.map
	const mappedFrom = {}
	for (const from in map) {
		if (!changed.some((file) => covers(from, file))) continue
		mappedFrom[from] = true
		for (const file of suite) {
			if (chosen[file] === undefined && map[from].some((dir) => covers(dir, file)))
				chosen[file] = { why: 'mapped', via: from }
		}
	}
	// A changed source is covered when a test imports it, or a map line names it.
	const uncovered = judged(changed, config).filter((file) => {
		if (isTest(file) || Object.keys(mappedFrom).some((from) => covers(from, file))) return false
		const reach = dependantsOf(graph, [file])
		return !suite.some((test) => reach[test] !== undefined)
	})
	return { chosen, uncovered }
}

/**
 * The changed files a test has to judge : the app's sources and tests. The
 * gate's own programs are left out — they are tested where the kit comes from.
 * @param {string[]} changed
 * @param {import('./files.mjs').Config} config
 * @returns {string[]}
 */
function judged(changed, config) {
	const gate = normalise(path.relative(process.cwd(), path.dirname(fileURLToPath(import.meta.url))))
	return changed.filter((file) => kindOf(file, config) === 'source' && (gate.startsWith('..') || !covers(gate, file)))
}

/**
 * The line that says what a scoped run chose : « 14 of 73 files : 3 changed,
 * 9 import `model/dates.js`, 2 mapped ».
 * @param {Record<string, { why: string, via: string }>} chosen
 * @param {number} total
 * @returns {string}
 */
function scopeLine(chosen, total) {
	const groups = { changed: [], imports: [], mapped: [] }
	for (const file in chosen) groups[chosen[file].why].push(chosen[file].via)
	const parts = []
	const changed = groups.changed.length
	if (changed > 0) parts.push(`${changed} changed`)
	const imports = groups.imports
	if (imports.length > 0) parts.push(`${imports.length} import ${nameFew([...new Set(imports)])}`)
	const mapped = groups.mapped
	if (mapped.length > 0) parts.push(`${mapped.length} mapped from ${nameFew([...new Set(mapped)])}`)
	const count = Object.keys(chosen).length
	return `${count} of ${total} files${parts.length === 0 ? '' : ` : ${parts.join(', ')}`}`
}

/**
 * Decides which files run, and prints nothing : the selection and its lines.
 * @param {Record<string, string | boolean>} args
 * @param {import('./files.mjs').Config} config
 * @returns {object}
 */
function select(args, config) {
	const graph = buildGraph(config)
	const suite = graph.files.filter((file) => isTest(file))
	const total = suite.length
	const all = { files: suite, lines: [`whole suite : ${total} file(s)`], chosen: null, uncovered: [], left: [] }
	if (args.all) return { ...all, mode: 'all', full: true, reason: '--all' }

	const base = args.staged ? null : (args.changed ?? args.release)
	const changed = changedFiles(PROGRAM, base).map(normalise)
	const deleted = changedFiles(PROGRAM, base, 'D').map(normalise)
	const { chosen, uncovered } = scope(suite, graph, changed, deleted, config)
	const files = suite.filter((file) => chosen[file] !== undefined)
	const left = suite.filter((file) => chosen[file] === undefined)
	const scoped = { files, chosen, uncovered, left, changed: [...changed, ...deleted] }

	if (args.release !== undefined) {
		let reason = null
		const wide = [...changed, ...deleted].find((file) => config.tests.wide.some((entry) => covers(entry, file)))
		const prefix = config.tests.tagPrefix
		const match = prefix === undefined ? [] : ['--match', `${prefix}*`]
		if (git(['describe', '--tags', '--abbrev=0', ...match, 'HEAD']).length === 0) reason = 'first release, no tag yet'
		else if (wide !== undefined) reason = `\`${wide}\` changed`
		else if (uncovered.length > 0) reason = `${nameFew(uncovered)} reached by no test`
		if (reason !== null)
			return {
				...all,
				...scoped,
				files: suite,
				left: [],
				mode: 'release',
				full: true,
				reason,
				lines: [`full suite : yes, ${reason}`],
			}
		const line = `scoped : ${files.length} of ${total} files, no wide path touched`
		return { ...scoped, mode: 'release', full: false, reason: line, lines: [line, scopeLine(chosen, total)] }
	}
	return { ...scoped, mode: args.staged ? 'staged' : 'changed', full: false, lines: [scopeLine(chosen, total)] }
}

/**
 * The first useful line of what a file that failed to load wrote on stderr.
 * @param {string} stderr
 * @returns {string}
 */
function loadError(stderr) {
	const lines = stderr.split('\n').map((line) => line.trim())
	const error = lines.find((line) => /^\w*Error\b|^Error:/.test(line))
	return error ?? lines.find((line) => line !== '') ?? 'the file failed to load'
}

/**
 * The preload flags of a `test` script : `--import <x>`, `--require <x>` and
 * `-r <x>`, each `<x>` that starts with `.` or `/` taken from the package's folder
 * and written from the app's. A bare specifier stays as it is. Other flags are left.
 * @param {unknown} script
 * @param {string} dir The package's folder, relative to the app
 * @returns {string[]}
 */
function preloadsOf(script, dir) {
	if (typeof script !== 'string') return []
	const words = script.split(/\s+/)
	const flags = []
	for (let i = 0; i < words.length; i++) {
		const m = words[i].match(/^(--import|--require|-r)(?:=(.+))?$/)
		if (m === null) continue
		const value = (m[2] ?? words[++i] ?? '').replace(/^(['"])(.*)\1$/, '$2')
		if (value === '') continue
		const flag = m[1] === '-r' ? '--require' : m[1]
		if (/^\.{1,2}\//.test(value)) {
			const joined = path.posix.join(dir, value)
			flags.push(flag, joined.startsWith('../') ? joined : `./${joined}`)
		} else flags.push(flag, value)
	}
	return flags
}

/**
 * The nearest `package.json` above a file, up to the app root : its folder, its
 * `pretest` script and the node flags of its `test` script, or null. A folder
 * is read once per run.
 * @param {string} file
 * @param {Record<string, { dir: string, script: string | null, flags: string[] } | null>} cache By folder
 * @returns {{ dir: string, script: string | null, flags: string[] } | null}
 */
function packageOf(file, cache) {
	let dir = normalise(path.dirname(file))
	const climbed = []
	let found = null
	for (;;) {
		if (cache[dir] !== undefined) {
			found = cache[dir]
			break
		}
		climbed.push(dir)
		const at = path.resolve(dir, 'package.json')
		if (fs.existsSync(at)) {
			let scripts
			try {
				scripts = JSON.parse(fs.readFileSync(at, 'utf8')).scripts
			} catch {
				// An unreadable package.json names nothing.
			}
			const pretest = scripts?.pretest
			found = { dir, script: typeof pretest === 'string' ? pretest : null, flags: preloadsOf(scripts?.test, dir) }
			break
		}
		if (dir === '.') break
		dir = normalise(path.dirname(dir))
	}
	for (const folder of climbed) cache[folder] = found
	return found
}

/**
 * The `pretest` of the nearest `package.json` above a file : the folder and the
 * script, or null.
 * @param {string} file
 * @param {Record<string, object | null>} cache
 * @returns {{ dir: string, script: string } | null}
 */
function pretestOf(file, cache) {
	const found = packageOf(file, cache)
	return found?.script == null ? null : { dir: found.dir, script: found.script }
}

/**
 * The line that names a `pretest` the runner does not run.
 * @param {{ dir: string, script: string }} pretest
 * @returns {string}
 */
function pretestLine({ dir, script }) {
	const prefix = dir === '.' ? '' : ` --prefix ${dir}`
	return `\`${dir === '.' ? '' : `${dir}/`}package.json\` has a \`pretest\` (\`${script}\`) that the runner does not run : run \`npm run pretest${prefix}\` once, then rerun the gate`
}

/**
 * The first frame of a stack that sits in the app, as `file:line`.
 * @param {string | undefined} stack
 * @returns {string | null}
 */
function locate(stack) {
	const cwd = process.cwd()
	for (const line of (stack ?? '').split('\n')) {
		const m = line.match(/(?:file:\/\/)?(\/[^\s():]+):(\d+):\d+/)
		if (m !== null && m[1].startsWith(`${cwd}/`) && !m[1].includes('/node_modules/'))
			return `${path.relative(cwd, m[1])}:${m[2]}`
	}
	return null
}

/**
 * Opens a feed into the test view, or null when the tool is not there or fails to load. The
 * view's own live line is dropped : the gate's report is the only thing printed.
 * @returns {Promise<{ push(event: object): void, finish(): object } | null>}
 */
async function openView() {
	const file = process.env.TEST_VIEW_ADAPTER ?? VIEW_ADAPTER
	if (file === '' || !fs.existsSync(file)) return null
	try {
		const { createFeed } = await import(pathToFileURL(file).href)
		return createFeed({ out: { write() {}, isTTY: false } })
	} catch {
		return null
	}
}

/**
 * Runs the files with `node:test` and counts by layer : a suite is not a test,
 * a parent failing only through a child is no second failure, a file with no
 * test adds nothing. A layer's time sums its tests ; `wall` is the run's.
 * @param {string[]} files
 * @param {import('./files.mjs').Config} config
 * @returns {Promise<{ layers: Record<string, object>, failures: object[], groups: object[], wall: number }>}
 */
async function runFiles(files, config) {
	const cwd = process.cwd()
	const layers = {}
	for (const layer in LAYERS) layers[layer] = { short: layer, title: LAYERS[layer], pass: 0, fail: 0, skip: 0, ms: 0 }
	const failures = []
	const stderr = {}
	const packages = {}
	if (files.length === 0) return { layers, failures, groups: [], wall: 0 }
	const start = Date.now()
	// Set when this program runs inside a test : its own run would report to that
	// test's runner instead of here.
	delete process.env.NODE_TEST_CONTEXT
	// A hook's `GIT_DIR` or `GIT_INDEX_FILE` would point a test's git at the
	// repository being committed. `GIT_OPTIONAL_LOCKS` only keeps an index unwritten.
	for (const key in process.env) {
		if (key.startsWith('GIT_') && key !== 'GIT_OPTIONAL_LOCKS') delete process.env[key]
	}

	// One feed for every group : the view sees one run. A failing view is dropped, never the gate.
	let view = await openView()

	// One run per set of preload flags : a file takes those of its own package.
	const byFlags = {}
	for (const file of files) {
		const flags = packageOf(file, packages)?.flags ?? []
		const key = flags.join(' ')
		;(byFlags[key] ??= { dir: packageOf(file, packages)?.dir ?? '.', flags, files: [] }).files.push(file)
	}
	const groups = Object.values(byFlags)
	for (const { flags, files: chosen } of groups) {
		const stream = run({
			files: chosen.map((file) => path.resolve(file)),
			concurrency: Math.max(1, os.availableParallelism() - 1),
			...(flags.length === 0 ? {} : { execArgv: flags }),
		})
		for await (const event of stream) {
			try {
				view?.push(event)
			} catch {
				view = null
			}
			const data = event.data
			const abs = data.file
			if (abs === undefined) continue
			const file = path.relative(cwd, abs)
			if (event.type === 'test:stderr') {
				stderr[file] = (stderr[file] ?? '') + data.message
				continue
			}
			if (event.type !== 'test:pass' && event.type !== 'test:fail') continue
			const counts = layers[layerOf(file, config.tests.layers)]
			const details = data.details
			const wholeFile = data.nesting === 0 && data.name === abs
			if (data.nesting === 0) counts.ms += details.duration_ms
			if (event.type === 'test:pass') {
				if (wholeFile || details.type === 'suite') continue
				if (data.skip !== undefined || data.todo !== undefined) counts.skip++
				else counts.pass++
				continue
			}
			const error = details.error
			if (error?.failureType === 'subtestsFailed') continue
			counts.fail++
			const cause = error?.cause
			if (wholeFile) {
				const pretest = pretestOf(file, packages)
				failures.push({
					layer: counts.short,
					file,
					name: '(the file failed to load or exited non-zero)',
					message: pretest === null ? loadError(stderr[file] ?? '') : pretestLine(pretest),
					location: null,
					...(pretest === null ? {} : { pretest }),
				})
				continue
			}
			const message = cause instanceof Error ? cause.message : String(cause ?? error?.message ?? 'failed')
			failures.push({ layer: counts.short, file, name: data.name, message, location: locate(cause?.stack) })
		}
	}
	try {
		view?.finish()
	} catch {}
	return { layers, failures, groups, wall: Date.now() - start }
}

/**
 * Prints the report a person reads.
 * @param {object} selection
 * @param {object} result
 * @param {Record<string, number>} present Test files per layer in the whole suite
 * @param {{ pass: number, fail: number, skip: number, ms: number }} totals
 * @returns {string}
 */
function render(selection, result, present, totals) {
	const out = selection.lines.map((line, i) => (i === 0 ? `tests : ${line}` : `  ${line}`))
	if (selection.chosen !== null && !selection.full) {
		for (const file of selection.files) {
			const pick = selection.chosen[file]
			out.push(`  ${file}  ${pick.why === 'changed' ? 'changed' : `${pick.why} ${pick.via}`}`)
		}
		const left = selection.left.length
		if (left > 0) out.push(`  left out : ${left} file(s), no change reaches them`)
		for (const file of selection.uncovered) out.push(`  not covered : ${file} — no test reaches it`)
	}
	out.push('')
	for (const layer in result.layers) {
		const counts = result.layers[layer]
		const label = `${layer}  ${counts.title}`.padEnd(18)
		const ran = counts.pass + counts.fail + counts.skip
		if (present[layer] === undefined) out.push(`  ${label}absent`)
		else if (ran === 0 && counts.files.length === 0)
			out.push(`  ${label}not run — ${present[layer]} file(s), none chosen`)
		else
			out.push(
				`  ${label}${counts.pass} pass · ${counts.fail} fail · ${counts.skip} skip   (${(counts.ms / 1000).toFixed(1)} s in tests)`,
			)
	}
	out.push(
		`  ${'Total'.padEnd(18)}${totals.pass} pass · ${totals.fail} fail · ${totals.skip} skip   in ${(totals.ms / 1000).toFixed(1)} s`,
	)

	const failures = result.failures
	if (failures.length > 0) {
		out.push('', `FAILED (${failures.length})`)
		let last = null
		for (const item of failures) {
			const where = `${item.layer} · ${item.file}`
			if (where !== last) out.push(`  ${where}`)
			last = where
			out.push(`    › ${item.name}`, `      ${item.message.split('\n')[0]}`)
			if (item.location !== null) out.push(`      at ${item.location}`)
		}
	}
	if (totals.pass + totals.fail === 0)
		out.push('', 'tests : no test ran — a run that tests nothing is a failure, not a pass')
	return `${out.join('\n')}\n`
}

/**
 * Reads the command line, chooses the files, runs them, reports.
 * @returns {Promise<void>}
 */
async function main() {
	const args = parseArgs(PROGRAM, HELP, [], ['--changed', '--staged', '--release', '--all'])
	const config = await loadConfig(PROGRAM, args.config)
	if (config.tests === undefined) fail(PROGRAM, 'the rules config has no `tests` entry — copy it from the kit')
	const selection = select(args, config)

	// A change with no code in it has nothing for a test to judge.
	// A deleted test asks nothing of the others ; a deleted source does, through its importers.
	const asked = (selection.changed ?? []).filter((file) => fs.existsSync(file) || !isTest(file))
	const quiet = selection.mode !== 'all' && !selection.full && judged(asked, config).length === 0
	const result = await runFiles(selection.files, config)
	const present = {}
	for (const file of selection.left.concat(selection.files)) {
		const layer = layerOf(file, config.tests.layers)
		present[layer] = (present[layer] ?? 0) + 1
	}
	for (const layer in result.layers) {
		const counts = result.layers[layer]
		counts.files = selection.files.filter((file) => layerOf(file, config.tests.layers) === layer)
		counts.absent = present[layer] === undefined
	}

	const totals = { pass: 0, fail: 0, skip: 0, ms: result.wall }
	for (const layer in result.layers) {
		const counts = result.layers[layer]
		totals.pass += counts.pass
		totals.fail += counts.fail
		totals.skip += counts.skip
	}
	const empty = totals.pass + totals.fail === 0
	const code = totals.fail > 0 || (empty && !quiet) ? 1 : 0
	const report = {
		totals,
		layers: result.layers,
		failures: result.failures,
		selection: {
			mode: selection.mode,
			full: selection.full,
			reason: selection.reason ?? null,
			line: selection.lines[0],
			chosen: selection.files.map((file) => ({ file, ...(selection.chosen?.[file] ?? { why: 'suite', via: null }) })),
			left: selection.left,
			uncovered: selection.uncovered,
			nodeFlags: result.groups
				.filter((group) => group.flags.length > 0)
				.map((group) => ({ dir: group.dir, flags: group.flags, files: group.files })),
		},
	}
	saveReport(report)
	if (args.json) process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
	else if (quiet && empty)
		process.stdout.write(`tests : no source or test changed — ${selection.lines[0]}, nothing for a test to judge\n`)
	else process.stdout.write(render(selection, result, present, totals))
	process.exitCode = code
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
