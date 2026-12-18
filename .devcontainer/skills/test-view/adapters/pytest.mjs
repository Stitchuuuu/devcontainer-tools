// The pytest adapter : `pytest --collect-only -q` gives the files, then `pytest -v -rfE` runs
// them ; each `path::name PASSED|FAILED|ERROR|SKIPPED|XFAIL|XPASS` line is a test, a new path
// ends the previous file (pytest runs files one after the other). pytest prints a failure's
// message only at the end : its « short test summary » line is passed through then. `TEST_VIEW_PYTEST` names another command than `python3 -m pytest`.
//
//   node test-view.mjs run pytest [pytest args]…

import { spawn } from 'node:child_process'
import readline from 'node:readline'

const RESULT = /^(\S+?\.py)::(.+?) (PASSED|FAILED|ERROR|SKIPPED|XFAIL|XPASS)\b/
const SUMMARY = /^(?:FAILED|ERROR) (\S+?\.py)::(\S+)(?: - (.*))?$/

/**
 * One line of `pytest -v` as a test result, or null.
 * @param {string} line
 * @returns {{ file: string, name: string, ok: boolean, skip: boolean } | null}
 */
export function parseLine(line) {
	const m = RESULT.exec(line)
	if (!m) return null
	const status = m[3]
	return {
		file: m[1],
		name: m[2],
		ok: status !== 'FAILED' && status !== 'ERROR',
		skip: status === 'SKIPPED' || status === 'XFAIL',
	}
}

/**
 * The command that runs pytest, as argv.
 * @returns {string[]}
 */
const command = () => (process.env.TEST_VIEW_PYTEST ?? 'python3 -m pytest').split(' ')

/**
 * Runs pytest with `extra`, calling `onLine` for each line of its output.
 * @param {string[]} extra
 * @param {(line: string) => void} onLine
 * @returns {Promise<number>} the exit code
 */
function pytest(extra, onLine) {
	const [bin, ...base] = command()
	const child = spawn(bin, [...base, ...extra], { stdio: ['ignore', 'pipe', 'pipe'] })
	readline.createInterface({ input: child.stdout }).on('line', onLine)
	readline.createInterface({ input: child.stderr }).on('line', onLine)
	return new Promise((resolve) => {
		child.on('error', () => resolve(2))
		child.on('close', (status) => resolve(status ?? 1))
	})
}

/**
 * Collects, then runs, into the view.
 * @param {string[]} args pytest's own arguments
 * @param {ReturnType<import('../view.mjs').createView>} view
 * @returns {Promise<number>} pytest's exit code
 */
export async function run(args, view) {
	await pytest(['--collect-only', '-q', ...args], (line) => {
		const at = /^(\S+?\.py)::/.exec(line)
		if (at) view.add(at[1])
	})
	let current = null
	let begun = 0
	let summary = false
	const failed = {}
	const close = () => {
		if (current !== null) view.end(current, { ok: !failed[current], ms: Date.now() - begun })
		current = null
	}
	const code = await pytest(['-v', '-rfE', '-p', 'no:cacheprovider', ...args], (line) => {
		if (/^=+ short test summary info =+$/.test(line)) summary = true
		const result = summary ? null : parseLine(line)
		if (result !== null) {
			if (result.file !== current) {
				close()
				current = result.file
				begun = Date.now()
				view.start(current)
			}
			if (!result.ok) failed[result.file] = [...(failed[result.file] ?? []), result.name]
			view.test(result.file, result)
			return
		}
		const fail = summary ? SUMMARY.exec(line) : null
		if (fail) view.note(`  ${fail[1]}::${fail[2]} — ${fail[3] ?? 'voir pytest'}`)
	})
	close()
	return code
}
