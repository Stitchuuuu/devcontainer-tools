// The test runner : what a change selects, by layer, and the full-suite rule
// of a release. Every case runs in a temporary git copy of fixtures/scoped.

import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { GATE, ROOT, git, run, tempCopy, tempRepo } from './helpers.mjs'

const PROGRAM = path.join(GATE, 'run-tests.mjs')

/**
 * Runs the runner in a fixture copy with its own config.
 * @param {string} dir
 * @param {string[]} args
 * @returns {{ code: number | null, out: string, err: string }}
 */
const tests = (dir, ...args) => run(dir, PROGRAM, [...args, '--config', 'rules.config.mjs'])

/**
 * Appends a line to a file of a fixture copy.
 * @param {string} dir
 * @param {string} file
 * @param {string} line
 */
const touch = (dir, file, line = '// touched') => fs.appendFileSync(path.join(dir, file), `${line}\n`)

test('a change to the leaf picks exactly the tests that import it, directly or not', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'src/model/dates.mjs')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 0)
	assert.match(out, /^tests : 2 of 4 files : 2 import `src\/model\/dates\.mjs`$/m)
	assert.match(out, /^ {2}tests\/dates\.spec\.mjs {2}imports src\/model\/dates\.mjs$/m)
	assert.match(out, /^ {2}tests\/view\.spec\.mjs {2}imports src\/model\/dates\.mjs$/m)
	assert.match(out, /^ {2}left out : 2 file\(s\), no change reaches them$/m)
	assert.match(out, /^ {2}L1 {2}Unit {10}2 pass · 0 fail · 1 skip/m)
	assert.match(out, /^ {2}L2 {2}Integration {3}not run — 1 file\(s\), none chosen$/m)
	assert.match(out, /^ {2}L3 {2}Screens {7}absent$/m)

	const report = JSON.parse(tests(dir, '--changed', 'HEAD', '--json').out)
	assert.deepEqual(
		report.selection.chosen.map((item) => item.file),
		['tests/dates.spec.mjs', 'tests/view.spec.mjs'],
	)
	assert.deepEqual(report.totals, {
		pass: 2,
		fail: 0,
		skip: 1,
		ms: report.totals.ms,
	})
	assert.deepEqual(report.selection.left, ['tests/integration/other.spec.mjs', 'tests/store/store.spec.mjs'])
})

test('a changed test file and a mapped path are chosen, each with its reason', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'tests/integration/other.spec.mjs')
	fs.writeFileSync(path.join(dir, 'data/seed.json'), '["seed", "more"]\n')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 0)
	assert.match(out, /^tests : 2 of 4 files : 1 changed, 1 mapped from `data`$/m)
	assert.match(out, /^ {2}tests\/integration\/other\.spec\.mjs {2}changed$/m)
	assert.match(out, /^ {2}tests\/store\/store\.spec\.mjs {2}mapped data$/m)
	assert.match(out, /^ {2}L2 {2}Integration {3}1 pass · 0 fail · 0 skip/m)
})

test('a test file with a syntax error counts as failed', (t) => {
	const dir = tempRepo(t, 'scoped')
	fs.writeFileSync(path.join(dir, 'tests/broken.test.mjs'), "import { test } from 'node:test'\ntest('x', () => {\n")
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 1)
	assert.match(out, /^tests : 1 of 5 files : 1 changed$/m)
	assert.match(
		out,
		/^FAILED \(1\)\n {2}L1 · tests\/broken\.test\.mjs\n {4}› \(the file failed to load or exited non-zero\)\n {6}SyntaxError: Unexpected end of input$/m,
	)
	assert.equal(JSON.parse(tests(dir, '--changed', 'HEAD', '--json').out).totals.fail, 1)
})

test('a failing test is named in the failure block, with its message and line', (t) => {
	const dir = tempRepo(t, 'scoped')
	fs.writeFileSync(
		path.join(dir, 'src/model/dates.mjs'),
		'/** Off by one */\nexport const day = (date) => date.getUTCDate() + 1\n',
	)
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 1)
	assert.match(
		out,
		/^ {4}› day reads the day of the month\n {6}Expected values to be strictly equal:\n {6}at tests\/dates\.spec\.mjs:8$/m,
	)
})

test('an empty selection is a failure : a changed source no test reaches', (t) => {
	const dir = tempRepo(t, 'scoped')
	fs.writeFileSync(path.join(dir, 'src/lonely.mjs'), '/** Alone */\nexport const lonely = () => 1\n')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 1)
	assert.match(out, /^tests : 0 of 4 files$/m)
	assert.match(out, /^ {2}not covered : src\/lonely\.mjs — no test reaches it$/m)
	assert.match(out, /^tests : no test ran — a run that tests nothing is a failure, not a pass$/m)
})

test('a change with no code in it runs nothing, and says so', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'docs/notes.md', 'More notes.')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 0)
	assert.equal(out, 'tests : no source or test changed — 0 of 4 files, nothing for a test to judge\n')
})

test('--staged takes what the next commit holds, not the rest of the tree', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'src/other.mjs')
	git(dir, 'add', 'src/other.mjs')
	touch(dir, 'src/model/dates.mjs')
	const { code, out } = tests(dir, '--staged')
	assert.equal(code, 0)
	assert.match(out, /^tests : 1 of 4 files : 1 import `src\/other\.mjs`$/m)
})

test('release : the whole suite on the first release, no tag yet', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'src/model/dates.mjs')
	const { code, out } = tests(dir, '--release', 'HEAD')
	assert.equal(code, 0)
	assert.match(out, /^tests : full suite : yes, first release, no tag yet$/m)
	assert.match(out, /^ {2}Total {13}4 pass · 0 fail · 1 skip/m)
})

test('release : the whole suite when a wide path changed', (t) => {
	const dir = tempRepo(t, 'scoped')
	git(dir, 'tag', 'v0.1.0')
	fs.writeFileSync(path.join(dir, 'package-lock.json'), '{ "lockfileVersion": 3, "packages": {} }\n')
	const { out } = tests(dir, '--release', 'v0.1.0')
	assert.match(out, /^tests : full suite : yes, `package-lock\.json` changed$/m)
})

test('release : the whole suite when a changed file is reached by no test', (t) => {
	const dir = tempRepo(t, 'scoped')
	git(dir, 'tag', 'v0.1.0')
	touch(dir, 'src/model/dates.mjs')
	fs.writeFileSync(path.join(dir, 'src/lonely.mjs'), '/** Alone */\nexport const lonely = () => 1\n')
	const { out } = tests(dir, '--release', 'v0.1.0')
	assert.match(out, /^tests : full suite : yes, `src\/lonely\.mjs` reached by no test$/m)
})

test('release : the scoped run when no wide path is touched', (t) => {
	const dir = tempRepo(t, 'scoped')
	git(dir, 'tag', 'v0.1.0')
	touch(dir, 'src/model/dates.mjs')
	git(dir, 'commit', '-q', '-am', 'a change')
	const { code, out } = tests(dir, '--release', 'v0.1.0')
	assert.equal(code, 0)
	assert.match(
		out,
		/^tests : scoped : 2 of 4 files, no wide path touched\n {2}2 of 4 files : 2 import `src\/model\/dates\.mjs`$/m,
	)
})

test('two changed files on one import chain are both covered by the test at its end', (t) => {
	const dir = tempRepo(t, 'scoped')
	touch(dir, 'src/model/dates.mjs')
	touch(dir, 'src/view.mjs')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 0)
	assert.doesNotMatch(out, /not covered/)
})

test('a change to the gate’s own programs asks no test of the app', (t) => {
	const dir = tempRepo(t, 'scoped')
	fs.cpSync(GATE, path.join(dir, 'tools/gate'), { recursive: true })
	git(dir, 'add', '-A')
	git(dir, 'commit', '-q', '-m', 'the kit')
	touch(dir, 'tools/gate/graph.mjs')
	const { code, out } = run(dir, path.join(dir, 'tools/gate/run-tests.mjs'), [
		'--changed',
		'HEAD',
		'--config',
		'rules.config.mjs',
	])
	assert.equal(code, 0, out)
	assert.equal(out, 'tests : no source or test changed — 0 of 4 files, nothing for a test to judge\n')
})

test('deleting a test file alone asks nothing of the others', (t) => {
	const dir = tempRepo(t, 'scoped')
	git(dir, 'rm', '-q', 'tests/view.spec.mjs')
	const { code, out } = tests(dir, '--changed', 'HEAD')
	assert.equal(code, 0, out)
	assert.match(out, /^tests : no source or test changed/)
})

test('release : a tag of another app is no release of this one once tagPrefix is set', (t) => {
	const dir = tempRepo(t, 'scoped')
	git(dir, 'tag', 'other-v1')
	touch(dir, 'src/model/dates.mjs')
	assert.match(tests(dir, '--release', 'HEAD').out, /^tests : scoped : /m)
	const config = fs.readFileSync(path.join(dir, 'rules.config.mjs'), 'utf8')
	fs.writeFileSync(path.join(dir, 'rules.config.mjs'), config.replace('wide: [', "tagPrefix: 'app-', wide: ["))
	git(dir, 'commit', '-qam', 'tagPrefix')
	touch(dir, 'src/model/dates.mjs')
	const prefixed = tests(dir, '--release', 'HEAD')
	assert.match(prefixed.out, /^tests : full suite : yes, first release, no tag yet$/m)
	git(dir, 'tag', 'app-v1')
	assert.match(tests(dir, '--release', 'HEAD').out, /^tests : scoped : /m)
})

test('a file that fails to load under a package with a `pretest` names it, and still counts as failed', (t) => {
	const dir = tempRepo(t, 'pretest')
	const { code, out } = tests(dir, '--all')
	assert.equal(code, 1)
	assert.match(
		out,
		/^ {2}L1 · tools\/tests\/linked\.spec\.mjs\n {4}› \(the file failed to load or exited non-zero\)\n {6}`tools\/package\.json` has a `pretest` \(`sh setup\.sh`\) that the runner does not run : run `npm run pretest --prefix tools` once, then rerun the gate$/m,
	)

	const report = JSON.parse(tests(dir, '--all', '--json').out)
	const named = report.failures.find((item) => item.file === 'tools/tests/linked.spec.mjs')
	assert.deepEqual(named.pretest, { dir: 'tools', script: 'sh setup.sh' })
	const orphan = report.failures.find((item) => item.file === 'tests/orphan.spec.mjs')
	assert.equal(orphan.pretest, undefined)
	assert.equal(report.failures.length, 2)
	assert.equal(report.totals.fail, 2)
	assert.equal(report.totals.pass, 1)
})

test('a file that fails to load with no `pretest` above it keeps the plain message', (t) => {
	const dir = tempRepo(t, 'pretest')
	const { out } = tests(dir, '--all')
	assert.match(
		out,
		/^ {2}L1 · tests\/orphan\.spec\.mjs\n {4}› \(the file failed to load or exited non-zero\)\n {6}Error \[ERR_MODULE_NOT_FOUND\]: Cannot find module .*gone\.mjs/m,
	)
	fs.writeFileSync(path.join(dir, 'tools/package.json'), '{ "name": "tools", "type": "module" }\n')
	const plain = tests(dir, '--all', '--json')
	assert.equal(plain.code, 1)
	const report = JSON.parse(plain.out)
	for (const item of report.failures) {
		assert.equal(item.pretest, undefined)
		assert.doesNotMatch(item.message, /pretest/)
	}
	assert.equal(report.totals.fail, 2)
})

test('a package passes its `--import`, `-r` and bare preloads to its own tests, and no other', (t) => {
	const dir = tempRepo(t, 'preload')
	const { code, out } = tests(dir, '--all', '--json')
	assert.equal(code, 0, out)
	const report = JSON.parse(out)
	assert.deepEqual(report.failures, [])
	assert.equal(report.totals.pass, 4)
	assert.deepEqual(report.selection.nodeFlags, [
		{
			dir: 'one',
			flags: ['--import', './one/setup/pre.mjs'],
			files: ['one/specs/one.spec.mjs'],
		},
		{
			dir: 'three',
			flags: ['--import', 'node:module'],
			files: ['three/specs/three.spec.mjs'],
		},
		{
			dir: 'two',
			flags: ['--require', './two/setup/pre.cjs'],
			files: ['two/specs/two.spec.mjs'],
		},
	])
})

test('a load failure in one flag group does not hide the results of another', (t) => {
	const dir = tempRepo(t, 'preload')
	fs.rmSync(path.join(dir, 'two/setup/pre.cjs'))
	const report = JSON.parse(tests(dir, '--all', '--json').out)
	assert.equal(report.failures.length, 1)
	assert.equal(report.failures[0].file, 'two/specs/two.spec.mjs')
	assert.equal(report.totals.pass, 3)
	assert.equal(report.totals.fail, 1)
})

test('a package with no flag keeps one plain group and lists no flags', (t) => {
	const dir = tempRepo(t, 'preload')
	for (const pkg of ['one', 'two', 'three']) fs.rmSync(path.join(dir, pkg), { recursive: true })
	const report = JSON.parse(tests(dir, '--all', '--json').out)
	assert.equal(report.totals.pass, 1)
	assert.deepEqual(report.selection.nodeFlags, [])
})

test('the kit runs every git call with `GIT_OPTIONAL_LOCKS=0`', (t) => {
	const dir = tempRepo(t, 'scoped')
	const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-gate-bin-'))
	t.after(() => fs.rmSync(bin, { recursive: true, force: true }))
	const log = path.join(bin, 'seen')
	const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
	fs.writeFileSync(
		path.join(bin, 'git'),
		`#!/bin/sh\necho "\${GIT_OPTIONAL_LOCKS:-unset}" >> '${log}'\nexec '${real}' "$@"\n`,
		{
			mode: 0o755,
		},
	)
	touch(dir, 'src/model/dates.mjs')
	const result = spawnSync(process.execPath, [PROGRAM, '--changed', 'HEAD', '--config', 'rules.config.mjs'], {
		cwd: dir,
		encoding: 'utf8',
		env: {
			...process.env,
			PATH: `${bin}:${process.env.PATH}`,
			GIT_OPTIONAL_LOCKS: '',
		},
	})
	assert.equal(result.status, 0, result.stdout)
	const seen = fs.readFileSync(log, 'utf8').trim().split('\n')
	assert.ok(seen.length > 0)
	assert.deepEqual([...new Set(seen)], ['0'])
})

test('the tests run without the `GIT_` variables of a hook, `GIT_OPTIONAL_LOCKS` kept', (t) => {
	const dir = tempCopy(t, 'git-env')
	const result = spawnSync(process.execPath, [PROGRAM, '--all', '--json'], {
		cwd: dir,
		encoding: 'utf8',
		env: {
			...process.env,
			GIT_DIR: path.join(dir, 'nowhere/.git'),
			GIT_INDEX_FILE: path.join(dir, 'nowhere/index'),
			GIT_WORK_TREE: path.join(dir, 'nowhere'),
			GIT_OPTIONAL_LOCKS: '0',
		},
	})
	const report = JSON.parse(result.stdout)
	assert.deepEqual(report.failures, [])
	assert.equal(report.totals.pass, 1)
	assert.equal(result.status, 0)
})

/**
 * Runs `--all` on a fixture with the test view's real adapter on, its state in a throw-away folder.
 * @param {import('node:test').TestContext} t
 * @param {string} dir
 * @param {Record<string, string>} [env]
 * @returns {{ result: { code: number | null, out: string, err: string }, runs: object[][] }} The run and each log's lines
 */
function viewed(t, dir, env = {}) {
	const state = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-gate-view-'))
	t.after(() => fs.rmSync(state, { recursive: true, force: true }))
	const adapter = path.join(ROOT, '..', 'test-view', 'adapters', 'node.mjs')
	const result = run(dir, PROGRAM, ['--all', '--config', 'rules.config.mjs'], {
		TEST_VIEW_ADAPTER: adapter,
		TEST_VIEW_DIR: state,
		TEST_VIEW_PROJECT: 'fixture',
		...env,
	})
	const folder = path.join(state, 'fixture', 'runs')
	const logs = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.jsonl')) : []
	const runs = logs.map((name) =>
		fs
			.readFileSync(path.join(folder, name), 'utf8')
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line)),
	)
	return { result, runs }
}

test('with the test view installed, one run of three flag groups is one log with the files and the counts', (t) => {
	const dir = tempRepo(t, 'preload')
	const plain = tests(dir, '--all')
	const { result, runs } = viewed(t, dir)
	assert.equal(result.code, 0, result.out)
	// The gate's own report is the one it prints without the view, but for its timings.
	const strip = (text) => text.replace(/\d+\.\d s/g, 'N s')
	assert.equal(strip(result.out), strip(plain.out))
	assert.equal(runs.length, 1)
	const lines = runs[0]
	assert.equal(lines[0].type, 'start')
	assert.equal(lines[0].runner, 'node')
	const ended = lines.filter((line) => line.type === 'file-end').map((line) => line.file)
	assert.deepEqual(ended.sort(), [
		'four/specs/four.spec.mjs',
		'one/specs/one.spec.mjs',
		'three/specs/three.spec.mjs',
		'two/specs/two.spec.mjs',
	])
	const end = lines.at(-1)
	assert.equal(end.type, 'end')
	assert.equal(end.pass, 4)
	assert.equal(end.fail, 0)
	assert.equal(end.files, 4)
})

test('with the test view installed, a failing run keeps the gate’s exit code and the failure in the log', (t) => {
	const dir = tempRepo(t, 'preload')
	fs.rmSync(path.join(dir, 'two/setup/pre.cjs'))
	const { result, runs } = viewed(t, dir)
	assert.equal(result.code, 1)
	assert.equal(runs.length, 1)
	const end = runs[0].at(-1)
	assert.equal(end.pass, 3)
	assert.equal(end.fail, 1)
	assert.equal(runs[0].filter((line) => line.type === 'fail').length, 1)
})

test('with no test view, the gate prints the same and writes no log', (t) => {
	const dir = tempRepo(t, 'preload')
	const plain = tests(dir, '--all')
	for (const adapter of [path.join(os.tmpdir(), 'no-such-adapter.mjs'), '']) {
		const { result, runs } = viewed(t, dir, { TEST_VIEW_ADAPTER: adapter })
		assert.equal(result.code, 0)
		assert.equal(result.out.replace(/\d+\.\d s/g, 'N s'), plain.out.replace(/\d+\.\d s/g, 'N s'))
		assert.deepEqual(runs, [])
	}
})

test('a test view that fails to load never fails the gate', (t) => {
	const dir = tempRepo(t, 'preload')
	const broken = path.join(dir, 'broken-adapter.mjs')
	fs.writeFileSync(broken, 'throw new Error("no view today")\n')
	const { result, runs } = viewed(t, dir, { TEST_VIEW_ADAPTER: broken })
	assert.equal(result.code, 0, result.out)
	assert.match(result.out, /4 pass/)
	assert.deepEqual(runs, [])
})
