import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test-view.mjs')

test('watch : waits for a run, then follows its lines, its failure and its end', async (t) => {
	const state = fs.mkdtempSync(path.join(os.tmpdir(), 'test-view-watch-'))
	t.after(() => fs.rmSync(state, { recursive: true, force: true }))
	const child = spawn(process.execPath, [CLI, 'watch', 'demo'], { env: { ...process.env, TEST_VIEW_DIR: state } })
	let out = ''
	child.stdout.on('data', (chunk) => (out += chunk))
	const until = async (pattern) => {
		for (let i = 0; i < 100 && !pattern.test(out); i++) await new Promise((r) => setTimeout(r, 50))
		assert.match(out, pattern)
	}
	await until(/aucun passage de demo encore/)

	const runs = path.join(state, 'demo', 'runs')
	fs.mkdirSync(runs, { recursive: true })
	const log = path.join(runs, '2026-12-18T10-00-00-000Z-1.jsonl')
	const base = { running: ['test/a.test.mjs'], expected: 26_000 }
	const lines = [
		{ t: 0, type: 'start', project: 'demo', runner: 'node', cwd: '/w' },
		{ t: 900, type: 'progress', done: 1, total: 2, pass: 3, fail: 0, skip: 0, elapsed: 900, ...base },
		{ t: 950, type: 'fail', file: 'test/a.test.mjs', name: 'adds', message: 'Expected 2\nmore', location: null },
	]
	fs.writeFileSync(log, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
	await until(/\[1\/2\] a\.test\.mjs · 3 ok · 0 échec · 1 s \/ ~26 s\nÉCHEC test\/a\.test\.mjs › adds — Expected 2\n/)

	const end = {
		t: 2000,
		type: 'end',
		done: 2,
		total: 2,
		pass: 3,
		fail: 1,
		skip: 0,
		elapsed: 2000,
		running: [],
		expected: 26_000,
	}
	fs.appendFileSync(log, `${JSON.stringify(end)}\n`)
	const code = await new Promise((resolve) => child.on('close', resolve))
	assert.equal(code, 0)
	assert.match(out, /\[2\/2\] · 3 ok · 1 échec · 2 s \/ ~26 s\nfini : 3 ok · 1 échec · 0 ignoré — .*\.jsonl\n$/)
})
