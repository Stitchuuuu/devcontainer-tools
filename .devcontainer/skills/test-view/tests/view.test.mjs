import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createView, expectedWall, lineOf } from '../view.mjs'

/**
 * A fresh state folder for the test, and a fake output stream.
 * @param {import('node:test').TestContext} t
 * @param {boolean} tty
 * @returns {{ dir: string, out: { isTTY: boolean, columns: number, text: string, write(s: string): void } }}
 */
function setup(t, tty = false) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-view-'))
	const before = process.env.TEST_VIEW_DIR
	process.env.TEST_VIEW_DIR = dir
	t.after(() => {
		process.env.TEST_VIEW_DIR = before
		if (before === undefined) delete process.env.TEST_VIEW_DIR
		fs.rmSync(dir, { recursive: true, force: true })
	})
	const out = { isTTY: tty, columns: 200, text: '', write: (s) => (out.text += s) }
	return { dir, out }
}

const records = (log) =>
	fs
		.readFileSync(log, 'utf8')
		.trim()
		.split('\n')
		.map((line) => JSON.parse(line))

test('the line : done / total, the oldest running file, counts, elapsed / expected', () => {
	const snap = {
		done: 23,
		total: 55,
		pass: 312,
		fail: 0,
		running: ['test/chat-projects.test.mjs', 'test/a.test.mjs'],
		elapsed: 14_200,
		expected: 26_000,
	}
	assert.equal(lineOf(snap), '[23/55] chat-projects.test.mjs +1 · 312 ok · 0 échec · 14 s / ~26 s')
	assert.equal(lineOf({ ...snap, running: [], expected: null }), '[23/55] · 312 ok · 0 échec · 14 s / ? (1er passage)')
	assert.equal(
		lineOf({ ...snap, elapsed: 40_000 }),
		'[23/55] chat-projects.test.mjs +1 · 312 ok · 0 échec · 40 s / ~26 s (dépassé)',
	)
	assert.equal(lineOf({ ...snap, elapsed: 125_000, expected: null }).includes('2 min 05 s'), true)
})

test('the expected wall : medians of the files times the usual wall / sum ratio', () => {
	const history = {
		files: { a: [1000, 3000, 2000], b: [4000] },
		runs: [
			{ files: 2, sum: 6000, wall: 3000 },
			{ files: 40, sum: 6000, wall: 600 },
		],
	}
	// The two-file run says the ratio (0.5), not the forty-file one (0.1).
	assert.equal(expectedWall(history, ['a', 'b']), 3000)
	// An unknown file counts as the mean of the known ones : (2000 + 4000) / 2.
	assert.equal(expectedWall(history, ['a', 'new']), 2500)
	assert.equal(expectedWall({ files: {}, runs: [] }, ['a']), null)
	// A suite of a few milliseconds says « ~1 s », not « ~0 s (dépassé) ».
	assert.equal(expectedWall({ files: { a: [2] }, runs: [{ files: 1, sum: 2, wall: 3 }] }, ['a']), 1000)
})

test('a run : one line per update off a terminal, the failure named, JSONL and history written', (t) => {
	const { dir, out } = setup(t)
	let clock = 1000
	const view = createView({ project: 'demo', runner: 'node', out, now: () => clock, timers: false })
	view.add('test/a.test.mjs')
	view.add('test/b.test.mjs')
	view.start('test/a.test.mjs')
	view.start('test/b.test.mjs')
	view.test('test/a.test.mjs', { name: 'adds', ok: true })
	clock = 3000
	view.end('test/a.test.mjs', { ok: true, ms: 2000 })
	view.test('test/b.test.mjs', {
		name: 'divides',
		ok: false,
		message: 'Expected 2\nbut got 3',
		location: 'test/b.test.mjs:4:3',
	})
	clock = 5000
	view.end('test/b.test.mjs', { ok: false, ms: 4000 })
	const summary = view.finish()

	const lines = out.text.trim().split('\n')
	assert.equal(lines[0], '[1/2] b.test.mjs · 1 ok · 0 échec · 2 s / ? (1er passage)')
	assert.equal(lines[1], 'ÉCHEC b.test.mjs › divides')
	assert.equal(lines[2], '  Expected 2')
	assert.equal(lines[3], '  but got 3')
	assert.equal(lines[4], '  à test/b.test.mjs:4:3')
	assert.equal(lines[5], '[2/2] · 1 ok · 1 échec · 4 s / ? (1er passage)')
	assert.equal(lines[6], '2 fichiers · 1 ok · 1 échec · 0 ignoré · 4 s')
	assert.equal(lines[7], 'les plus lents : b.test.mjs 4.0 s · a.test.mjs 2.0 s')
	assert.deepEqual(
		{ pass: summary.pass, fail: summary.fail, files: summary.files, wall: summary.wall },
		{ pass: 1, fail: 1, files: 2, wall: 4000 },
	)

	const log = records(view.log)
	assert.deepEqual(
		log.map((r) => r.type),
		['start', 'file-start', 'file-start', 'file-end', 'progress', 'fail', 'file-end', 'progress', 'end'],
	)
	assert.deepEqual(log[5], {
		t: 2000,
		type: 'fail',
		file: 'test/b.test.mjs',
		name: 'divides',
		message: 'Expected 2\nbut got 3',
		location: 'test/b.test.mjs:4:3',
	})
	assert.equal(log.at(-1).fail, 1)

	const history = JSON.parse(fs.readFileSync(path.join(dir, 'demo', 'history.json'), 'utf8')).node
	assert.deepEqual(history.files, { 'test/a.test.mjs': [2000], 'test/b.test.mjs': [4000] })
	assert.deepEqual(history.runs, [{ files: 2, sum: 6000, wall: 4000 }])

	// The next run knows how long it should take.
	const next = createView({ project: 'demo', runner: 'node', out, now: () => clock, timers: false })
	next.add('test/a.test.mjs')
	next.add('test/b.test.mjs')
	assert.equal(next.snapshot().expected, 4000)
	next.finish()
})

test('a file that fails with no failing test is named, with its last stderr line', (t) => {
	const { out } = setup(t)
	const view = createView({ project: 'demo', runner: 'node', out, now: () => 0, timers: false })
	view.start('test/broken.test.mjs')
	view.output('test/broken.test.mjs', 'SyntaxError: Unexpected token\n')
	view.end('test/broken.test.mjs', { ok: false, ms: 10 })
	assert.equal(view.finish().fail, 1)
	assert.match(
		out.text,
		/ÉCHEC broken\.test\.mjs › \(le fichier n’a pas chargé ou a quitté en erreur\)\n {2}SyntaxError: Unexpected token\n/,
	)
})

test('a hang is named after the quiet time, with the files still running', (t) => {
	const { out } = setup(t)
	let clock = 0
	const view = createView({ project: 'demo', runner: 'node', out, now: () => clock, hangMs: 30_000, timers: false })
	view.start('test/slow.test.mjs')
	clock = 29_000
	view.tick()
	assert.doesNotMatch(out.text, /rien depuis/)
	clock = 31_000
	view.tick()
	assert.match(out.text, /rien depuis 31 s — tourne encore : slow\.test\.mjs \(depuis 31 s\)\n/)
	assert.deepEqual(records(view.log).find((r) => r.type === 'hang').running, ['test/slow.test.mjs'])
	view.finish()
})

test('on a terminal the line is redrawn in place, a failure printed above it', (t) => {
	const { out } = setup(t, true)
	const view = createView({ project: 'demo', runner: 'node', out, now: () => 0, timers: false })
	view.start('test/a.test.mjs')
	view.test('test/a.test.mjs', { name: 'x', ok: false })
	view.end('test/a.test.mjs', { ok: false, ms: 1 })
	assert.match(out.text, /^ÉCHEC a\.test\.mjs › x\n\r\x1b\[K\[0\/1\] a\.test\.mjs .*\r\x1b\[K\[1\/1\] /)
	assert.doesNotMatch(out.text.split('ÉCHEC')[1], /\n\[1\/1\]/)
	view.finish()
})
