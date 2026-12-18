// The view of a test run, whatever the runner : one line that says where the run is
// (`[23/55] chat-projects.test.mjs · 312 ok · 0 échec · 14 s / ~26 s`), the failures as
// they come, a hang named, the slowest files at the end. Every step is also a JSONL line,
// so `test-view.mjs watch` (or a page) can follow a run started elsewhere. The expected end
// comes from the last runs' durations, kept per project in a small JSON.
//
// An adapter feeds it four calls : add(file), start(file), test(file, result), end(file, result).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const KEEP_RUNS = 20
const KEEP_DURATIONS = 5
const TICK_MS = 250
const HEARTBEAT_MS = 10_000

/**
 * Where a project's history and run logs live : `$TEST_VIEW_DIR/<project>`, else
 * `~/.local/state/test-view/<project>`.
 * @param {string} project
 * @returns {string}
 */
export function stateDir(project) {
	const root = process.env.TEST_VIEW_DIR ?? path.join(os.homedir(), '.local', 'state', 'test-view')
	return path.join(root, project.replace(/[^\w.-]+/g, '_'))
}

/**
 * The project's name : the `name` of the package.json in `cwd`, else the folder's name.
 * @param {string} cwd
 * @returns {string}
 */
export function projectOf(cwd) {
	try {
		const name = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')).name
		if (typeof name === 'string' && name !== '') return name
	} catch {}
	return path.basename(cwd)
}

/**
 * A file as the line shows it : without the leading `test/` or `tests/`.
 * @param {string} file
 * @returns {string}
 */
export const shortName = (file) => file.replace(/^tests?\//, '')

/**
 * Seconds as the line shows them : `14 s`, `2 min 05 s`.
 * @param {number} ms
 * @returns {string}
 */
export function seconds(ms) {
	const s = Math.round(ms / 1000)
	return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}

const median = (values) => {
	const sorted = [...values].sort((a, b) => a - b)
	return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)]
}

/**
 * The expected wall time of a run of `files`, from the history : the sum of each file's median
 * duration, times the ratio of wall time to summed time (the runner's parallelism) of the past
 * runs closest in number of files.
 * Null when the history has no run.
 * @param {{ files: Record<string, number[]>, runs: { sum: number, wall: number }[] }} history
 * @param {string[]} files
 * @returns {number | null}
 */
export function expectedWall(history, files) {
	// The parallelism depends on how many files run : the runs closest in size say it best.
	const runs = history.runs.filter((run) => run.sum > 0)
	const gap = Math.min(...runs.map((run) => Math.abs(run.files - files.length)))
	const ratio = median(
		runs.filter((run) => Math.abs(run.files - files.length) === gap).map((run) => run.wall / run.sum),
	)
	if (ratio === null || files.length === 0) return null
	const known = []
	for (const file in history.files) known.push(median(history.files[file]))
	const fallback = known.length === 0 ? 0 : known.reduce((a, b) => a + b, 0) / known.length
	let sum = 0
	for (const file of files) sum += history.files[file] ? median(history.files[file]) : fallback
	// Under a second the estimate is noise : say « ~1 s », never « ~0 s (dépassé) ».
	return Math.max(1000, Math.round(sum * ratio))
}

/**
 * The progress line of a snapshot — the same for the live view and for `watch`.
 * @param {{ done: number, total: number, pass: number, fail: number, running: string[], elapsed: number, expected: number | null, ended?: boolean }} snap
 * @returns {string}
 */
export function lineOf(snap) {
	const current =
		snap.running.length === 0
			? ''
			: ` ${shortName(snap.running[0])}${snap.running.length > 1 ? ` +${snap.running.length - 1}` : ''}`
	let time = seconds(snap.elapsed)
	if (snap.expected === null) time += ' / ? (1er passage)'
	else time += ` / ~${seconds(snap.expected)}${snap.elapsed > snap.expected * 1.2 ? ' (dépassé)' : ''}`
	return `[${snap.done}/${snap.total}]${current} · ${snap.pass} ok · ${snap.fail} échec · ${time}`
}

/**
 * Starts the view of one run.
 * @param {{ project: string, runner: string, out?: NodeJS.WriteStream, hangMs?: number, now?: () => number, timers?: boolean }} options
 * @returns {{ add(file: string): void, start(file: string): void, output(file: string, text: string): void, note(text: string): void, test(file: string, r: { name: string, ok: boolean, skip?: boolean, message?: string, location?: string | null }): void, end(file: string, r: { ok: boolean, ms: number, message?: string }): void, finish(): object, snapshot(): object, log: string }}
 */
export function createView(options) {
	const { project, runner } = options
	const out = options.out ?? process.stdout
	const now = options.now ?? Date.now
	const hangMs = options.hangMs ?? Number(process.env.TEST_VIEW_HANG ?? 30) * 1000
	const tty = out.isTTY === true
	const dir = stateDir(project)
	const historyFile = path.join(dir, 'history.json')
	const started = now()
	const log = path.join(dir, 'runs', `${new Date(started).toISOString().replace(/[:.]/g, '-')}-${process.pid}.jsonl`)
	fs.mkdirSync(path.dirname(log), { recursive: true })
	pruneRuns(path.dirname(log))

	let history = { files: {}, runs: [] }
	try {
		history = JSON.parse(fs.readFileSync(historyFile, 'utf8'))[runner] ?? history
	} catch {}

	const files = []
	const running = {}
	const durations = {}
	const stderr = {}
	const failures = []
	const counts = { pass: 0, fail: 0, skip: 0 }
	let done = 0
	let expected = null
	let lastEvent = started
	let lastPrint = started
	let lastHang = 0
	let drawn = false

	const write = (record) => fs.appendFileSync(log, `${JSON.stringify({ t: now() - started, ...record })}\n`)
	const snapshot = () => {
		const order = Object.keys(running).sort((a, b) => running[a] - running[b])
		return { done, total: files.length, ...counts, running: order, elapsed: now() - started, expected }
	}
	// A line printed for good : above the live line on a terminal.
	const say = (text) => {
		if (tty && drawn) out.write('\r\x1b[K')
		out.write(`${text}\n`)
		drawn = false
		if (tty) draw()
	}
	const draw = () => {
		const line = lineOf(snapshot())
		const width = out.columns || 120
		out.write(`\r\x1b[K${line.length > width ? `${line.slice(0, width - 1)}…` : line}`)
		drawn = true
	}
	// Off a terminal : one whole line per update, so the last line of a log file is the state.
	const progress = () => {
		const snap = snapshot()
		write({ type: 'progress', ...snap })
		if (tty) draw()
		else out.write(`${lineOf(snap)}\n`)
		lastPrint = now()
	}
	const tick = () => {
		const at = now()
		const quiet = at - lastEvent
		if (quiet >= hangMs && at - lastHang >= hangMs && Object.keys(running).length > 0) {
			lastHang = at
			const names = Object.keys(running)
				.map((file) => `${shortName(file)} (depuis ${seconds(at - running[file])})`)
				.join(', ')
			write({ type: 'hang', quiet, running: Object.keys(running) })
			say(`rien depuis ${seconds(quiet)} — tourne encore : ${names}`)
		}
		if (tty) draw()
		else if (at - lastPrint >= HEARTBEAT_MS) progress()
	}
	const timer = options.timers === false ? null : setInterval(tick, TICK_MS)
	timer?.unref()
	write({ type: 'start', project, runner, cwd: process.cwd(), pid: process.pid })

	return {
		log,
		snapshot,
		tick,
		note: say,
		add(file) {
			if (files.includes(file)) return
			files.push(file)
			expected = expectedWall(history, files)
			lastEvent = now()
		},
		start(file) {
			this.add(file)
			running[file] ??= now()
			lastEvent = now()
			write({ type: 'file-start', file })
		},
		output(file, text) {
			stderr[file] = (stderr[file] ?? '') + text
		},
		test(file, r) {
			lastEvent = now()
			if (r.skip) counts.skip++
			else if (r.ok) counts.pass++
			else {
				counts.fail++
				failures.push({ file, ...r })
				write({ type: 'fail', file, name: r.name, message: r.message ?? '', location: r.location ?? null })
				say(`ÉCHEC ${shortName(file)} › ${r.name}`)
				// Four lines : an assertion says « Expected values to be equal: » first, then the values or their diff.
				const said = (r.message ?? '').split('\n').filter((line) => line.trim() !== '')
				for (const line of said.slice(0, 4)) say(`  ${line.trim()}`)
				if (r.location) say(`  à ${r.location}`)
			}
		},
		end(file, r) {
			this.add(file)
			const begun = running[file] ?? now()
			delete running[file]
			durations[file] = r.ms ?? now() - begun
			done++
			lastEvent = now()
			write({ type: 'file-end', file, ok: r.ok, ms: durations[file] })
			if (!r.ok && !failures.some((f) => f.file === file)) {
				// The file failed with no failing test : it did not load, or it exited non-zero. Its
				// stderr's error line says why, else its last line.
				const said = (stderr[file] ?? '').split('\n').filter((line) => line.trim() !== '' && !/^Node\.js v/.test(line))
				const why = r.message || said.find((line) => /\b\w*Error\b/.test(line)) || said.at(-1) || 'sortie non nulle'
				this.test(file, { name: '(le fichier n’a pas chargé ou a quitté en erreur)', ok: false, message: why })
			}
			progress()
		},
		finish() {
			if (timer) clearInterval(timer)
			const wall = now() - started
			if (tty && drawn) out.write('\r\x1b[K')
			const slowest = Object.keys(durations)
				.sort((a, b) => durations[b] - durations[a])
				.slice(0, 5)
			const lines = [
				`${files.length} fichiers · ${counts.pass} ok · ${counts.fail} échec · ${counts.skip} ignoré · ${seconds(wall)}${expected === null ? '' : ` (prévu ~${seconds(expected)})`}`,
			]
			if (slowest.length > 0)
				lines.push(
					`les plus lents : ${slowest.map((f) => `${shortName(f)} ${(durations[f] / 1000).toFixed(1)} s`).join(' · ')}`,
				)
			const folders = byFolder(durations, failures)
			if (folders.length > 1) lines.push(`par dossier : ${folders.join(' · ')}`)
			if (failures.length > 0) {
				lines.push(`ÉCHECS (${failures.length})`)
				for (const f of failures)
					lines.push(`  ${shortName(f.file)} › ${f.name}${f.location ? `  (${f.location})` : ''}`)
			}
			// A run that tests nothing is a failure, never a pass : a wrong glob looks green otherwise.
			const empty = counts.pass + counts.fail === 0
			if (empty) lines.push('aucun test n’a tourné — un passage qui ne teste rien est un échec')
			lines.push(`journal : ${log}`)
			out.write(`${lines.join('\n')}\n`)
			const summary = {
				...counts,
				empty,
				files: files.length,
				wall,
				expected,
				slowest: slowest.map((file) => ({ file, ms: durations[file] })),
			}
			write({ type: 'end', ...summary, done, total: files.length, running: [], elapsed: wall })
			if (done > 0) saveHistory(historyFile, runner, history, durations, wall)
			return summary
		},
	}
}

/**
 * Passes and failures per test folder (`test/<feature>/`), for the end summary.
 * @param {Record<string, number>} durations
 * @param {{ file: string }[]} failures
 * @returns {string[]}
 */
function byFolder(durations, failures) {
	const folders = {}
	for (const file in durations) {
		const folder = path.posix.dirname(shortName(file))
		const entry = (folders[folder] ??= { files: 0, fail: 0, ms: 0 })
		entry.files++
		entry.ms += durations[file]
		if (failures.some((f) => f.file === file)) entry.fail++
	}
	const out = []
	for (const folder in folders) {
		const entry = folders[folder]
		out.push(`${folder === '.' ? '(racine)' : folder} ${entry.files - entry.fail}/${entry.files}`)
	}
	return out
}

/**
 * Keeps the newest run logs only.
 * @param {string} dir
 * @returns {void}
 */
function pruneRuns(dir) {
	const logs = fs
		.readdirSync(dir)
		.filter((name) => name.endsWith('.jsonl'))
		.sort()
	for (const name of logs.slice(0, Math.max(0, logs.length - KEEP_RUNS + 1)))
		fs.rmSync(path.join(dir, name), { force: true })
}

/**
 * Adds this run's durations to the project's history (written whole, then renamed).
 * @param {string} file
 * @param {string} runner
 * @param {{ files: Record<string, number[]>, runs: object[] }} history
 * @param {Record<string, number>} durations
 * @param {number} wall
 * @returns {void}
 */
function saveHistory(file, runner, history, durations, wall) {
	let all = {}
	try {
		all = JSON.parse(fs.readFileSync(file, 'utf8'))
	} catch {}
	let sum = 0
	for (const name in durations) {
		sum += durations[name]
		history.files[name] = [...(history.files[name] ?? []), Math.round(durations[name])].slice(-KEEP_DURATIONS)
	}
	history.runs = [...history.runs, { files: Object.keys(durations).length, sum: Math.round(sum), wall }].slice(-10)
	all[runner] = history
	const tmp = `${file}.${process.pid}`
	fs.writeFileSync(tmp, `${JSON.stringify(all)}\n`)
	fs.renameSync(tmp, file)
}
