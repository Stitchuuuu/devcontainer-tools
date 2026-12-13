#!/usr/bin/env node
// The gate : format, style, doc references, then tests, in one command, with
// one totals block at the end.
//
//   gate.mjs --base <ref>      end of a session, before « done » : the change since <ref>
//   gate.mjs --staged          before a commit : what the commit holds (the pre-commit hook)
//   gate.mjs --release <ref>   a release : the whole tree's style, the full suite or the scoped one
//   gate.mjs --all             the whole tree and the whole suite
//
// Every step runs, even after a red one, so one run shows everything to fix.
// Exit 0 green, 1 a step refused something, 2 a step could not measure — which
// is never a pass.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { git, parseArgs } from './files.mjs'

const PROGRAM = 'gate.mjs'

const HELP = `gate.mjs <--base <ref> | --staged | --release <ref> | --all> [--json] [--config <file>]

  --base <ref>      End of a session : format and style of the files changed since
                    <ref>, the doc references, the tests the change reaches.
  --staged          Before a commit : the same, for what the commit holds.
  --release <ref>   A release : format and style of the whole tree, the doc
                    references, the full suite or the scoped one — it says which.
  --all             The whole tree and the whole suite.
  --json            { "totals": { errors, warnings, infos, pass, fail, skip }, "steps" }
  --config <file>   Another rules config than the rules.config.mjs beside this file.
  --help
`

const HERE = path.dirname(fileURLToPath(import.meta.url))

const VERDICT = { 0: 'green', 1: 'RED' }

/**
 * The four steps and the arguments each one takes in this mode.
 * @param {Record<string, string | boolean>} args
 * @returns {{ name: string, program: string, mode: string[] }[]}
 */
function steps(args) {
	let tree = ['--all']
	let tests = ['--all']
	if (args.base !== undefined) {
		tree = ['--base', args.base]
		tests = ['--changed', args.base]
	} else if (args.staged) {
		tree = ['--staged']
		tests = ['--staged']
	} else if (args.release !== undefined) tests = ['--release', args.release]
	return [
		{ name: 'format', program: 'format.mjs', mode: tree },
		{ name: 'style', program: 'style-gate.mjs', mode: tree },
		{ name: 'doc refs', program: 'check-doc-refs.mjs', mode: ['--all'] },
		{ name: 'tests', program: 'run-tests.mjs', mode: tests },
	]
}

/**
 * The one line of a step in the totals block.
 * @param {string} name
 * @param {object | null} report
 * @returns {string}
 */
function detail(name, report) {
	if (report === null) return 'no report'
	const t = report.totals
	const unjudged = report.not_measured?.length ?? 0
	const more = unjudged === 0 ? '' : `, ${unjudged} not measured`
	if (name === 'format') return `${report.checked} file(s), ${t.errors} not in the app's format${more}`
	if (name === 'style')
		return `${report.files_in_scope} file(s), ${t.errors} error(s) · ${t.warnings} warning(s)${more}`
	if (name === 'doc refs') return `${report.refs} reference(s), ${report.links} link(s), ${t.errors} refused`
	const line = report.selection.line
	if (t.pass + t.fail === 0 && report.failures.length === 0 && report.selection.uncovered.length === 0)
		return `no source or test changed — ${line}`
	return `${t.pass} pass · ${t.fail} fail · ${t.skip} skip — ${line}`
}

/**
 * Runs one step, its text on this terminal unless `--json`, and reads its report.
 * @param {{ program: string, mode: string[] }} step
 * @param {string[]} config
 * @param {boolean} json
 * @returns {{ code: number, report: object | null }}
 */
function runStep(step, config, json) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'))
	const file = path.join(dir, 'report.json')
	try {
		const run = spawnSync(process.execPath, [path.join(HERE, step.program), ...step.mode, ...config], {
			stdio: ['ignore', json ? 'ignore' : 'inherit', 'inherit'],
			env: { ...process.env, GATE_REPORT: file },
		})
		const report = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
		// A step that wrote no report did not get to judge : a crash is never a verdict.
		return { code: report === null ? 2 : (run.status ?? 2), report }
	} finally {
		fs.rmSync(dir, { recursive: true, force: true })
	}
}

/**
 * Reads the command line, runs the four steps, prints the totals.
 * @returns {Promise<void>}
 */
async function main() {
	const args = parseArgs(PROGRAM, HELP, [], ['--base', '--staged', '--release', '--all'])
	const config = args.config === undefined ? [] : ['--config', path.resolve(args.config)]
	let mode = args.staged ? '--staged' : '--all'
	if (args.base !== undefined) mode = `--base ${args.base}`
	else if (args.release !== undefined) mode = `--release ${args.release}`
	if (args.staged) {
		// The steps read the files on disk : with a staged file also changed
		// outside the index, what they judge is not what the commit holds.
		const unstaged = git(['diff', '--name-only', '--relative'])
		const partial = git(['diff', '--cached', '--name-only', '--relative']).filter((file) => unstaged.includes(file))
		if (partial.length > 0) {
			const out = ['gate --staged : NOT MEASURED — staged, and changed again since :']
			for (const file of partial) out.push(`  ${file}`)
			out.push('The gate reads the files on disk, so it cannot judge what this commit holds.')
			out.push('Stage the rest, or `git stash --keep-index`, then commit again.')
			process.stdout.write(`${out.join('\n')}\n`)
			process.exitCode = 2
			return
		}
	}
	const totals = { errors: 0, warnings: 0, infos: 0, pass: 0, fail: 0, skip: 0 }
	const results = {}
	const lines = []
	for (const step of steps(args)) {
		const { code, report } = runStep(step, config, args.json)
		const verdict = VERDICT[code] ?? 'NOT MEASURED'
		results[step.name] = { code, verdict, ...(report ?? {}) }
		for (const key in totals) totals[key] += report?.totals?.[key] ?? 0
		lines.push(`  ${step.name.padEnd(10)}${verdict.padEnd(14)}${detail(step.name, report)}`)
		if (!args.json) process.stdout.write('\n')
	}
	const codes = Object.values(results).map((result) => result.code)
	const code = codes.some((value) => value === 1) ? 1 : codes.every((value) => value === 0) ? 0 : 2
	const word = code === 0 ? 'green' : code === 1 ? 'RED' : 'NOT MEASURED'
	const failing = Object.keys(results).filter((name) => results[name].code !== 0)
	const last = `gate : ${word}${failing.length === 0 ? '' : ` — ${failing.join(', ')}`}`

	if (args.json) {
		const report = { verdict: word, mode, totals, steps: results }
		process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
	} else {
		const out = [`gate ${mode}`, ...lines, last]
		if (code === 2) out.push('NOT MEASURED is not a pass : fix the setup the step names above, then run again.')
		process.stdout.write(`${out.join('\n')}\n`)
	}
	process.exitCode = code
}

await main()
