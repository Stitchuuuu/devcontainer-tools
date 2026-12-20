#!/usr/bin/env node
// account-switch — « stop on A, continue on B » as one gesture. No LLM, no
// dependency : the skill beside this file only says when to call it.
//
//   plan --to <slot> [--plan <plan-dir>]…     prints what `run` would do, touches nothing
//   run  --to <slot> --plan <plan-dir>… [--detach] [--end-idle] [--min <m>]
//        [--timeout <s>] [--heartbeat <s>] [--then <command>]
//   idle [--min <m>] [--json]                 lists the open tabs, which ones end-idle would end
//   end-idle [--min <m>] [--dry-run]          ends the really idle ones : idle >= m min (30),
//                                             no sub-agent running, never this session
//
// `run` appends `stop account:<active>` to each plan's CONTROL, waits until no
// Claude session is live in this container, calls `claude-account use <slot>`
// (never `--yes` : its guard stays the last judge), removes the line, prints
// what to relaunch. It never reads a credentials file. `idle` and `end-idle`
// need neither `claude-account` nor a plan : they read the CLI's own registry.
// (vigIA reads the same registry on its own, `src/sessions/registry.mjs` : each
// is installable alone, so the pid / procStart rule exists twice on purpose.)
//
// Exit 0 switched or already there, 1 not switched (timeout, or the account
// tool refused), 2 a bad call. LOCAL_DIR moves `~/.claude` (the tests).

import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'

const SELF = fileURLToPath(import.meta.url)
const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/
const NET_MS = 500
const HELPER_FRESH_MS = 600e3
const DEFAULT_MIN = 30
const USAGE = `usage :
  account-switch.mjs plan --to <slot> [--plan <plan-dir>]…
  account-switch.mjs run  --to <slot> --plan <plan-dir>… [--detach] [--end-idle] [--min <m>] [--timeout <s>] [--heartbeat <s>] [--then <command>]
  account-switch.mjs idle [--min <minutes>] [--json]
  account-switch.mjs end-idle [--min <minutes>] [--dry-run]`

/**
 * The folder the Claude CLI keeps its state in — `claude-account`'s own override
 * @returns {string}
 */
const localDir = () => process.env.LOCAL_DIR || '/home/node/.claude'

/**
 * Print one line stamped with the time, so a detached run's log reads as a timeline
 * @param {string} msg
 * @returns {void}
 */
const say = (msg) => console.log(`${new Date().toISOString().slice(11, 19)} ${msg}`)

/**
 * The container's active account, read as `claude-account` reads it
 * @param {string} dir the CLI's state folder
 * @returns {string} the slot ; `default` when the file is absent or not a name
 */
function activeSlot(dir) {
	let name = ''
	try {
		name = fs.readFileSync(path.join(dir, '.active-account'), 'utf8').trim().split(/\s+/)[0]
	} catch {}
	return NAME_RE.test(name) ? name : 'default'
}

/**
 * The accounts `claude-account list` knows ; the e-mail column is never kept
 * @returns {Object<string, {signedIn: boolean}>|null} null when the tool cannot be run
 */
function knownSlots() {
	const r = spawnSync('claude-account', ['list'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
	if (r.error || r.status !== 0) return null
	const slots = {}
	for (const line of r.stdout.split('\n')) {
		const m = /^[* ] (\S+)\s*(.*)$/.exec(line)
		if (m) slots[m[1]] = { signedIn: !m[2].includes('(not signed in)') }
	}
	return slots
}

/**
 * Field 22 of `/proc/<pid>/stat` : what tells a session from a recycled pid
 * @param {number} pid
 * @param {number} field 0-based index after the `)` that closes the name
 * @returns {string|null}
 */
function procStat(pid, field) {
	try {
		const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
		return s.slice(s.lastIndexOf(')') + 2).split(' ')[field] ?? null
	} catch {
		return null
	}
}

/**
 * Whether a pid is a running process
 * @param {number} pid
 * @returns {boolean}
 */
function alive(pid) {
	try {
		process.kill(pid, 0)
		return true
	} catch (e) {
		return e.code === 'EPERM'
	}
}

/**
 * Whether a sub-agent of a session is running : a `meta.json` not marked
 * `finished` whose `.jsonl` changed in the last 10 minutes
 * @param {string} dir the CLI's state folder
 * @param {string} sid the session's full id
 * @param {number} now ms
 * @returns {boolean}
 */
function subagentsBusy(dir, sid, now) {
	if (!sid) return false
	let projects = []
	try {
		projects = fs.readdirSync(path.join(dir, 'projects'))
	} catch {}
	for (const proj of projects) {
		const folder = path.join(dir, 'projects', proj, sid, 'subagents')
		let files = []
		try {
			files = fs.readdirSync(folder)
		} catch {
			continue
		}
		for (const f of files) {
			if (!f.endsWith('.meta.json')) continue
			try {
				if (JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')).finished === true) continue
				const log = path.join(folder, f.replace(/\.meta\.json$/, '.jsonl'))
				if (now - fs.statSync(log).mtimeMs < HELPER_FRESH_MS) return true
			} catch {}
		}
	}
	return false
}

/**
 * The live Claude sessions of this container, from the CLI's own registry
 * @param {string} dir the CLI's state folder
 * @returns {{pid: number, status: string, idleMin: number, id: string, sid: string, helpers: boolean, name: string}[]}
 */
function liveSessions(dir) {
	const folder = path.join(dir, 'sessions')
	let files = []
	try {
		files = fs.readdirSync(folder)
	} catch {}
	const rows = []
	const now = Date.now()
	for (const f of files) {
		const m = /^(\d+)\.json$/.exec(f)
		const pid = m ? +m[1] : 0
		if (!pid || !alive(pid)) continue
		let d
		try {
			d = JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8'))
		} catch {
			continue
		}
		const started = procStat(pid, 19)
		const recorded = d.procStart
		if (d.pid !== pid || (started && recorded && String(recorded) !== started)) continue
		const status = d.status || 'unknown'
		const since = d.statusUpdatedAt || d.updatedAt || 0
		const idleMin = status === 'idle' && since ? Math.floor((now - since) / 60000) : -1
		const sid = String(d.sessionId || '')
		rows.push({
			pid,
			status,
			idleMin,
			id: sid.slice(0, 8),
			sid,
			helpers: subagentsBusy(dir, sid, now),
			name: d.name || '',
		})
	}
	return rows.sort((a, b) => a.pid - b.pid)
}

/**
 * One session as a line a reader can act on
 * @param {{pid: number, status: string, idleMin: number, id: string, helpers?: boolean, name: string}} s
 * @returns {string}
 */
function sessionLine(s) {
	const state = (s.idleMin >= 0 ? `idle ${s.idleMin} min` : s.status) + (s.helpers ? ' · sub-agents running' : '')
	return `pid ${s.pid} · ${state} · ${s.id || '—'} · ${s.name || '(no name)'}`
}

/**
 * The live session this program runs inside, if any : an ancestor in the registry
 * @param {{pid: number}[]} sessions
 * @returns {{pid: number}|null}
 */
function ownSession(sessions) {
	for (let pid = process.ppid; pid > 1; pid = +(procStat(pid, 1) ?? 0)) {
		const hit = sessions.find((s) => s.pid === pid)
		if (hit) return hit
	}
	return null
}

/**
 * Why a session is kept, or null when it is really idle : idle for at least
 * `minMin` minutes, no sub-agent running, not the session running this program
 * @param {{pid: number, status: string, idleMin: number, helpers: boolean}} s
 * @param {number} minMin
 * @param {number} ownPid 0 when none
 * @returns {string|null} the reason, `kept (…)`, or null : it may be ended
 */
function keptReason(s, minMin, ownPid) {
	if (s.status === 'busy') return 'kept (busy)'
	if (s.status !== 'idle') return 'kept (status unknown)'
	if (s.pid === ownPid) return 'kept (this session)'
	if (s.idleMin < minMin) return `kept (idle < ${minMin} min)`
	if (s.helpers) return 'kept (sub-agents running)'
	return null
}

/**
 * Append a directive to a CONTROL file, keeping every line already there
 * @param {string} file
 * @param {string} line
 * @returns {boolean} true when the file did not exist before
 */
function addStop(file, line) {
	const created = !fs.existsSync(file)
	const lines = created ? [] : fs.readFileSync(file, 'utf8').split('\n')
	if (lines.some((l) => l.trim() === line)) return created
	while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
	lines.push(line)
	fs.writeFileSync(`${file}.tmp`, `${lines.join('\n')}\n`)
	fs.renameSync(`${file}.tmp`, file)
	return created
}

/**
 * Remove that directive and nothing else ; a file this run created and emptied goes
 * @param {string} file
 * @param {string} line
 * @param {boolean} created
 * @returns {void}
 */
function removeStop(file, line, created) {
	if (!fs.existsSync(file)) return
	const kept = fs
		.readFileSync(file, 'utf8')
		.split('\n')
		.filter((l) => l.trim() !== line)
	if (created && kept.every((l) => l.trim() === '')) return fs.unlinkSync(file)
	fs.writeFileSync(`${file}.tmp`, kept.join('\n'))
	fs.renameSync(`${file}.tmp`, file)
}

/**
 * What to relaunch from : the newest orchestrator file, and what was written since
 * @param {string} planDir
 * @param {number} since ms ; files older than this are not handoffs of this stop
 * @returns {{next: string|null, written: string[]}}
 */
function relaunchList(planDir, since) {
	let next = null
	let best = -1
	const written = []
	for (const sub of ['sessions', 'reports']) {
		const folder = path.join(planDir, sub)
		let files = []
		try {
			files = fs.readdirSync(folder)
		} catch {}
		for (const f of files) {
			if (!f.endsWith('.md')) continue
			const file = path.join(folder, f)
			const m = sub === 'sessions' ? /^orchestrator-(\d+)\.md$/.exec(f) : null
			const n = m ? +m[1] : -1
			if (n > best) {
				best = n
				next = file
			}
			if (fs.statSync(file).mtimeMs >= since) written.push(file)
		}
	}
	return { next, written: written.sort() }
}

/**
 * Wait until no session is live : pushed by a watch on the registry, with a
 * 0.5 s check underneath for a process that died without touching it
 * @param {{dir: string, endIdle: boolean, minMin: number, timeoutMs: number, heartbeatMs: number}} o
 * @returns {Promise<{pid: number, status: string}[]>} the sessions still live at the timeout, or none
 */
function waitHandover(o) {
	const { dir, endIdle, minMin, timeoutMs, heartbeatMs } = o
	const started = Date.now()
	const told = {}
	return new Promise((resolve) => {
		let watcher = null
		let left = []
		/**
		 * Read the registry once ; end the wait when it is empty or too late
		 * @returns {void}
		 */
		const check = () => {
			left = liveSessions(dir)
			if (endIdle) {
				for (const s of left) {
					const pid = s.pid
					if (keptReason(s, minMin, 0) !== null || told[pid]) continue
					told[pid] = true
					say(`ending the idle session ${sessionLine(s)}`)
					try {
						process.kill(pid, 'SIGTERM')
					} catch {}
				}
			}
			if (left.length && Date.now() - started < timeoutMs) return
			clearInterval(net)
			clearInterval(beat)
			watcher?.close()
			resolve(left)
		}
		const net = setInterval(check, NET_MS)
		const beat = setInterval(() => {
			const secs = Math.round((Date.now() - started) / 1000)
			say(`waiting (${secs} s) — ${left.length} session(s) still running : ${left.map(sessionLine).join(' | ')}`)
		}, heartbeatMs)
		try {
			watcher = fs.watch(path.join(dir, 'sessions'), check)
			watcher.on('error', () => {})
		} catch {}
		check()
	})
}

/**
 * Refuse a bad call : the reason, the usage, exit 2
 * @param {string} msg
 * @returns {never}
 */
function bad(msg) {
	console.error(`account-switch : ${msg}\n${USAGE}`)
	process.exit(2)
}

/**
 * Read and validate what both commands need before anything is written
 * @param {Object<string, any>} v the parsed options
 * @param {boolean} needPlan
 * @returns {{dir: string, active: string, target: string, plans: string[], sessions: ReturnType<typeof liveSessions>}}
 */
function context(v, needPlan) {
	const target = v.to
	if (!target || !NAME_RE.test(target)) bad('--to <slot> is required (a name `claude-account list` shows)')
	const plans = (v.plan || []).map((p) => path.resolve(p))
	if (needPlan && !plans.length)
		bad('--plan <plan-dir> is required : the CONTROL file that tells the orchestration to stop')
	for (const p of plans)
		if (!fs.statSync(p, { throwIfNoEntry: false })?.isDirectory()) bad(`no such plan folder : ${p}`)
	const slots = knownSlots()
	if (!slots) bad('`claude-account list` cannot be run here — nothing was touched')
	const dir = localDir()
	const active = activeSlot(dir)
	const names = []
	for (const name in slots) names.push(name)
	if (target !== active && !slots[target]) bad(`unknown account « ${target} » — known : ${names.join(', ')}`)
	if (target !== active && !slots[target].signedIn)
		bad(`account « ${target} » is not signed in : switching would log this container out`)
	return { dir, active, target, plans, sessions: liveSessions(dir) }
}

/**
 * `plan` : say what `run` would do. Writes nothing, calls nothing but `list`
 * @param {Object<string, any>} v
 * @returns {number} exit code
 */
function cmdPlan(v) {
	const { active, target, plans, sessions } = context(v, false)
	const own = ownSession(sessions)
	const stop = `stop account:${active}`
	console.log(`account-switch plan — nothing is touched\nactive account : ${active}\ntarget         : ${target}`)
	if (target === active) return console.log(`already on « ${active} » : run would do nothing`) ?? 0
	console.log(`live sessions  : ${sessions.length}`)
	for (const s of sessions) console.log(`  ${sessionLine(s)}${s === own ? '   <- this session' : ''}`)
	if (own)
		console.log('this program runs inside a live session : `run` needs --detach, then write your handoff and end')
	console.log('steps of run')
	for (const p of plans.length ? plans : ['<plan-dir>'])
		console.log(`  1. append \`${stop}\` to ${path.join(p, 'CONTROL')}`)
	console.log(
		`  2. wait until the ${sessions.length} live session(s) have ended (--timeout, default 1800 s ; a line every --heartbeat, default 30 s)`,
	)
	console.log('     an idle one is ended only with --end-idle ; a busy one, or one whose sub-agents run, never')
	for (const s of sessions)
		console.log(`     with --end-idle : pid ${s.pid} ${keptReason(s, minOf(v, 0), 0) ?? 'would end'}`)
	console.log(`  3. claude-account use ${target} — without --yes : its guard refuses while a session is live`)
	console.log(`  4. remove \`${stop}\` from CONTROL`)
	console.log('  5. print what to relaunch, then start --then <command> if one was given')
	for (const p of plans)
		console.log(`     newest orchestrator file today : ${relaunchList(p, Infinity).next ?? '(none)'}`)
	return 0
}

/**
 * The `--min` option as a number of minutes
 * @param {Object<string, any>} v
 * @param {number} fallback used when the option is absent
 * @returns {number}
 */
function minOf(v, fallback) {
	if (v.min === undefined) return fallback
	if (!/^\d+(\.\d+)?$/.test(v.min)) bad('--min is a number of minutes, 0 or more')
	return Number(v.min)
}

/**
 * The open tabs with the verdict of `end-idle` on each
 * @param {Object<string, any>} v
 * @returns {{dir: string, minMin: number, rows: (ReturnType<typeof liveSessions>[number] & {verdict: string})[]}}
 */
function verdicts(v) {
	const minMin = minOf(v, DEFAULT_MIN)
	const dir = localDir()
	const sessions = liveSessions(dir)
	const own = ownSession(sessions)?.pid ?? 0
	const rows = sessions.map((s) => ({ ...s, verdict: keptReason(s, minMin, own) ?? 'would end' }))
	return { dir, minMin, rows }
}

/**
 * `idle` : list the open tabs and what `end-idle` would do. Touches nothing
 * @param {Object<string, any>} v
 * @returns {number} exit code
 */
function cmdIdle(v) {
	const { minMin, rows } = verdicts(v)
	if (v.json) return console.log(JSON.stringify(rows, null, 2)) ?? 0
	console.log(
		`open Claude tabs : ${rows.length} (idle means : no turn running for at least ${minMin} min, no sub-agent working)`,
	)
	for (const s of rows) console.log(`  ${sessionLine(s)}  → ${s.verdict}`)
	const n = rows.filter((s) => s.verdict === 'would end').length
	console.log(`${n} would be ended by end-idle --min ${minMin}`)
	console.log(
		'By hand : close the tab in VS Code or type /exit in it ; in a terminal `kill <pid>` ends one (never one busy).',
	)
	return 0
}

/**
 * `end-idle` : SIGTERM to each really idle session, re-checked just before each
 * @param {Object<string, any>} v
 * @returns {number} exit code
 */
function cmdEndIdle(v) {
	const { dir, minMin, rows } = verdicts(v)
	const dry = Boolean(v['dry-run'])
	let ended = 0
	let failed = 0
	for (const s of rows) {
		if (s.verdict !== 'would end') {
			console.log(`${sessionLine(s)}  → ${s.verdict}`)
			continue
		}
		if (dry) {
			console.log(`would end ${sessionLine(s)}`)
			ended++
			continue
		}
		const now = liveSessions(dir).find((x) => x.pid === s.pid && x.sid === s.sid)
		if (!now || keptReason(now, minMin, 0) !== null) {
			console.log(`skipped pid ${s.pid} : it changed since the list`)
			continue
		}
		try {
			process.kill(s.pid, 'SIGTERM')
			console.log(`ended ${sessionLine(s)}`)
			ended++
		} catch (e) {
			console.log(`FAILED pid ${s.pid} : ${e.code}`)
			failed++
		}
	}
	console.log(dry ? `${ended} would be ended` : `${ended} session(s) ended`)
	return failed ? 1 : 0
}

/**
 * Start this same `run` in its own process group, its output in a log, and return
 * @param {string} logFile
 * @returns {number} exit code
 */
function detach(logFile) {
	const fd = fs.openSync(logFile, 'a')
	const args = process.argv.slice(2).filter((a) => a !== '--detach')
	const env = { ...process.env, ACCOUNT_SWITCH_DETACHED: '1' }
	const child = spawn(process.execPath, [SELF, ...args], { detached: true, stdio: ['ignore', fd, fd], env })
	child.unref()
	console.log(`account-switch : detached, pid ${child.pid} — log : ${logFile}`)
	console.log('Write your handoff and end now : the switch happens when no session is live any more.')
	return 0
}

/**
 * `run` : stop line, wait, switch, remove the line, relaunch list
 * @param {Object<string, any>} v
 * @returns {Promise<number>} exit code
 */
async function cmdRun(v) {
	const timeoutMs = Number(v.timeout ?? 1800) * 1000
	const heartbeatMs = Number(v.heartbeat ?? 30) * 1000
	if (!(timeoutMs > 0) || !(heartbeatMs >= 50 && heartbeatMs <= 3600e3))
		bad('--timeout is seconds above 0 ; --heartbeat is seconds, 0.05 to 3600')
	const minMin = minOf(v, 0)
	const { dir, active, target, plans, sessions } = context(v, true)
	if (target === active) return say(`already on « ${active} » : nothing to do`) ?? 0
	const detached = process.env.ACCOUNT_SWITCH_DETACHED === '1'
	delete process.env.ACCOUNT_SWITCH_DETACHED
	if (v.detach && !detached) return detach(path.join(plans[0], 'account-switch.log'))
	const own = detached ? null : ownSession(sessions)
	if (own)
		bad(
			`this runs inside the live session pid ${own.pid} : it would wait for itself. Add --detach, write your handoff, end.`,
		)

	const stop = `stop account:${active}`
	const since = Date.now()
	const controls = plans.map((p) => ({ file: path.join(p, 'CONTROL'), created: false }))
	for (const c of controls) {
		const file = c.file
		c.created = addStop(file, stop)
		say(`CONTROL <- \`${stop}\` (${file})`)
	}
	for (const sig of ['SIGINT', 'SIGTERM']) {
		process.on(sig, () => {
			say(`interrupted (${sig}) : nothing was switched ; CONTROL keeps \`${stop}\` — remove the line to resume`)
			process.exit(1)
		})
	}
	say(`waiting for ${sessions.length} live session(s) to end, at most ${timeoutMs / 1000} s`)
	const left = await waitHandover({ dir, endIdle: Boolean(v['end-idle']), minMin, timeoutMs, heartbeatMs })
	if (left.length) {
		say(`TIMEOUT after ${timeoutMs / 1000} s — still running :`)
		for (const s of left) say(`  ${sessionLine(s)}`)
		say(`nothing was switched ; CONTROL keeps \`${stop}\` — remove the line to resume on « ${active} », or run again`)
		return 1
	}
	say(`no live session left : claude-account use ${target}`)
	const r = spawnSync('claude-account', ['use', target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
	const out = `${r.stdout || ''}${r.stderr || ''}`.trim()
	if (out) console.log(out)
	const now = activeSlot(dir)
	const status = r.status
	if (r.error || status !== 0 || now !== target) {
		say(`NOT SWITCHED — claude-account exited ${status ?? r.error?.code}, the active account is « ${now} »`)
		say(`CONTROL keeps \`${stop}\` — remove the line to resume on « ${active} », or run again`)
		return 1
	}
	for (const c of controls) removeStop(c.file, stop, c.created)
	say(`switched : « ${active} » -> « ${target} » ; \`${stop}\` removed from CONTROL`)
	say('VS Code : no « Reload Window » needed — the extension follows the account by itself')
	let next = ''
	for (const p of plans) {
		const list = relaunchList(p, since)
		const newest = list.next
		next ||= newest ?? ''
		say(`relaunch from : ${newest ?? '(no sessions/orchestrator-N.md)'}`)
		for (const f of list.written) say(`  written during the stop : ${f}`)
	}
	const then = v.then
	if (then) {
		const env = { ...process.env, ACCOUNT_SWITCH_NEXT: next }
		const child = spawn('sh', ['-c', then], { detached: true, stdio: 'inherit', env })
		child.unref()
		say(`then : started pid ${child.pid} — ${then}`)
	}
	return 0
}

/**
 * Parse the call and run it
 * @returns {Promise<number>} exit code
 */
async function main() {
	let parsed
	try {
		parsed = parseArgs({
			allowPositionals: true,
			options: {
				to: { type: 'string' },
				plan: { type: 'string', multiple: true },
				detach: { type: 'boolean' },
				'end-idle': { type: 'boolean' },
				'dry-run': { type: 'boolean' },
				json: { type: 'boolean' },
				min: { type: 'string' },
				timeout: { type: 'string' },
				heartbeat: { type: 'string' },
				then: { type: 'string' },
			},
		})
	} catch (e) {
		bad(e.message)
	}
	const cmd = parsed.positionals[0]
	if (cmd === 'plan') return cmdPlan(parsed.values)
	if (cmd === 'run') return cmdRun(parsed.values)
	if (cmd === 'idle') return cmdIdle(parsed.values)
	if (cmd === 'end-idle') return cmdEndIdle(parsed.values)
	return bad(cmd ? `unknown command « ${cmd} »` : 'a command is required')
}

if (process.argv[1] === SELF) process.exitCode = await main()
