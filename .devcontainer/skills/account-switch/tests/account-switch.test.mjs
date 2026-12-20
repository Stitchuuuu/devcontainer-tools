// account-switch, run as a process against a stand-in `claude-account` and a
// throwaway registry : the container's own account is never touched.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLI = path.join(HERE, '..', 'account-switch.mjs')
const REAL_ACTIVE = '/home/node/.claude/.active-account'
const LIST = '* meitogi      b@example.test\n  default      a@example.test\n  empty        (not signed in)'

/**
 * The container's real active-account file, as text
 * @returns {string}
 */
const realActive = () => (fs.existsSync(REAL_ACTIVE) ? fs.readFileSync(REAL_ACTIVE, 'utf8') : '(absent)')

let realBefore = ''
const sleepers = []
before(() => {
	realBefore = realActive()
})
after(() => {
	for (const s of sleepers) s.kill('SIGKILL')
	assert.equal(realActive(), realBefore, 'the container’s real .active-account moved during the suite')
})

/**
 * A throwaway world : a CLI state folder on « meitogi », a plan with three orchestrator files
 * @returns {{local: string, plan: string, log: string, env: Object<string, string>}}
 */
function world() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'acct-switch-'))
	const local = path.join(root, 'claude')
	const plan = path.join(root, 'plan')
	fs.mkdirSync(path.join(local, 'sessions'), { recursive: true })
	fs.mkdirSync(path.join(plan, 'sessions'), { recursive: true })
	fs.mkdirSync(path.join(plan, 'reports'))
	fs.writeFileSync(path.join(local, '.active-account'), 'meitogi\n')
	for (const n of [9, 10, 11]) fs.writeFileSync(path.join(plan, 'sessions', `orchestrator-${n}.md`), '# brief\n')
	const old = new Date(Date.now() - 3600e3)
	for (const n of [9, 10, 11]) fs.utimesSync(path.join(plan, 'sessions', `orchestrator-${n}.md`), old, old)
	const log = path.join(root, 'stub.log')
	fs.accessSync(path.join(HERE, 'stub', 'claude-account'), fs.constants.X_OK)
	const env = {
		...process.env,
		PATH: `${path.join(HERE, 'stub')}:${process.env.PATH}`,
		LOCAL_DIR: local,
		STUB_LOG: log,
		STUB_LIST: LIST,
		STUB_PIDS: '',
		ACCOUNT_SWITCH_DETACHED: '',
	}
	return { local, plan, log, env }
}

/**
 * A live « session » : a real process with its registry file
 * @param {{local: string, env: Object<string, string>}} w
 * @param {string} status `busy` or `idle`
 * @param {string} name
 * @param {number} [idleMin] minutes since the status last changed
 * @returns {import('node:child_process').ChildProcess}
 */
function session(w, status, name, idleMin = 3) {
	const p = spawn('sleep', ['120'], { stdio: 'ignore' })
	sleepers.push(p)
	const entry = {
		pid: p.pid,
		sessionId: `${name}-0000-0000`,
		status,
		statusUpdatedAt: Date.now() - idleMin * 60e3,
		name,
	}
	fs.writeFileSync(path.join(w.local, 'sessions', `${p.pid}.json`), JSON.stringify(entry))
	w.env.STUB_PIDS = `${w.env.STUB_PIDS} ${p.pid}`.trim()
	return p
}

/**
 * A sub-agent of a session, as the CLI writes it : `meta.json` and a `.jsonl` touched now
 * @param {{local: string}} w
 * @param {string} name the session's name (its id is `<name>-0000-0000`)
 * @param {boolean} finished
 * @returns {void}
 */
function subagent(w, name, finished) {
	const dir = path.join(w.local, 'projects', 'p', `${name}-0000-0000`, 'subagents')
	fs.mkdirSync(dir, { recursive: true })
	fs.writeFileSync(path.join(dir, 'agent-a1.meta.json'), JSON.stringify(finished ? { finished: true } : {}))
	fs.writeFileSync(path.join(dir, 'agent-a1.jsonl'), '{}\n')
}

/**
 * Start the program ; `seen(text)` resolves once its output holds the text
 * @param {string[]} args
 * @param {Object<string, string>} env
 * @returns {{done: Promise<{code: number, out: string}>, seen: (text: string) => Promise<void>, child: import('node:child_process').ChildProcess}}
 */
function start(args, env) {
	const child = spawn(process.execPath, [CLI, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] })
	let out = ''
	const waiters = []
	/**
	 * Add a chunk and release whoever waited for text it completes
	 * @param {Buffer} chunk
	 * @returns {void}
	 */
	const feed = (chunk) => {
		out += chunk
		for (const w of waiters) if (out.includes(w.text)) w.resolve()
	}
	child.stdout.on('data', feed)
	child.stderr.on('data', feed)
	const done = new Promise((resolve) => child.on('close', (code) => resolve({ code, out })))
	/**
	 * Wait for a text in the output ; rejects if the program ends without it
	 * @param {string} text
	 * @returns {Promise<void>}
	 */
	const seen = (text) =>
		new Promise((resolve, reject) => {
			if (out.includes(text)) return resolve()
			waiters.push({ text, resolve })
			done.then(() => (out.includes(text) ? resolve() : reject(new Error(`ended without « ${text} » :\n${out}`))))
		})
	return { done, seen, child }
}

/**
 * The stand-in's calls, one per line ; empty when it was never called
 * @param {{log: string}} w
 * @returns {string[]}
 */
const calls = (w) => (fs.existsSync(w.log) ? fs.readFileSync(w.log, 'utf8').trim().split('\n') : [])

/**
 * Wait until a file exists and holds a text, failing loudly after 5 s
 * @param {string} file
 * @param {string} text
 * @returns {Promise<string>}
 */
async function fileHolds(file, text) {
	for (let i = 0; i < 100; i++) {
		const body = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
		if (body.includes(text)) return body
		await new Promise((r) => setTimeout(r, 50))
	}
	throw new Error(`${file} never held « ${text} »`)
}

test('plan prints the steps and touches nothing', async () => {
	const w = world()
	const s = session(w, 'busy', 'orch')
	const r = await start(['plan', '--to', 'default', '--plan', w.plan], w.env).done
	assert.equal(r.code, 0)
	assert.match(r.out, /active account : meitogi/)
	assert.match(r.out, new RegExp(`pid ${s.pid} · busy · orch-000 · orch`))
	assert.match(r.out, /append `stop account:meitogi` to .*plan\/CONTROL/)
	assert.match(r.out, /orchestrator-11\.md/)
	assert.ok(!r.out.includes('example.test'), 'an e-mail was printed')
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.deepEqual(calls(w), ['list | live:' + s.pid])
	assert.equal(fs.readFileSync(path.join(w.local, '.active-account'), 'utf8'), 'meitogi\n')
})

test('a live session blocks the switch ; use is called once, after it ended, and the line goes', async () => {
	const w = world()
	const s = session(w, 'busy', 'orch')
	const control = path.join(w.plan, 'CONTROL')
	const marker = path.join(w.plan, 'then-ran')
	const run = start(
		['run', '--to', 'default', '--plan', w.plan, '--then', `echo "$ACCOUNT_SWITCH_NEXT" > ${marker}`],
		w.env,
	)
	await run.seen('waiting for 1 live session')
	assert.equal(fs.readFileSync(control, 'utf8'), 'stop account:meitogi\n')
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0, 'use was called while a session was live')
	fs.writeFileSync(path.join(w.plan, 'reports', 'session-9.md'), 'handoff\n')
	s.kill()
	const r = await run.done
	assert.equal(r.code, 0, r.out)
	assert.deepEqual(
		calls(w).filter((c) => c.startsWith('use')),
		['use default | live:'],
	)
	assert.ok(!fs.existsSync(control), 'the CONTROL file this run created is still there')
	assert.ok(!fs.existsSync(path.join(w.local, '.active-account')), 'default = no .active-account')
	assert.match(r.out, /relaunch from : .*orchestrator-11\.md/)
	assert.match(r.out, /written during the stop : .*reports\/session-9\.md/)
	assert.ok(!r.out.includes('orchestrator-9.md'), 'an old file was listed as written during the stop')
	assert.match(await fileHolds(marker, 'orchestrator'), /orchestrator-11\.md/)
})

test('a timeout fails with the name of the session still running, and switches nothing', async () => {
	const w = world()
	const s = session(w, 'busy', 'long-job')
	const marker = path.join(w.plan, 'then-ran')
	const r = await start(
		['run', '--to', 'default', '--plan', w.plan, '--timeout', '0.3', '--heartbeat', '0.1', '--then', `touch ${marker}`],
		w.env,
	).done
	assert.equal(r.code, 1)
	assert.match(r.out, /waiting \(0 s\) — 1 session\(s\) still running/)
	assert.match(r.out, new RegExp(`TIMEOUT after 0.3 s[^]*pid ${s.pid} · busy · long-job · long-job`))
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
	assert.equal(fs.readFileSync(path.join(w.plan, 'CONTROL'), 'utf8'), 'stop account:meitogi\n')
	assert.equal(fs.readFileSync(path.join(w.local, '.active-account'), 'utf8'), 'meitogi\n')
	assert.ok(!fs.existsSync(marker), '--then ran without a switch')
})

test('a bare stop already in CONTROL is kept, and so is an old-form line', async () => {
	const w = world()
	const control = path.join(w.plan, 'CONTROL')
	fs.writeFileSync(control, 'stop\nmax 80\n')
	const r = await start(['run', '--to', 'default', '--plan', w.plan], w.env).done
	assert.equal(r.code, 0, r.out)
	assert.equal(fs.readFileSync(control, 'utf8'), 'stop\nmax 80\n')
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 1)
})

test('an unknown or signed-out target is refused before anything is written', async () => {
	const w = world()
	for (const [slot, why] of [
		['nope', /unknown account « nope » — known : meitogi, default, empty/],
		['empty', /not signed in/],
	]) {
		const r = await start(['run', '--to', slot, '--plan', w.plan], w.env).done
		assert.equal(r.code, 2)
		assert.match(r.out, why)
	}
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
})

test('inside a live session, run refuses without --detach', async () => {
	const w = world()
	const me = { pid: process.pid, sessionId: 'self-0000', status: 'busy', name: 'me' }
	fs.writeFileSync(path.join(w.local, 'sessions', `${process.pid}.json`), JSON.stringify(me))
	const r = await start(['run', '--to', 'default', '--plan', w.plan, '--timeout', '1'], w.env).done
	assert.equal(r.code, 2)
	assert.match(r.out, new RegExp(`inside the live session pid ${process.pid}`))
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
})

test('--detach returns at once and the switch happens when the session ends', async () => {
	const w = world()
	const s = session(w, 'busy', 'orch')
	const marker = path.join(w.plan, 'then-ran')
	const then = `echo "then[$ACCOUNT_SWITCH_DETACHED]" > ${marker}`
	const r = await start(
		['run', '--to', 'default', '--plan', w.plan, '--detach', '--timeout', '5', '--then', then],
		w.env,
	).done
	assert.equal(r.code, 0)
	assert.match(r.out, /detached, pid \d+ — log : .*account-switch\.log/)
	const log = path.join(w.plan, 'account-switch.log')
	await fileHolds(log, 'waiting for 1 live session')
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
	s.kill()
	await fileHolds(log, 'switched : « meitogi » -> « default »')
	assert.deepEqual(
		calls(w).filter((c) => c.startsWith('use')),
		['use default | live:'],
	)
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.equal(await fileHolds(marker, 'then'), 'then[]\n', 'the detached marker leaked into --then')
})

test('--end-idle ends an idle session and never a busy one', async () => {
	const w = world()
	const idle = session(w, 'idle', 'tab')
	const busy = session(w, 'busy', 'job')
	const r = await start(['run', '--to', 'default', '--plan', w.plan, '--end-idle', '--timeout', '1'], w.env).done
	assert.equal(r.code, 1)
	assert.equal(idle.signalCode, 'SIGTERM', 'the idle session was not ended')
	assert.match(r.out, new RegExp(`ending the idle session pid ${idle.pid} · idle 3 min`))
	assert.match(r.out, new RegExp(`TIMEOUT[^]*pid ${busy.pid} · busy`))
	assert.ok(!new RegExp(`TIMEOUT[^]*pid ${idle.pid} `).test(r.out), 'the ended session is still named')
	assert.equal(busy.exitCode, null, 'the busy session was touched')
	assert.equal(busy.signalCode, null, 'the busy session was touched')
})

test('without --end-idle an idle session is waited for, not ended', async () => {
	const w = world()
	const idle = session(w, 'idle', 'tab')
	const r = await start(['run', '--to', 'default', '--plan', w.plan, '--timeout', '0.7'], w.env).done
	assert.equal(r.code, 1)
	assert.match(r.out, new RegExp(`TIMEOUT[^]*pid ${idle.pid} · idle 3 min`))
	assert.equal(idle.signalCode, null)
})

test('when the account tool refuses, the run fails and the stop line stays', async () => {
	const w = world()
	const r = await start(['run', '--to', 'default', '--plan', w.plan], { ...w.env, STUB_REFUSE: '1' }).done
	assert.equal(r.code, 1)
	assert.match(r.out, /NOT SWITCHED — claude-account exited 1, the active account is « meitogi »/)
	assert.equal(fs.readFileSync(path.join(w.plan, 'CONTROL'), 'utf8'), 'stop account:meitogi\n')
})

test('a registry file whose pid was recycled is not a session', async () => {
	const w = world()
	const stale = { pid: process.pid, sessionId: 'old-0000', status: 'busy', procStart: '1', name: 'gone' }
	fs.writeFileSync(path.join(w.local, 'sessions', `${process.pid}.json`), JSON.stringify(stale))
	const r = await start(['run', '--to', 'default', '--plan', w.plan], w.env).done
	assert.equal(r.code, 0, r.out)
	assert.match(r.out, /waiting for 0 live session/)
})

test('already on the target : nothing is written or called', async () => {
	const w = world()
	const r = await start(['run', '--to', 'meitogi', '--plan', w.plan], w.env).done
	assert.equal(r.code, 0)
	assert.match(r.out, /already on « meitogi »/)
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.deepEqual(calls(w), ['list | live:'])
})

test('two plans both get the line and both lose it ; a line already there goes too', async () => {
	const w = world()
	const other = path.join(path.dirname(w.plan), 'other')
	fs.mkdirSync(other)
	fs.writeFileSync(path.join(other, 'CONTROL'), 'stop account:meitogi\nstop-at week 85\n')
	const s = session(w, 'busy', 'orch')
	const run = start(['run', '--to', 'default', '--plan', w.plan, '--plan', other], w.env)
	await run.seen('waiting for 1 live session')
	assert.equal(fs.readFileSync(path.join(w.plan, 'CONTROL'), 'utf8'), 'stop account:meitogi\n')
	assert.equal(fs.readFileSync(path.join(other, 'CONTROL'), 'utf8'), 'stop account:meitogi\nstop-at week 85\n')
	s.kill()
	const r = await run.done
	assert.equal(r.code, 0, r.out)
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.equal(fs.readFileSync(path.join(other, 'CONTROL'), 'utf8'), 'stop-at week 85\n')
})

test('a plan that is not a folder, or a heartbeat out of range, is a bad call', async () => {
	const w = world()
	const file = path.join(w.plan, 'sessions', 'orchestrator-9.md')
	const a = await start(['run', '--to', 'default', '--plan', w.plan, '--plan', file], w.env).done
	assert.equal(a.code, 2)
	assert.match(a.out, /no such plan folder : .*orchestrator-9\.md/)
	const b = await start(['run', '--to', 'default', '--plan', w.plan, '--heartbeat', '9999999'], w.env).done
	assert.equal(b.code, 2)
	assert.match(b.out, /--heartbeat is seconds, 0\.05 to 3600/)
	assert.ok(!fs.existsSync(path.join(w.plan, 'CONTROL')))
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
})

test('interrupted while waiting, the run says the stop line stays', async () => {
	const w = world()
	session(w, 'busy', 'orch')
	const run = start(['run', '--to', 'default', '--plan', w.plan], w.env)
	await run.seen('waiting for 1 live session')
	run.child.kill('SIGTERM')
	const r = await run.done
	assert.equal(r.code, 1)
	assert.match(r.out, /interrupted \(SIGTERM\) : nothing was switched/)
	assert.equal(fs.readFileSync(path.join(w.plan, 'CONTROL'), 'utf8'), 'stop account:meitogi\n')
	assert.equal(calls(w).filter((c) => c.startsWith('use')).length, 0)
})

/**
 * Three sessions for the idle tests : busy, idle 5 min, idle 60 min
 * @param {ReturnType<typeof world>} w
 * @returns {{busy: any, fresh: any, old: any}}
 */
function trio(w) {
	return { busy: session(w, 'busy', 'job'), fresh: session(w, 'idle', 'fresh', 5), old: session(w, 'idle', 'old', 60) }
}

test('idle names each tab and what end-idle would do, touching nothing', async () => {
	const w = world()
	const t = trio(w)
	const r = await start(['idle', '--min', '30'], w.env).done
	assert.equal(r.code, 0, r.out)
	assert.match(r.out, new RegExp(`pid ${t.old.pid} · idle 60 min[^\n]*would end`))
	assert.match(r.out, new RegExp(`pid ${t.fresh.pid} · idle 5 min[^\n]*kept \\(idle < 30 min\\)`))
	assert.match(r.out, new RegExp(`pid ${t.busy.pid} · busy[^\n]*kept \\(busy\\)`))
	assert.match(r.out, /1 would be ended by end-idle --min 30/)
	assert.match(r.out, /kill <pid>/)
	for (const p of Object.values(t)) assert.equal(p.signalCode, null)
	assert.deepEqual(calls(w), [], 'idle called claude-account')
})

test('idle --json is the same verdicts as data', async () => {
	const w = world()
	const t = trio(w)
	const r = await start(['idle', '--json'], w.env).done
	const rows = JSON.parse(r.out)
	assert.equal(rows.find((x) => x.pid === t.old.pid).verdict, 'would end')
	assert.equal(rows.find((x) => x.pid === t.busy.pid).verdict, 'kept (busy)')
})

test('end-idle --min 30 ends the 60-minute tab only', async () => {
	const w = world()
	const t = trio(w)
	const r = await start(['end-idle', '--min', '30'], w.env).done
	assert.equal(r.code, 0, r.out)
	assert.match(r.out, new RegExp(`ended pid ${t.old.pid}`))
	assert.match(r.out, /1 session\(s\) ended/)
	await new Promise((x) => setTimeout(x, 200))
	assert.equal(t.old.signalCode, 'SIGTERM')
	assert.equal(t.fresh.signalCode, null)
	assert.equal(t.busy.signalCode, null)
	assert.deepEqual(calls(w), [])
})

test('a tab whose sub-agent still runs is kept ; a finished one is not', async () => {
	const w = world()
	const run = session(w, 'idle', 'run', 60)
	const done = session(w, 'idle', 'done', 60)
	subagent(w, 'run', false)
	subagent(w, 'done', true)
	const r = await start(['end-idle', '--min', '30'], w.env).done
	assert.match(
		r.out,
		new RegExp(`pid ${run.pid} · idle 60 min · sub-agents running[^\n]*kept \\(sub-agents running\\)`),
	)
	await new Promise((x) => setTimeout(x, 200))
	assert.equal(run.signalCode, null)
	assert.equal(done.signalCode, 'SIGTERM')
})

test('end-idle --dry-run kills nothing ; a bad --min exits 2', async () => {
	const w = world()
	const t = trio(w)
	const r = await start(['end-idle', '--min', '30', '--dry-run'], w.env).done
	assert.equal(r.code, 0)
	assert.match(r.out, /would end pid/)
	await new Promise((x) => setTimeout(x, 200))
	assert.equal(t.old.signalCode, null)
	for (const cmd of ['idle', 'end-idle']) {
		const bad = await start([cmd, '--min', 'abc'], w.env).done
		assert.equal(bad.code, 2, bad.out)
	}
})

test('run --end-idle keeps a session whose sub-agents run and names it at the timeout', async () => {
	const w = world()
	const kept = session(w, 'idle', 'kept', 60)
	const gone = session(w, 'idle', 'gone', 60)
	subagent(w, 'kept', false)
	const r = await start(['run', '--to', 'default', '--plan', w.plan, '--end-idle', '--timeout', '1'], w.env).done
	assert.equal(r.code, 1)
	assert.equal(gone.signalCode, 'SIGTERM')
	assert.equal(kept.signalCode, null)
	assert.match(r.out, new RegExp(`TIMEOUT[^]*pid ${kept.pid} · idle 60 min · sub-agents running`))
})
