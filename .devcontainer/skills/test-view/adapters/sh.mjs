// The adapter for the devcontainer's bash suites (`*.test.sh`) : each file runs in its own
// bash, one at a time ; a line `PASS x`, `ok x`, `✔ x` is a passing check, `FAIL x`, `ko x`,
// `✘ x` a failing one. A file that exits non-zero with no failing line is a failure too.
//
//   node test-view.mjs run sh <file.test.sh>…

import { spawn } from 'node:child_process'
import readline from 'node:readline'

const PASS = /^\s*(?:(?:PASS|ok)\b|[✔✓])\s*:?\s*(.*)$/
const FAIL = /^\s*(?:(?:FAIL|ko)\b|[✘✗])\s*:?\s*(.*)$/

/**
 * One line of a suite's output as a check, or null.
 * @param {string} line
 * @returns {{ ok: boolean, name: string } | null}
 */
export function parseLine(line) {
	const fail = FAIL.exec(line)
	if (fail) return { ok: false, name: fail[1].trim() || '(sans nom)' }
	const pass = PASS.exec(line)
	return pass ? { ok: true, name: pass[1].trim() || '(sans nom)' } : null
}

/**
 * Runs the suites, one after the other, into the view.
 * @param {string[]} files
 * @param {ReturnType<import('../view.mjs').createView>} view
 * @returns {Promise<number>} 0 when every file passed
 */
export async function run(files, view) {
	for (const file of files) view.add(file)
	let code = 0
	for (const file of files) {
		view.start(file)
		const begun = Date.now()
		const child = spawn('bash', [file], { stdio: ['ignore', 'pipe', 'pipe'] })
		let failed = false
		let last = ''
		const read = (stream) =>
			readline.createInterface({ input: stream }).on('line', (line) => {
				last = line.trim() || last
				const check = parseLine(line)
				if (check === null) return
				if (!check.ok) failed = true
				view.test(file, check)
			})
		read(child.stdout)
		read(child.stderr)
		const exit = await new Promise((resolve) => child.on('close', (status) => resolve(status ?? 1)))
		const ok = exit === 0 && !failed
		if (!ok) code = 1
		view.end(file, { ok, ms: Date.now() - begun, message: failed ? '' : `sortie ${exit} : ${last}` })
	}
	return code
}
