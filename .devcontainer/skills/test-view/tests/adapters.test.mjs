import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseLine as pytestLine } from '../adapters/pytest.mjs'
import { parseLine as shLine } from '../adapters/sh.mjs'

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test-view.mjs')

/**
 * A throw-away project folder with `files`, and its own state folder.
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files
 * @returns {{ dir: string, state: string, run(args: string[], env?: object): { code: number, out: string }, end(): object }}
 */
function project(t, files) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-view-project-'))
	const state = fs.mkdtempSync(path.join(os.tmpdir(), 'test-view-state-'))
	t.after(() => {
		fs.rmSync(dir, { recursive: true, force: true })
		fs.rmSync(state, { recursive: true, force: true })
	})
	for (const name in files) {
		fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
		fs.writeFileSync(path.join(dir, name), files[name])
	}
	// Spawned by a test : the inner run must not report to this runner.
	const env = { ...process.env, TEST_VIEW_DIR: state, TEST_VIEW_PROJECT: 'demo' }
	delete env.NODE_TEST_CONTEXT
	return {
		dir,
		state,
		run(args, extra = {}) {
			const result = spawnSync(process.execPath, [CLI, ...args], {
				cwd: dir,
				env: { ...env, ...extra },
				encoding: 'utf8',
			})
			return { code: result.status, out: result.stdout + result.stderr }
		},
		end() {
			const runs = path.join(state, 'demo', 'runs')
			const log = fs.readdirSync(runs).filter((n) => n.endsWith('.jsonl'))[0]
			const lines = fs
				.readFileSync(path.join(runs, log), 'utf8')
				.trim()
				.split('\n')
				.map((l) => JSON.parse(l))
			return lines.at(-1)
		},
	}
}

test('node : the real runner through the reporter — counts, the failure with its message and line, a file that does not load', (t) => {
	const p = project(t, {
		'test/math/add.test.mjs':
			"import { test } from 'node:test'\nimport assert from 'node:assert/strict'\ntest('adds', () => assert.equal(1 + 1, 2))\ntest.skip('later', () => {})\n",
		'test/math/div.test.mjs':
			"import { test } from 'node:test'\nimport assert from 'node:assert/strict'\ntest('divides', () => {\n\tassert.equal(6 / 2, 4)\n})\n",
		'test/broken.test.mjs': "import { nothing } from './missing.mjs'\n",
	})
	const { code, out } = p.run(['run', 'node', 'test/**/*.test.mjs'])
	assert.equal(code, 1)
	assert.match(
		out,
		/ÉCHEC math\/div\.test\.mjs › divides\n {2}Expected values to be strictly equal:\n {2}3 !== 4\n {2}à test\/math\/div\.test\.mjs:4:\d+\n/,
	)
	assert.match(out, /ÉCHEC broken\.test\.mjs › \(le fichier n’a pas chargé ou a quitté en erreur\)\n {2}.*missing\.mjs/)
	assert.match(out, /^3 fichiers · 1 ok · 2 échec · 1 ignoré · \d+ s$/m)
	assert.match(out, /^par dossier : (\(racine\) 0\/1|math 1\/2) · (\(racine\) 0\/1|math 1\/2)$/m)
	const end = p.end()
	assert.deepEqual(
		{ type: end.type, pass: end.pass, fail: end.fail, skip: end.skip, files: end.files },
		{ type: 'end', pass: 1, fail: 2, skip: 1, files: 3 },
	)
})

test('node : a green run exits 0, and the second run knows the expected end', (t) => {
	const p = project(t, { 'test/a.test.mjs': "import { test } from 'node:test'\ntest('a', () => {})\n" })
	assert.equal(p.run(['run', 'node']).code, 0)
	const second = p.run(['run', 'node'])
	assert.equal(second.code, 0)
	assert.match(second.out, /^\[1\/1\] · 1 ok · 0 échec · \d+ s \/ ~\d+ s/m)
	assert.match(second.out, /\(prévu ~\d+ s\)/)
})

test('sh : each PASS / FAIL / ✔ / ✘ line is a check ; a non-zero exit with no failing line fails the file', (t) => {
	const p = project(t, {
		'a.test.sh': 'echo "PASS one"\necho "  ✔ two"\necho "ok   three"\n',
		'b.test.sh': 'echo "PASS one"\necho "FAIL two: expected x" >&2\nexit 1\n',
		'c.test.sh': 'echo "PASS one"\necho "boom"\nexit 3\n',
	})
	const { code, out } = p.run(['run', 'sh', 'a.test.sh', 'b.test.sh', 'c.test.sh'])
	assert.equal(code, 1)
	assert.match(out, /ÉCHEC b\.test\.sh › two: expected x\n/)
	assert.match(out, /ÉCHEC c\.test\.sh › \(le fichier n’a pas chargé ou a quitté en erreur\)\n {2}sortie 3 : boom\n/)
	assert.match(out, /^3 fichiers · 5 ok · 2 échec · 0 ignoré/m)
	assert.deepEqual(shLine('  ✘ firewall blocks x'), { ok: false, name: 'firewall blocks x' })
	assert.deepEqual(shLine('ok   above thresholds: silent'), { ok: true, name: 'above thresholds: silent' })
	assert.equal(shLine('okay this is prose'), null)
})

test('pytest : the -v lines parsed with their file, name and status', () => {
	assert.deepEqual(pytestLine('tests/test_dates.py::test_weekend PASSED                    [ 50%]'), {
		file: 'tests/test_dates.py',
		name: 'test_weekend',
		ok: true,
		skip: false,
	})
	assert.deepEqual(pytestLine('tests/test_dates.py::TestX::test_y[2-3] FAILED              [100%]'), {
		file: 'tests/test_dates.py',
		name: 'TestX::test_y[2-3]',
		ok: false,
		skip: false,
	})
	assert.equal(pytestLine('tests/test_a.py::test_z SKIPPED (no db)                       [ 10%]').skip, true)
	assert.equal(pytestLine('collected 3 items'), null)
})

// pytest is not installed in this container : a stand-in prints pytest's own output format, for
// the collect pass and for the run, so the adapter's plumbing (two passes, file changes, the
// summary line) runs end to end. The parsing of real lines is the test above.
test('pytest : collect then run, files ended on a path change, the summary line passed through', (t) => {
	const fake = [
		'#!/bin/sh',
		'case "$*" in *--collect-only*)',
		'  printf "tests/test_a.py::test_one\\ntests/test_a.py::test_two\\ntests/test_b.py::test_three\\n\\n3 tests collected in 0.01s\\n"; exit 0 ;; esac',
		'printf "============================= test session starts ==============================\\ncollected 3 items\\n\\n"',
		'printf "tests/test_a.py::test_one PASSED    [ 33%%]\\ntests/test_a.py::test_two FAILED    [ 66%%]\\ntests/test_b.py::test_three PASSED    [100%%]\\n"',
		'printf "=========================== short test summary info ============================\\nFAILED tests/test_a.py::test_two - assert 1 == 2\\n"',
		'exit 1',
	].join('\n')
	const p = project(t, { 'fake-pytest': fake })
	fs.chmodSync(path.join(p.dir, 'fake-pytest'), 0o755)
	const { code, out } = p.run(['run', 'pytest'], { TEST_VIEW_PYTEST: path.join(p.dir, 'fake-pytest') })
	assert.equal(code, 1)
	assert.match(out, /^\[1\/2\] .*1 ok · 1 échec/m)
	assert.match(out, /ÉCHEC test_a\.py › test_two\n/)
	assert.match(out, / {2}tests\/test_a\.py::test_two — assert 1 == 2\n/)
	assert.match(out, /^2 fichiers · 2 ok · 1 échec/m)
})

test('a run where no test ran fails : no file, or only a wrong glob', (t) => {
	const p = project(t, {})
	const node = p.run(['run', 'node'])
	assert.equal(node.code, 1)
	assert.match(
		node.out,
		/^0 fichiers · 0 ok · 0 échec · 0 ignoré · \d+ s\naucun test n’a tourné — un passage qui ne teste rien est un échec$/m,
	)
	assert.equal(p.run(['run', 'sh']).code, 1)
})

test('a bad command line exits 2 with the help', (t) => {
	const p = project(t, {})
	const { code, out } = p.run(['run', 'cargo'])
	assert.equal(code, 2)
	assert.match(out, /unknown runner « cargo »/)
	assert.match(out, /test-view\.mjs run node/)
	assert.match(p.run(['map', '/no/such/folder']).out, /no folder \/no\/such\/folder/)
})
